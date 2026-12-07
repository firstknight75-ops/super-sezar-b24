import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { promisify } from "node:util";
import { login, startTestServer } from "./account-fixtures.mjs";

const exec = promisify(execFile);
const script = "scripts/commercial-backup.mjs";

function seed(accounts, cycle) {
  const live = new DatabaseSync(accounts);
  try {
    live.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE accounts(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        role TEXT NOT NULL, active INTEGER NOT NULL, lastLogin TEXT NOT NULL, isCore INTEGER NOT NULL,
        createdAt TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expiry INTEGER NOT NULL);
      CREATE TABLE login_attempts(user TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL);`);
    live.prepare("INSERT INTO accounts VALUES('a1','ceasar','قيس','gm',1,'2026-12-01',1,'2026-01-01','salt:hash')").run();
    live.prepare("INSERT INTO sessions VALUES(?,?,?)").run("a".repeat(64), "a1", Date.now() + 3600000);
    live.prepare("INSERT INTO login_attempts VALUES('ceasar',3,?)").run(Date.now() + 600000);
  } finally { live.close(); }

  const decision = new DatabaseSync(cycle);
  try {
    decision.exec(`CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE cases(id TEXT PRIMARY KEY, stage TEXT NOT NULL);
      INSERT INTO metadata VALUES('mode','live');
      INSERT INTO cases VALUES('case-1','impact');`);
  } finally { decision.close(); }
}

function run(mode, folder, target, env) {
  return exec(process.execPath, [script, mode, folder, ...(target ? [target] : [])], { env });
}

test("a paired backup restores both databases and rejects a tampered copy", async () => {
  const folder = await mkdtemp(join(tmpdir(), "sezar-backup-"));
  try {
    const accounts = join(folder, "accounts.sqlite");
    const cycle = join(folder, "decision-cycle.sqlite");
    seed(accounts, cycle);
    const env = { ...process.env, SEZAR_ACCOUNTS_DB: accounts, SEZAR_CYCLE_DB: cycle };

    const snapshot = join(folder, "snapshot");
    await run("backup", snapshot, undefined, env);
    await run("verify", snapshot, undefined, env);
    const manifest = JSON.parse(await readFile(join(snapshot, "manifest.json"), "utf8"));
    assert.equal(manifest.version, 1);
    assert.deepEqual(Object.keys(manifest.sha256).sort(), ["accounts.sqlite", "decision-cycle.sqlite"]);

    const restored = join(folder, "restored");
    await run("restore", snapshot, restored, env);

    const restoredAccounts = new DatabaseSync(join(restored, "accounts.sqlite"), { readOnly: true });
    try {
      assert.equal(restoredAccounts.prepare("SELECT count(*) AS n FROM accounts").get().n, 1);
      assert.equal(restoredAccounts.prepare("SELECT username FROM accounts").get().username, "ceasar");
      assert.equal(restoredAccounts.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
      assert.equal(restoredAccounts.prepare("SELECT count(*) AS n FROM login_attempts").get().n, 0);
    } finally { restoredAccounts.close(); }
    const restoredCycle = new DatabaseSync(join(restored, "decision-cycle.sqlite"), { readOnly: true });
    try {
      assert.equal(restoredCycle.prepare("SELECT stage FROM cases WHERE id='case-1'").get().stage, "impact");
      assert.equal(restoredCycle.prepare("SELECT value FROM metadata WHERE key='mode'").get().value, "live");
    } finally { restoredCycle.close(); }

    // A snapshot whose bytes no longer match the manifest must fail closed,
    // and a failed verify must stop the restore before anything is written.
    manifest.sha256["accounts.sqlite"] = "0".repeat(64);
    await writeFile(join(snapshot, "manifest.json"), JSON.stringify(manifest, null, 2));
    await assert.rejects(run("verify", snapshot, undefined, env), /Checksum mismatch: accounts\.sqlite/);
    const rejected = join(folder, "rejected");
    await assert.rejects(run("restore", snapshot, rejected, env), /Checksum mismatch: accounts\.sqlite/);
    await assert.rejects(readFile(join(rejected, "accounts.sqlite")));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a scheduled online backup restores both databases and an approved case with its proof", async () => {
  const folder = await mkdtemp(join(tmpdir(), "sezar-online-backup-"));
  const accounts = join(folder, "accounts.sqlite");
  const cycle = join(folder, "decision-cycle.sqlite");
  let server;
  try {
    server = await startTestServer(folder, cycle, false, { SEZAR_COMMERCIAL: "1", SEZAR_MEASURE_WINDOWS: '{"cash":[1]}' });
    const gm = await login(server, "ceasar"), admin = await login(server, "marwa.admin"), sales = await login(server, "sales.lead");
    async function call(path, cookie, body, status = 200) {
      const response = await fetch(server.base + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: body ? JSON.stringify(body) : undefined,
      });
      const value = await response.json();
      assert.equal(response.status, status, JSON.stringify(value));
      return value;
    }
    const today = (await call("cycle", gm)).today;
    const caseInput = { topic: "cash", subject: "BR:CL", city: "البصرة", zone: "المركز", product: "SKU",
      source: "ONLINE-AR-1", title: "تجاوز سقف الذمم", date: today, baseline: 100, actual: 160,
      targetIQD: 10000, actualIQD: 6000, previousIQD: 6500, periodDays: 1, margin: 0.2,
      plan: "تنفيذ التسوية", alternative: "مراجعة السقف", budget: 100, expected: 300, owner: "sales.lead" };
    const { caseId } = await call("observations", admin, caseInput);
    let record = (await call("cycle", gm)).cases.find(item => item.id === caseId);
    await call("cycle", gm, { action: "approve", id: caseId, version: record.version, request: randomUUID() });
    record = (await call("cycle", gm)).cases.find(item => item.id === caseId);
    await call("cycle", gm, { action: "assign", id: caseId, version: record.version, request: randomUUID(),
      tasks: record.tasks.map(task => ({ role: task.role, owner: task.role === "sales" ? "sales.lead" : "laith.fin", due: today })) });
    const reference = "ONLINE-PROOF-1";
    await call("observations", admin, { caseId, kind: "proof", role: "sales", reference });
    record = (await call("cycle", gm)).cases.find(item => item.id === caseId);
    await call("cycle", sales, { action: "proof", id: caseId, version: record.version, role: "sales",
      source: reference, request: randomUUID() });

    // The copy runs while the server keeps serving reads.
    const snapshot = join(folder, "snapshot"), restored = join(folder, "restored");
    const env = { ...process.env, SEZAR_ACCOUNTS_DB: accounts, SEZAR_CYCLE_DB: cycle };
    await Promise.all([
      run("backup", snapshot, undefined, env),
      ...Array.from({ length: 6 }, () => fetch(server.base + "/api/cycle", { headers: { Cookie: gm } })),
    ]);
    await run("verify", snapshot, undefined, env);
    await run("restore", snapshot, restored, env);
    // The test fixture logs in with the first-boot credentials of the source pair.
    await copyFile(join(folder, "accounts.sqlite.initial-logins.json"), join(restored, "accounts.sqlite.initial-logins.json"));

    // The restored pair serves a fresh session and opens the approved case with
    // the proof that was written before the snapshot.
    await server.close();
    server = await startTestServer(restored, join(restored, "decision-cycle.sqlite"), false,
      { SEZAR_COMMERCIAL: "1", SEZAR_MEASURE_WINDOWS: '{"cash":[1]}' });
    const restoredGm = await login(server, "ceasar"), restoredAdmin = await login(server, "marwa.admin");
    assert.ok(restoredGm);
    const state = await (await fetch(server.base + "/api/cycle", { headers: { Cookie: restoredGm } })).json();
    const reopened = state.cases.find(item => item.id === caseId);
    assert.ok(reopened, "the approved case survives the restored pair");
    assert.equal(reopened.stage, "assigned");
    assert.equal(reopened.tasks.find(task => task.role === "sales").proof, reference);
    assert.equal((await fetch(server.base + "/api/access/users", { headers: { Cookie: restoredAdmin } })).status, 200);
  } finally {
    await server?.close();
    await rm(folder, { recursive: true, force: true });
  }
});
