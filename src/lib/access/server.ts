import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { permissionLabels, permissionPresets, seedUsers } from "@/lib/access/seed";
import { CycleError } from "@/lib/cycle/actions";
import { TransitionRejection } from "@/lib/cycle/transitions";
import type { AppUser, PermissionKey, Role } from "@/lib/dcb/types";
import { allowed, canGrantPermissions, canManage, isGrantable, mayRevoke, mayScopeCities } from "./policy";

export class AccessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const sessionName = "sezar_session";
const lifetime = 8 * 60 * 60;
const dummyHash = "0".repeat(32) + ":" + "0".repeat(128);
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
let connection: DatabaseSync | undefined;

// One structured line per response, emitted from respond(). The route and start
// time are captured when a request first reaches the access helper, so the 503/
// 500 paths from failed() are logged too, with the same requestId as the
// X-Request-ID header. Never logs bodies or query strings.
type RequestTrace = { requestId: string; route: string; startedAt: number };
const traces = new AsyncLocalStorage<RequestTrace>();
function beginRequest(request: Request) {
  if (traces.getStore()) return;
  traces.enterWith({ requestId: randomUUID(), route: new URL(request.url).pathname, startedAt: performance.now() });
}
function logRequest(status: number, requestId: string) {
  const trace = traces.getStore();
  if (!trace) return;
  console.log(JSON.stringify({
    requestId,
    route: trace.route,
    status,
    statusClass: `${Math.floor(status / 100)}xx`,
    latencyMs: Math.round(performance.now() - trace.startedAt),
  }));
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
function matches(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
}
function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
function storagePath() {
  const cwd = process.cwd();
  const root = basename(cwd) === "standalone" && basename(dirname(cwd)) === ".next" ? resolve(cwd, "../..") : cwd;
  return resolve(/* turbopackIgnore: true */ process.env.SEZAR_ACCOUNTS_DB || join(root, "runtime", "accounts.sqlite"));
}
function database() {
  if (connection) return connection;
  const path = storagePath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  try {
    db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('gm','commercial','finance','sales','admin')), active INTEGER NOT NULL,
        lastLogin TEXT NOT NULL, isCore INTEGER NOT NULL, createdAt TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expiry INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS account_audit(id INTEGER PRIMARY KEY, actor TEXT NOT NULL, target TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS login_attempts(user TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL);
      PRAGMA foreign_keys=ON;`);
    db.exec("BEGIN IMMEDIATE");
    try {
      const legacy=db.prepare("PRAGMA table_info(accounts)").all().some(c=>c.name==="data");
      if(legacy){
        db.exec("ALTER TABLE sessions RENAME TO former_sessions; ALTER TABLE accounts RENAME TO former_accounts;");
        db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('gm','commercial','finance','sales','admin')), active INTEGER NOT NULL,
        lastLogin TEXT NOT NULL, isCore INTEGER NOT NULL, createdAt TEXT NOT NULL, hash TEXT NOT NULL);
          CREATE TABLE sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expiry INTEGER NOT NULL);`);
      }
      db.exec("CREATE TABLE IF NOT EXISTS account_permissions(account TEXT REFERENCES accounts(id) ON DELETE CASCADE, permission TEXT NOT NULL, PRIMARY KEY(account,permission))");
      db.exec("CREATE TABLE IF NOT EXISTS account_cities(account TEXT REFERENCES accounts(id) ON DELETE CASCADE,city TEXT NOT NULL,PRIMARY KEY(account,city))");
      if(legacy){
        for(const row of db.prepare("SELECT data,hash FROM former_accounts").all())upsert(db,JSON.parse(String(row.data)),String(row.hash));
        db.exec("INSERT INTO sessions SELECT * FROM former_sessions; DROP TABLE former_sessions; DROP TABLE former_accounts;");
      }
      // Guard A (C8 Phase 1): seeding requires explicit SEZAR_BOOTSTRAP=1.
      // Option B (double guard with NODE_ENV !== "production") was considered but is
      // infeasible here: Next.js standalone bakes NODE_ENV=production (server.js:5),
      // which would also block seeding in the test harness (account-fixtures) and
      // break every access test. Defense-in-depth is provided by (a) SEZAR_BOOTSTRAP
      // not being set in the production deploy process, and (b) the console.warn below.
      // Risk (documented): a single misconfigured production env var (SEZAR_BOOTSTRAP=1)
      // would re-seed the 5 known bootstrap accounts. Mitigate operationally: never set
      // SEZAR_BOOTSTRAP in production; rotate/remove after first login.
      // Second guard (mode-aware: SEZAR_ALLOW_SEED_IN_LIVE=1 required only when the cycle
      // store is in live mode) is DEFERRED to C8.5: accounts DB has no access to the cycle
      // store's metadata.mode, and coupling them would be a larger change than the
      // defense-in-depth value. Current single guard (SEZAR_BOOTSTRAP) + console.warn +
      // operational discipline remains the protection. Revisit in C8.5.
      if (!db.prepare("SELECT 1 FROM accounts LIMIT 1").get() && process.env.SEZAR_BOOTSTRAP === "1") {
        console.warn("[sezar] Seeding bootstrap accounts (SEZAR_BOOTSTRAP=1). Disable SEZAR_BOOTSTRAP after first login; never set it in production.");
        const welcome = seedUsers.filter(user => user.active).map(user => ({
          username: user.username, role: user.role, password: randomBytes(18).toString("base64url"),
        }));
        for (const user of seedUsers) {
          const password = welcome.find(entry => entry.username === user.username)?.password || randomBytes(18).toString("base64url");
          upsert(db, { ...user, lastLogin: "لم يسجّل بعد" }, hashPassword(password));
        }
        const setup = join(dirname(path), basename(path) + ".initial-logins.json");
        const temp = setup + "." + randomUUID();
        writeFileSync(temp, JSON.stringify(welcome, null, 2) + "\n", { mode: 0o600, flag: "wx" });
        renameSync(temp, setup);
      }
      db.exec("COMMIT");
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  } catch (error) { db.close(); throw error; }
  connection = db;
  return db;
}
function upsert(db: DatabaseSync, user: AppUser, hash?: string) {
  const values=[user.name,user.role,Number(user.active),user.lastLogin,Number(!!user.isCore),user.createdAt];
  if(hash){
    db.prepare(`INSERT INTO accounts(name,role,active,lastLogin,isCore,createdAt,id,username,hash)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET hash=excluded.hash`).run(...values,user.id,user.username,hash);
  }
  db.prepare("UPDATE accounts SET name=?,role=?,active=?,lastLogin=?,isCore=?,createdAt=? WHERE id=?").run(...values,user.id);
  db.prepare("DELETE FROM account_permissions WHERE account=?").run(user.id);
  const grant=db.prepare("INSERT INTO account_permissions VALUES(?,?)");
  for(const key of new Set(user.permissions))grant.run(user.id,key);
}
function parse(row:Record<string,unknown>): AppUser {
  const permissions=database().prepare("SELECT permission FROM account_permissions WHERE account=? ORDER BY rowid").all(String(row.id)).map(k=>k.permission as PermissionKey);
  const cities=database().prepare("SELECT city FROM account_cities WHERE account=? ORDER BY city").all(String(row.id)).map(r=>String(r.city));
  return {cities,id:String(row.id),name:String(row.name),username:String(row.username),role:row.role as Role,active:!!row.active,isCore:!!row.isCore,lastLogin:String(row.lastLogin),createdAt:String(row.createdAt),permissions};
}
function readToken(request: Request) {
  return request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${sessionName}=([0-9a-f]{64})(?:;|$)`))?.[1];
}
export function principal(request: Request) {
  const token = readToken(request);
  if (!token) return null;
  const row = database().prepare(`SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account
    WHERE s.token=? AND s.expiry>?`).get(tokenHash(token), Date.now());
  const user = row ? parse(row) : null;
  return user?.active ? user : null;
}
const writeRates=new Map<string,{since:number;count:number}>();
function throttle(user:AppUser,route:string){
  const now=Date.now(),key=user.id+"|"+(route.includes("scenario")?"scenario":route);
  const previous=writeRates.get(key);
  if(!previous||now-previous.since>=60_000){
    for(const [k,v] of writeRates)if(now-v.since>=60_000)writeRates.delete(k);
    writeRates.set(key,{since:now,count:1});
  }else if(++previous.count>(route.includes("core")||route.includes("scenario")?30:240))throw new AccessError(429,"تجاوز الحساب حد الطلبات خلال دقيقة. انتظر قليلاً قبل المحاولة.");
}
// Mutations must come from this origin. Reject cross-site requests via
// Sec-Fetch-Site when the browser sends it; otherwise a present Origin must
// match Host. Caddy passes the original Host through to a plain-HTTP upstream,
// so Host is the public host there. A request with neither header is allowed:
// it cannot be a cross-site browser form or fetch.
export function sameOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return;
  const message = "افتح سيزار من نفس الموقع لإرسال الطلب.";
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") throw new AccessError(403, message);
  // Browsers set this header themselves and cannot be made to forge it. A reverse
  // proxy may rewrite Host to an internal address (the cloud preview tunnel sends
  // 10.x:3000 while Origin keeps the public host), so the Origin/Host comparison
  // below cannot settle a request the browser already reports as same-origin.
  if (site === "same-origin") return;
  const origin = request.headers.get("origin");
  if (!origin) return;
  let originHost = "";
  try { originHost = new URL(origin).host; } catch { /* "null" or malformed */ }
  const host = request.headers.get("host") || new URL(request.url).host;
  if (!originHost || originHost !== host) throw new AccessError(403, message);
}
export function requirePrincipal(request: Request, permission?: PermissionKey) {
  beginRequest(request);
  const user = principal(request);
  if (!user) throw new AccessError(401, "سجّل الدخول بحساب فعّال.");
  if (permission && !allowed(user, permission)) throw new AccessError(403, "هذه الصلاحية غير متاحة لحسابك.");
  if(request.method==="POST"){sameOrigin(request);throttle(user,new URL(request.url).pathname);}
  return user;
}
function isRespondOptions(value: unknown): value is { requestId?: string; headers?: HeadersInit } {
  if (!value || typeof value !== "object" || value instanceof Headers) return false;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every(key => key === "requestId" || key === "headers");
}
function requestIdFromHeaders(headers: HeadersInit): string | undefined {
  if (headers instanceof Headers) return headers.get("X-Request-ID") ?? undefined;
  if (Array.isArray(headers)) {
    const found = headers.find(([key]) => String(key).toLowerCase() === "x-request-id");
    return found ? String(found[1]) : undefined;
  }
  const record = headers as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.toLowerCase() === "x-request-id") return String(record[key]);
  }
  return undefined;
}
export function respond(data: unknown, status = 200, third?: HeadersInit | { requestId?: string; headers?: HeadersInit }, fourth?: { requestId?: string }) {
  let headers: HeadersInit = {};
  let requestId: string | undefined;
  if (isRespondOptions(third)) {
    requestId = third.requestId;
    headers = third.headers ?? {};
  } else if (third) {
    headers = third as HeadersInit;
    requestId = fourth?.requestId;
  }
  const resolvedId = requestId ?? requestIdFromHeaders(headers) ?? traces.getStore()?.requestId ?? randomUUID();
  const all = new Headers(headers);
  all.set("Cache-Control", "no-store");
  all.set("X-Request-ID", resolvedId);
  logRequest(status, resolvedId);
  return Response.json(data, { status, headers: all });
}
function isHttpError(error: unknown): error is AccessError | CycleError | TransitionRejection {
  return error instanceof AccessError || error instanceof CycleError || error instanceof TransitionRejection;
}
function isSqliteBusy(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const extra = error as { errcode?: unknown; errstr?: unknown; message?: unknown };
  const primary = typeof extra.errcode === "number" ? (extra.errcode & 0xff) : null;
  if (primary === 5 || primary === 6) return true;
  const text = `${extra.message ?? ""} ${extra.errstr ?? ""}`.toLowerCase();
  return text.includes("busy") || text.includes("locked");
}
export function failed(error: unknown) {
  const requestId = traces.getStore()?.requestId ?? randomUUID();
  if (isHttpError(error)) {
    console.error({ requestId, error: error.message, stack: error.stack });
    return respond({ error: error.message }, error.status, { requestId });
  }
  if (isSqliteBusy(error)) {
    console.error({ requestId, error: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : undefined });
    return respond({ error: "تعذّر الوصول إلى خدمة الحسابات.", retry: true }, 503, { "Retry-After": "1", "X-Request-ID": requestId }, { requestId });
  }
  console.error({ requestId, error: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : undefined });
  return respond({ error: "تعذر إكمال الطلب.", requestId }, 500, { requestId });
}
export async function bodyOf(request: Request, maxBytes=16384) {
  beginRequest(request);
  sameOrigin(request);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new AccessError(415, "صيغة الطلب غير مدعومة.");
  const reader = request.body?.getReader();
  if (!reader) throw new AccessError(400, "الطلب فارغ.");
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBytes) {
        void reader.cancel();
        throw new AccessError(413, "الطلب أكبر من الحد المسموح.");
      }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError(400, "صيغة الطلب غير صالحة.");
  } finally { reader.releaseLock(); }
}
function cookie(request: Request, token: string, ttl: number) {
  const secure = new URL(request.url).protocol === "https:" || process.env.SEZAR_SECURE_COOKIES === "1";
  return `${sessionName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${ttl}${secure ? "; Secure" : ""}`;
}
export function login(request: Request, data: Record<string, unknown>) {
  const username = typeof data.username === "string" ? data.username.trim().toLowerCase() : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (!usernamePattern.test(username) || !password || password.length > 128) throw new AccessError(401, "اسم الدخول أو كلمة المرور غير صحيحة، أو أن الحساب معطّل.");
  const db = database();
  const now = Date.now();
  const row = db.prepare("SELECT * FROM accounts WHERE username=?").get(username);
  const user = row ? parse(row) : null;
  db.prepare("DELETE FROM login_attempts WHERE expires<=?").run(now);
  const limits = db.prepare("SELECT failures FROM login_attempts WHERE user=?").get(username);
  if (Number(limits?.failures) >= 8) throw new AccessError(429, "حاول تسجيل الدخول بعد عشر دقائق.");
  if (!matches(password, String(row?.hash || dummyHash)) || !user?.active) {
    if (row) db.prepare(`INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(user)
      DO UPDATE SET failures=failures+1`).run(username, now + 600000);
    throw new AccessError(401, "اسم الدخول أو كلمة المرور غير صحيحة، أو أن الحساب معطّل.");
  }
  const token = randomBytes(32).toString("hex");
  db.exec("BEGIN IMMEDIATE");
  let latest: AppUser;
  try {
    const current = db.prepare("SELECT * FROM accounts WHERE id=?").get(user.id);
    latest = current ? parse(current) : user;
    if (!current || current.hash !== row?.hash || !latest.active) {
      throw new AccessError(401, "تغيّر الحساب أثناء تسجيل الدخول. أعد المحاولة.");
    }
    db.prepare("DELETE FROM login_attempts WHERE user=?").run(username);
    db.prepare("DELETE FROM sessions WHERE expiry<=?").run(now);
    const previous = readToken(request);
    if (previous) db.prepare("DELETE FROM sessions WHERE token=?").run(tokenHash(previous));
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(tokenHash(token), latest.id, now + lifetime * 1000);
    latest.lastLogin = new Date(now).toISOString();
    upsert(db, latest);
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return respond({ user: latest }, 200, { "Set-Cookie": cookie(request, token, lifetime) });
}
export function logout(request: Request) {
  const token = readToken(request);
  if (token) database().prepare("DELETE FROM sessions WHERE token=?").run(tokenHash(token));
  return respond({ user: null }, 200, { "Set-Cookie": cookie(request, "", 0) });
}
export function activeAccounts() {
  return database().prepare("SELECT * FROM accounts WHERE active=1 ORDER BY rowid").all().map(row=>parse(row));
}
export function accountList() {
  const db = database();
  return {
    users: db.prepare("SELECT * FROM accounts ORDER BY rowid").all().map(row => parse(row)),
    audit: db.prepare("SELECT actor,target,action,at FROM account_audit ORDER BY id DESC LIMIT 20").all(),
  };
}
function passwordFor(value: unknown) {
  if (typeof value !== "string" || value.length < 12 || value.length > 128 || !value.trim())
    throw new AccessError(422, "أدخل كلمة مرور من 12 إلى 128 محرفاً.");
  return value;
}
export function changePassword(request: Request, data: Record<string, unknown>) {
  const user = requirePrincipal(request);
  const password = passwordFor(data.password);
  const db = database();
  const row = db.prepare("SELECT hash FROM accounts WHERE id=?").get(user.id);
  if (typeof data.current !== "string" || data.current.length > 128 || !row || !matches(data.current, String(row.hash)))
    throw new AccessError(422, "كلمة المرور الحالية غير صحيحة.");
  db.exec("BEGIN IMMEDIATE");
  try {
    upsert(db, user, hashPassword(password));
    db.prepare("DELETE FROM sessions WHERE account=?").run(user.id);
    db.prepare("INSERT INTO account_audit (actor,target,action,at) VALUES (?,?,?,?)")
      .run(user.username, user.username, "تغيير كلمة المرور", new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return logout(request);
}
// The owner outranks every account, so losing a screen must not be permanent:
// they restore exactly their role's baseline, never anything beyond it.
export function restoreOwnPermissions(actor: AppUser) {
  if (actor.role !== "gm") throw new AccessError(403, "استعادة الصلاحيات متاحة للمالك فقط.");
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    upsert(db, { ...actor, permissions: [...permissionPresets.gm] });
    db.prepare("DELETE FROM account_cities WHERE account=?").run(actor.id);
    db.prepare("INSERT INTO account_audit (actor,target,action,at) VALUES (?,?,?,?)")
      .run(actor.username, actor.username, "استعادة صلاحيات المالك الأساسية", new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return { user: parse(db.prepare("SELECT * FROM accounts WHERE id=?").get(actor.id)!) };
}
export function updateAccounts(actor: AppUser, input: Record<string, unknown>) {
  const db = database();
  const action = input.action;
  let target: AppUser;
  let label: string;
  db.exec("BEGIN IMMEDIATE");
  try {
    if (action === "create") {
      const name = typeof input.name === "string" ? input.name.trim() : "";
      const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
      if (!name || name.length > 90 || !usernamePattern.test(username)) throw new AccessError(422, "تحقق من الاسم واسم الدخول الإنجليزي.");
      if (input.role !== "commercial" && input.role !== "finance" && input.role !== "sales") throw new AccessError(403, "مدير التطبيق ينشئ الحسابات التجارية والمالية.");
      if (db.prepare("SELECT 1 FROM accounts WHERE username=?").get(username)) throw new AccessError(409, "اسم الدخول مستخدم.");
      const role: Role = input.role;
      target = { id: randomUUID(), name, username, role, permissions: [...permissionPresets[role]], active: true,
        lastLogin: "لم يسجّل بعد", createdAt: new Date().toISOString().slice(0, 10) };
      upsert(db, target, hashPassword(passwordFor(input.password)));
      label = "إنشاء الحساب";
    } else {
      if (typeof input.id !== "string") throw new AccessError(400, "معرّف الحساب غير صالح.");
      const row = db.prepare("SELECT * FROM accounts WHERE id=?").get(input.id);
      if (!row) throw new AccessError(404, "الحساب غير موجود.");
      target = parse(row);
      const scoped = action === "permission" || action === "cities";
      if (scoped ? !canGrantPermissions(actor, target) : !canManage(actor, target))
        throw new AccessError(403, scoped ? "لا يمكنك تعديل صلاحيات هذا الحساب." : "هذا الحساب محمي من التعديل الإداري.");
      if (action === "permission") {
        const key = input.key as PermissionKey;
        if (typeof key !== "string" || !Object.hasOwn(permissionLabels, key) || !isGrantable(target.role, key) || typeof input.granted !== "boolean")
          throw new AccessError(422, "هذه الصلاحية غير قابلة للتعديل لهذا الدور.");
        if (!input.granted && !mayRevoke(target, key))
          throw new AccessError(422, "نبض الشركة أساسي للمالك: بدونه لا يستطيع فتح الاستراتيجية ولا استعادتها.");
        target.permissions = target.permissions.filter(item => item !== key);
        if (input.granted) target.permissions.push(key);
        upsert(db, target);
        label = (input.granted ? "منح " : "سحب ") + permissionLabels[key];
      } else if(action==="cities"){
        if(!Array.isArray(input.cities)||input.cities.length>30||input.cities.some(city=>typeof city!=="string"||!city.trim()||city.length>80))
          throw new AccessError(422,"راجع قائمة المدن.");
        const cities=[...new Set(input.cities.map(city=>city.trim()))];
        if (!mayScopeCities(target, cities))
          throw new AccessError(422, "نطاق المالك كامل دائمًا: تقييد المدن يغلق عنه الاستراتيجية.");
        db.prepare("DELETE FROM account_cities WHERE account=?").run(target.id);
        for(const city of cities)db.prepare("INSERT INTO account_cities VALUES(?,?)").run(target.id,city);
        label="تعديل نطاق المدن";
      } else if (action === "active" && typeof input.active === "boolean") {
        target.active = input.active;
        upsert(db, target);
        if (!target.active) db.prepare("DELETE FROM sessions WHERE account=?").run(target.id);
        label = target.active ? "تفعيل الحساب" : "تعطيل الحساب";
      } else if (action === "password") {
        upsert(db, target, hashPassword(passwordFor(input.password)));
        db.prepare("DELETE FROM sessions WHERE account=?").run(target.id);
        label = "إعادة تعيين كلمة المرور";
      } else if (action === "remove" && !target.isCore) {
        db.prepare("DELETE FROM accounts WHERE id=?").run(target.id);
        label = "حذف الحساب";
      } else throw new AccessError(403, "هذا الإجراء غير متاح للحساب.");
    }
    db.prepare("INSERT INTO account_audit (actor,target,action,at) VALUES (?,?,?,?)")
      .run(actor.username, target.username, label, new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return accountList();
}
export function ensureAccounts() { database(); }

export function executionAccount(identity:string){
  const row=database().prepare("SELECT * FROM accounts WHERE active=1 AND username=?").get(identity);
  return row?parse(row):null;
}

export function findSalesAccount(identity:string){
  const r=database().prepare("SELECT id,username FROM accounts WHERE role='sales' AND active=1 AND username=?").get(identity);
  return r?{id:String(r.id),username:String(r.username)}:null;
}
