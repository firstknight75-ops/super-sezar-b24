import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { promisify } from "node:util";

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
    assert.equal(manifest.consistency, "paired-writer-lock");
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

    // The pair is checked together: a decision row whose owner is missing from the
    // account database fails the backup instead of restoring a broken case.
    const orphan = new DatabaseSync(cycle);
    try {
      orphan.exec(`CREATE TABLE case_tasks(case_id TEXT NOT NULL, role TEXT NOT NULL, owner TEXT NOT NULL, ownerId TEXT);
        INSERT INTO case_tasks VALUES('case-1','sales','مستخدم محذوف','ghost');`);
    } finally { orphan.close(); }
    const broken = join(folder, "broken");
    await assert.rejects(run("backup", broken, undefined, env), /Account references missing from the decision database: case_tasks\.ownerId=ghost/);
    await assert.rejects(readFile(join(broken, "manifest.json")));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
