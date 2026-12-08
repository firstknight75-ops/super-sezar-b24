import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { login, startTestServer } from "./account-fixtures.mjs";

const exec = promisify(execFile);
const script = "scripts/commercial-backup.mjs";

function run(mode, folder, target, env) {
  return exec(process.execPath, [script, mode, folder, ...(target ? [target] : [])], { env });
}

// Lives in the main suite because it starts the built standalone server; the
// dedicated backup job checks the paired copy/verify/restore without a build.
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
    await writeFile(join(restored,"accounts.sqlite.initial-logins.json"),JSON.stringify(server.seeds));

    // The restored pair serves a fresh session and opens the approved case with
    // the proof that was written before the snapshot.
    await server.close();
    server = await startTestServer(restored, join(restored, "decision-cycle.sqlite"), false,
      { SEZAR_COMMERCIAL: "1", SEZAR_MFA_KEY:server.mfaKey,testMfa:server.mfa,SEZAR_MEASURE_WINDOWS: '{"cash":[1]}' });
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
