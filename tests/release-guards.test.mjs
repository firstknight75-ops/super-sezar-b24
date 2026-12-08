import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { promisify } from "node:util";
import { login, startTestServer } from "./account-fixtures.mjs";

const run = promisify(execFile);

test("demo geography is labeled and is never returned by the live map", async () => {
  for (const demo of [true, false]) {
    const folder = await mkdtemp(join(tmpdir(), "sezar-map-mode-"));
    const server = await startTestServer(folder, undefined, demo);
    try {
      const cookie = await login(server, "ceasar");
      const headers = { Cookie: cookie };
      const fetchMap = async (query = "") => {
        const response = await fetch(server.base + "/api/company-map" + query, { headers });
        assert.equal(response.status, 200);
        return response.json();
      };
      const summary = await fetchMap();
      const detail = await fetchMap("?province=IQ-BG&view=detail");
      assert.equal(summary.dataMode, demo ? "demo" : "case-register");
      assert.equal(detail.dataMode, summary.dataMode);
      if (demo) {
        assert.ok(summary.totals.netSales > 0);
        assert.ok(detail.points.length > 0);
      } else {
        assert.equal(summary.totals.netSales, null);
        assert.equal(summary.totals.posTotal, null);
        for (const key of ["points", "warehouses", "competitors", "reps", "routes"]) assert.deepEqual(detail[key], []);
        const admin = await login(server, "marwa.admin");
        const response = await fetch(server.base + "/api/observations", {
          method: "POST", headers: { Cookie: admin, "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: "stock", subject: "LOCAL-TEST", city: "الموصل", zone: "المركز", product: "TEST",
            date: "2025-02-01", source: "local-test", title: "قضية اختبار الموصل",
            baseline: 100, actual: 2, quantity: 500, targetIQD: 10000, actualIQD: 5000, previousIQD: 6000, margin: .2,
            plan: "TEST", alternative: "ALT", budget: 100, expected: 300, owner: "sales.lead",
          }),
        });
        assert.equal(response.status, 200);
        assert.ok((await response.json()).caseId,"the observation must produce a persisted case");
        assert.ok((await fetchMap("?province=IQ-NI")).issues.some(issue => issue.city === "الموصل"));
        assert.deepEqual((await fetchMap("?country=JO")).issues, []);
      }
    } finally {
      await server.close();
      await rm(folder, { recursive: true, force: true });
    }
  }
});

test("operational acceptance rejects demo, empty reconciliation and missing administrator", async () => {
  for (const demo of [true, false]) {
    const folder = await mkdtemp(join(tmpdir(), "sezar-release-gates-"));
    const server = await startTestServer(folder, undefined, demo);
    try {
      const cookieFile = join(folder, "session.txt");
      const financeFile = join(folder, "finance.json");
      await writeFile(cookieFile, await login(server, "ceasar"));
      const check = (command, args = []) => run(process.execPath, [
        "scripts/production-acceptance.mjs", command, "--base", server.base, "--allow-http",
        "--cookie-file", cookieFile, ...args,
      ]);
      if (demo) {
        await assert.rejects(check("health"),error=>error.code===1&&/requires live mode/.test(error.stderr));
        continue;
      }
      assert.match((await check("health")).stdout, /PASS health ready/);
      const month = () => check("month", ["--month", "2025-01", "--expected", financeFile]);
      for (const fixture of [{}, { rows: [] }, { rows: [{ branch: "BR", product: "SKU" }] }]) {
        await writeFile(financeFile, JSON.stringify(fixture));
        await assert.rejects(month(), error => error.code === 2);
      }
      await writeFile(financeFile, JSON.stringify({ "reconciliation.sourceRevenue": 0 }));
      assert.match((await month()).stdout, /1 fields, 0 branch\/product rows/);
      await writeFile(financeFile, JSON.stringify({ "reconciliation.sourceRevenue": 1 }));
      await assert.rejects(month(), error => error.code === 1 && /fiscal month mismatch/.test(error.stderr));

      const accounts = new DatabaseSync(join(folder, "accounts.sqlite"));
      try { accounts.exec("UPDATE accounts SET active=0 WHERE role IN ('gm','admin')"); }
      finally { accounts.close(); }
      const response = await fetch(server.base + "/api/health");
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {ok:false});
    } finally {
      await server.close();
      await rm(folder, { recursive: true, force: true });
    }
  }
});
