import assert from "node:assert/strict";
import { test } from "node:test";

import { AccessError } from "../src/lib/access/server.ts";
import { CycleError } from "../src/lib/cycle/actions.ts";
import { failed, respond } from "../src/lib/access/server.ts";

test("error classification: CycleError→status, AccessError→status, SQLITE_BUSY→503+retry, unexpected→500+requestId, X-Request-ID everywhere", async () => {
  // CycleError → its status
  {
    const r = failed(new CycleError(422, "رسالة CycleError اختبار."));
    assert.equal(r.status, 422);
    const id = r.headers.get("x-request-id");
    assert.ok(id && id.length > 0);
    const body = await r.json();
    assert.equal(body.error, "رسالة CycleError اختبار.");
  }
  // AccessError → its status
  {
    const r = failed(new AccessError(401, "سجّل الدخول."));
    assert.equal(r.status, 401);
    assert.ok(r.headers.get("x-request-id"));
  }
  // SQLITE_BUSY (errcode primary 5) → 503 + retry + Retry-After:1
  {
    const err = new Error("database is locked");
    err.errcode = 5;
    err.errstr = "database is locked";
    const r = failed(err);
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("retry-after"), "1");
    assert.ok(r.headers.get("x-request-id"));
    const body = await r.json();
    assert.equal(body.retry, true);
  }
  // unexpected programming error → 500 + requestId in body matching header
  {
    const r = failed(new Error("intentional programming error"));
    assert.equal(r.status, 500);
    const id = r.headers.get("x-request-id");
    assert.ok(id);
    const body = await r.json();
    assert.equal(body.requestId, id);
  }
  // respond() sets X-Request-ID on success
  {
    const r = respond({ ok: true });
    assert.equal(r.status, 200);
    assert.ok(r.headers.get("x-request-id"));
  }
});
