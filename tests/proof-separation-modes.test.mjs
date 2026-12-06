import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { startTestServer, login } from "./account-fixtures.mjs";

async function start(dir, cycle, demo) {
  const server = await startTestServer(dir, cycle, demo, {});
  const gm = await login(server, "ceasar");
  const sales = await login(server, "omar.sales");
  const admin = await login(server, "marwa.admin");
  // trigger cycle DB creation
  await fetch(server.base + "/api/cycle", { headers: { Cookie: gm } });
  return { ...server, gm, sales, admin };
}

function setMetadata(cyclePath, entries) {
  const d = new DatabaseSync(cyclePath);
  d.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  for (const [k, v] of Object.entries(entries)) {
    d.prepare("INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(k, v);
  }
  d.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  d.close();
}

async function postCycle(server, body, cookie) {
  const r = await fetch(server.base + "/api/cycle", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ request: crypto.randomUUID(), ...body }),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

test("C4: proof separation enforced by default in demo, exempt only via explicit flag", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sezar-c4-"));
  const cycle = join(dir, "cycle.sqlite");
  try {
    // Case 1: demo, no flag -> proof without independent evidence -> 422
    {
      const server = await start(dir, cycle, true);
      const raw = await (await fetch(server.base + "/api/cycle", { headers: { Cookie: server.gm } })).json();
      const id = "D-BAS-01";
      const item = (d, x) => d.cases.find(c => c.id === x);
      let s = await postCycle(server, { role: "gm", id, version: 1, action: "change", note: "t" }, server.gm);
      const v = item(s.data, id).version;
      const a = await postCycle(server, { role: "gm", id, version: v, action: "approve" }, server.gm);
      const av = item(a.data, id).version;
      const asg = await postCycle(server, { role: "gm", id, version: av, action: "assign", tasks: item(a.data, id).tasks.map(t => ({ role: t.role, owner: t.owner, due: raw.today })) }, server.gm);
      const proofRes = await postCycle(server, { role: "sales", id, version: item(asg.data, id).version, action: "proof", source: "NO-EVIDENCE-C4-1" }, server.sales);
      assert.equal(proofRes.status, 422, "demo without flag must reject proof without evidence");
      await server.close();
    }

    // Case 2: demo + exempt=true -> proof without independent evidence -> success
    {
      // fresh db: remove old
      await rm(cycle, { force: true });
      await rm(cycle + "-wal", { force: true });
      await rm(cycle + "-shm", { force: true });
      const server = await start(dir, cycle, true);
      await server.close();
      setMetadata(cycle, { "demo.exemptProofSeparation": "true" });
      const server2 = await start(dir, cycle, true);
      const raw = await (await fetch(server2.base + "/api/cycle", { headers: { Cookie: server2.gm } })).json();
      const id = "D-BAS-01";
      const item = (d, x) => d.cases.find(c => c.id === x);
      let s = await postCycle(server2, { role: "gm", id, version: 1, action: "change", note: "t" }, server2.gm);
      const v = item(s.data, id).version;
      const a = await postCycle(server2, { role: "gm", id, version: v, action: "approve" }, server2.gm);
      const av = item(a.data, id).version;
      const asg = await postCycle(server2, { role: "gm", id, version: av, action: "assign", tasks: item(a.data, id).tasks.map(t => ({ role: t.role, owner: t.owner, due: raw.today })) }, server2.gm);
      const proofRes = await postCycle(server2, { role: "sales", id, version: item(asg.data, id).version, action: "proof", source: "NO-EVIDENCE-C4-2" }, server2.sales);
      assert.equal(proofRes.status, 200, "demo with exempt flag must allow proof without evidence");
      await server2.close();
    }

    // Case 3: live + flag present -> measure without independent evidence -> 422 (flag ignored)
    {
      await rm(cycle, { force: true });
      await rm(cycle + "-wal", { force: true });
      await rm(cycle + "-shm", { force: true });
      const server = await start(dir, cycle, true);
      await server.close();
      setMetadata(cycle, { mode: "live", "demo.exemptProofSeparation": "true" });
      const server2 = await start(dir, cycle, false);
      const raw = await (await fetch(server2.base + "/api/cycle", { headers: { Cookie: server2.gm } })).json();
      assert.equal(raw.mode, "live", "mode must be live");
      assert.equal(raw.demoExemptProofSeparation, false, "flag must be ignored in live mode");
      // use an already-assigned impact case from the demo seed
      const id = "D-SUL-04";
      const c = raw.cases.find(x => x.id === id);
      assert.ok(c, "seed case must exist");
      const measureRes = await postCycle(server2, { role: "gm", id, version: c.version, action: "measure", offset: 3, actual: 450000, source: "NO-EVIDENCE-C4-3" }, server2.gm);
      assert.equal(measureRes.status, 422, "live must ignore flag and reject measure without evidence");
      await server2.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});