import {spawn} from "node:child_process";
import {randomBytes, scryptSync} from "node:crypto";
import {existsSync, writeFileSync} from "node:fs";
import {createServer} from "node:net";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const accounts = join(root, "runtime", "demo-accounts.sqlite");
const decisions = join(root, "runtime", "demo-decisions.sqlite");
const setup = accounts + ".initial-logins.json";
const demoReady = join(root, "runtime", "demo-launcher.ready");
const localPython = join(root, ".venv", "Scripts", "python.exe");
const host = "127.0.0.1";
const port = 3000;
const origin = `http://${host}:${port}`;

function openExisting(path, options = {}) {
  if (!existsSync(path)) throw new Error(`File does not exist: ${path}`);
  return new DatabaseSync(path, options);
}

function assertDemoDecisions() {
  if (!existsSync(decisions) && existsSync(demoReady)) return;
  const db = openExisting(decisions, {readOnly: true});
  try {
    const mode = db.prepare("SELECT value FROM metadata WHERE key = 'mode'").get()?.value;
    if (mode !== "demo") throw new Error("This command only works with the demo databases.");
  } finally {
    db.close();
  }
}

function resetOwner() {
  assertDemoDecisions();
  const db = openExisting(accounts);
  try {
    db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
    const user = db.prepare("SELECT id, username FROM accounts WHERE username = ? AND role = 'gm' AND isCore = 1 AND active = 1").get("ceasar");
    if (!user) throw new Error("The active demo owner account was not found.");
    const password = randomBytes(18).toString("base64url");
    const salt = randomBytes(16).toString("hex");
    const hash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
    db.prepare("UPDATE accounts SET hash = ? WHERE id = ?").run(hash, user.id);
    db.prepare("DELETE FROM sessions WHERE account = ?").run(user.id);
    db.prepare("DELETE FROM login_attempts WHERE user = ?").run(user.username);
    db.prepare("INSERT INTO account_audit(actor,target,action,at) VALUES (?,?,?,?)")
      .run("local-demo-recovery", user.username, "إعادة تعيين كلمة مرور حساب العرض", new Date().toISOString());
    db.exec("COMMIT");
    console.log(`Username: ${user.username}\nNew password: ${password}\nUse this password in place of the original demo password.`);
  } finally {
    db.close();
  }
}

async function assertPortFree() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(port, host, () => probe.close(resolve));
  });
}

async function startDemo() {
  await assertPortFree();
  const child = spawn(process.execPath, [join(root, "scripts", "start-local.mjs")], {
    cwd: root, stdio: "inherit",
    env: {...process.env, SEZAR_DEMO:"1", SEZAR_COMMERCIAL:"0", SEZAR_BOOTSTRAP:"1",
      SEZAR_ACCOUNTS_DB:accounts, SEZAR_CYCLE_DB:decisions, SEZAR_SECURE_COOKIES:"0",
      SEZAR_HOST:host, PORT:String(port),
      SEZAR_PYTHON: process.env.SEZAR_PYTHON || (existsSync(localPython) ? localPython : undefined)},
  });
  process.once("SIGTERM", () => child.kill());
  process.once("SIGINT", () => child.kill("SIGINT"));
  const end = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({code, signal}));
  });
  // The anonymous session request initializes account storage before announcing its path.
  const ready = (async () => {
    for (let attempt = 0; attempt < 120 && child.exitCode === null && child.signalCode === null; attempt++) {
      try {
        const response = await fetch(origin + "/api/access/session", {signal: AbortSignal.timeout(2000)});
        if (response.ok) return true;
      } catch {
        // The server may still be starting.
      }
      await delay(250);
    }
    return false;
  })();
  const first = await Promise.race([end, ready]);
  if (first !== true) {
    child.kill();
    if (typeof first === "object" && first.code === 0) return;
    throw new Error("Demo startup failed. Review the server output above.");
  }
  writeFileSync(demoReady, "Local demo account initialized.\n");
  console.log(`Open ${origin}\nDemo owner username: ceasar`);
  if (existsSync(setup)) console.log(`Initial login file: ${setup}`);
  else console.log("Initial login file is missing. If the demo owner password was lost, run RESET_DEMO_OWNER_WINDOWS.cmd.");
  const {code, signal} = await end;
  process.exitCode = code ?? (signal === "SIGINT" ? 0 : 1);
}

try {
  if (process.env.SEZAR_COMMERCIAL === "1") throw new Error("Use the demo tools from a separate, non-commercial shell.");
  if (process.argv[2] === "start") await startDemo();
  else if (process.argv[2] === "reset-owner") resetOwner();
  else throw new Error("Use start or reset-owner.");
} catch (error) {
  console.error(error.code === "EADDRINUSE" ? "Port 3000 is in use. Stop the existing local server first." : error.message);
  process.exitCode = 1;
}
