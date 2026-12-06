import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

const observation = (city, zone) => ({
  topic: "sales", subject: "FORK", city, zone, product: "TEST",
  source: "synthetic/daily", title: "TEST", baseline: 100, actual: 50,
  targetIQD: 10000, actualIQD: 5000, previousIQD: 6000, margin: 0.20,
  plan: "TEST", alternative: "ALT", budget: 100, expected: 300, owner: "sales.lead",
});

test("observation gate: commercial mode rejects cross-location subject reuse (409)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "obs-gate-comm-"));
  const file = join(dir, "cycle.sqlite");
  const server = await startTestServer(dir, file, true, { SEZAR_COMMERCIAL: "1" });
  try {
    const admin = await login(server, "marwa.admin");
    const headers = { Cookie: admin, "Content-Type": "application/json" };
    const r1 = await fetch(server.base + "/api/observations", { method: "POST", headers, body: JSON.stringify({ ...observation("البصرة", "المركز"), date: "2025-02-01" }) });
    assert.equal(r1.status, 200, (await r1.json()).error);
    const r2 = await fetch(server.base + "/api/observations", { method: "POST", headers, body: JSON.stringify({ ...observation("بغداد", "المركز"), date: "2025-02-02" }) });
    assert.equal(r2.status, 409, (await r2.json()).error);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("observation gate: demo mode allows cross-location subject reuse (200)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "obs-gate-demo-"));
  const file = join(dir, "cycle.sqlite");
  const server = await startTestServer(dir, file, true, { SEZAR_COMMERCIAL: "" });
  try {
    const admin = await login(server, "marwa.admin");
    const headers = { Cookie: admin, "Content-Type": "application/json" };
    const r1 = await fetch(server.base + "/api/observations", { method: "POST", headers, body: JSON.stringify({ ...observation("البصرة", "المركز"), date: "2025-02-01" }) });
    assert.equal(r1.status, 200, (await r1.json()).error);
    const r2 = await fetch(server.base + "/api/observations", { method: "POST", headers, body: JSON.stringify({ ...observation("بغداد", "المركز"), date: "2025-02-02" }) });
    assert.equal(r2.status, 200, (await r2.json()).error);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});