import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

test("error classification: CycleError→422, AccessError→401, SQLITE_BUSY→503+retry, unexpected→500+requestId, X-Request-ID everywhere", async () => {
  const dir = await mkdtemp(join(tmpdir(), "errcls-"));
  const file = join(dir, "cycle.sqlite");
  const server = await startTestServer(dir, file, true, { SEZAR_TEST_MODE: "1" });
  try {
    const admin = await login(server, "marwa.admin");
    const authHeaders = { Cookie: admin, "Content-Type": "application/json" };

    // CycleError → 422
    {
      const r = await fetch(server.base + "/api/test-error?type=cycle", { headers: authHeaders });
      const body = await r.json();
      assert.equal(r.status, 422, body.error);
      assert.ok(r.headers.get("x-request-id"), "missing X-Request-ID on 422");
    }

    // AccessError → 401 (no auth)
    {
      const r = await fetch(server.base + "/api/test-error?type=access");
      const body = await r.json();
      assert.equal(r.status, 401, body.error);
      assert.ok(r.headers.get("x-request-id"), "missing X-Request-ID on 401");
    }

    // SQLITE_BUSY → 503 + retry:true + Retry-After:1
    {
      const r = await fetch(server.base + "/api/test-error?type=busy", { headers: authHeaders });
      const body = await r.json();
      assert.equal(r.status, 503, body.error);
      assert.equal(body.retry, true);
      assert.equal(r.headers.get("retry-after"), "1");
      assert.ok(r.headers.get("x-request-id"), "missing X-Request-ID on 503");
    }

    // unexpected programming error → 500 + requestId in body + header match
    {
      const r = await fetch(server.base + "/api/test-error?type=program", { headers: authHeaders });
      const body = await r.json();
      assert.equal(r.status, 500, body.error);
      assert.equal(typeof body.requestId, "string");
      assert.ok(body.requestId.length > 0);
      assert.equal(r.headers.get("x-request-id"), body.requestId);
    }

    // success response carries X-Request-ID
    {
      const r = await fetch(server.base + "/api/test-error", { headers: authHeaders });
      assert.equal(r.status, 200);
      assert.ok(r.headers.get("x-request-id"), "missing X-Request-ID on 200");
    }
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});