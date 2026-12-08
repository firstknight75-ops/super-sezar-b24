#!/usr/bin/env node
// Production acceptance — run against the approved HTTPS environment only.
//
//   node scripts/production-acceptance.mjs health  --base https://sezar.example --cookie-file session.txt
//   node scripts/production-acceptance.mjs load    --base https://sezar.example --cookie-file session.txt --requests 400 --concurrency 20 --max-p95 800 [--mix --import-cookie-file admin-session.txt]
//   node scripts/production-acceptance.mjs month   --base https://sezar.example --cookie-file session.txt --month 2026-11 --expected finance.json
//   node scripts/production-acceptance.mjs journey --base https://sezar.example --cookie-file session.txt --manifest journey.json
//
// The cookie file holds only the sezar_session value (or the full "sezar_session=…"
// header). It is read, never printed. finance.json is a flat map of the
// /api/plan-kpis fields the finance team signed, for example:
//   {"reconciliation.sourceRevenue": 41850000, "reconciliation.incomplete": 0}
// journey.json names the two closed cases and the approved funding row:
//   {"stockCase":"D-…","collectionCase":"D-…","fundingId":"…"}
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const [command, ...rest] = process.argv.slice(2);
const flags = Object.create(null);
for (let index = 0; index < rest.length; index++) {
  const key = rest[index];
  if (!key?.startsWith("--")) throw new Error("Usage: --name value pairs.");
  const value = rest[index + 1];
  if (value === undefined || value.startsWith("--")) flags[key.slice(2)] = true;
  else { flags[key.slice(2)] = value; index++; }
}

function usage(message) {
  console.error(message);
  process.exit(2);
}
function fail(message) {
  console.error("FAIL " + message);
  process.exit(1);
}
function pass(message) {
  console.log("PASS " + message);
}
async function readCookie(file, name) {
  if (!file) usage(`${name} is required.`);
  const raw = (await readFile(file, "utf8")).trim();
  if (!raw) fail("the cookie file is empty");
  return raw.startsWith("sezar_session=") ? raw : "sezar_session=" + raw;
}
async function cookieHeader() {
  return readCookie(flags["cookie-file"], "--cookie-file");
}
async function importCookieHeader() {
  // The import exercise log needs sources_admin; the main acceptance account may
  // only hold the read/decision permissions. Reuse the main cookie when no
  // separate import account is supplied.
  return flags["import-cookie-file"] ? readCookie(flags["import-cookie-file"], "--import-cookie-file") : cookieHeader();
}
function baseUrl() {
  if (!flags.base) usage("--base is required.");
  if (!flags.base.startsWith("https://") && !flags["allow-http"]) fail("production acceptance requires https");
  return flags.base.replace(/\/$/, "");
}
async function json(path, cookie, init = {}) {
  const response = await fetch(baseUrl() + path, {
    ...init, signal: AbortSignal.timeout(30000), headers: { Cookie: cookie, Accept: "application/json", ...(init.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}
function readPath(value, path) {
  return path.split(".").reduce((current, key) => current?.[key], value);
}

if (command === "health") {
  const {status,body}=await json("/api/health","");
  if(status!==200||body?.ok!==true)fail("health endpoint is unavailable");
  const cookie=await cookieHeader();
  const cycle=await json("/api/cycle",cookie);
  if(cycle.status!==200||cycle.body?.mode!=="live")fail("health acceptance requires live mode and an account with cycle read access");
  pass("health ready · mode=live");
} else if (command === "load") {
  const cookie = await cookieHeader();
  const total = Number(flags.requests ?? 200), concurrency = Number(flags.concurrency ?? 10);
  const maxP95 = Number(flags["max-p95"] ?? 800);
  if (!Number.isFinite(maxP95) || maxP95 <= 0) usage("--max-p95 must be a positive number.");
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(concurrency) || concurrency < 1) fail("review --requests and --concurrency");
  const mix = flags.mix === true;
  const importCookie = mix ? await importCookieHeader() : cookie;
  // The decision endpoint allows 30 writes per account per minute. A mixed run
  // reserves slots through one queue, at 2.6 s each (under 30/min), so the
  // measurement is capacity rather than a 429 burst.
  let decisionGate = Promise.resolve();
  const decisionSlot = () => {
    const slot = decisionGate;
    decisionGate = slot.then(() => delay(2600));
    return slot;
  };
  let next = 0;
  const byOperation = { cycle: [], decision: [], importRun: [] };
  const errorsByOperation = { cycle: 0, decision: 0, importRun: 0 };
  const statuses = { cycle: {}, decision: {}, importRun: {} };
  const decisionInput = {
    operation: "transfer", input_mode: "manual", reference: "production-acceptance load",
    input: {
      donors: [{ warehouse: "A", product: "SKU-01", units: 10 }],
      receivers: [{ warehouse: "B", product: "SKU-01", units: 6, penalty: 20 }],
      docks: [{ warehouse: "B", capacity: 8 }],
      lanes: [{ from: "A", to: "B", capacity: 8, fixed: 3, eta_days: 1, source: "acceptance",
        items: [{ product: "SKU-01", weight: 2, cost: 2 }] }],
      strategy: "wide_search",
    },
  };
  const importRun = index => ({
    templateId: "load", fileName: `acceptance-${index}.csv`, at: new Date().toISOString(),
    rows: 1, valid: 1, rejected: 0, rejectReason: "", checks: [], integrityErrors: [], verdict: "accepted",
  });
  const startedAt = Date.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < total) {
      const index = next++;
      const operation = !mix ? "cycle" : ["cycle", "decision", "importRun"][index % 3];
      if (operation === "decision") await decisionSlot();
      const at = performance.now();
      try {
        const init = operation === "cycle" ? { headers: { Cookie: cookie } }
          : operation === "decision" ? { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify(decisionInput) }
            : { method: "POST", headers: { Cookie: importCookie, "Content-Type": "application/json" }, body: JSON.stringify(importRun(index)) };
        const path = operation === "cycle" ? "/api/cycle" : operation === "decision" ? "/api/decision-core" : "/api/import-runs";
        const response = await fetch(baseUrl() + path, { ...init, signal: AbortSignal.timeout(30000) });
        await response.arrayBuffer();
        const status = String(response.status);
        statuses[operation][status] = (statuses[operation][status] ?? 0) + 1;
        if (!response.ok) errorsByOperation[operation]++;
      } catch {
        statuses[operation].network = (statuses[operation].network ?? 0) + 1;
        errorsByOperation[operation]++;
      }
      byOperation[operation].push(performance.now() - at);
    }
  }));
  const percentile = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
  };
  const stats = values => values.length ? {
    requests: values.length, errors: errorsByOperation[values === byOperation.cycle ? "cycle" : values === byOperation.decision ? "decision" : "importRun"],
    p50: Math.round(percentile(values, 0.5)), p95: Math.round(percentile(values, 0.95) * 10) / 10,
    max: Math.round(Math.max(...values)),
    statuses: statuses[values === byOperation.cycle ? "cycle" : values === byOperation.decision ? "decision" : "importRun"],
  } : null;
  const all = Object.values(byOperation).flat();
  const errors = Object.values(errorsByOperation).reduce((sum, value) => sum + value, 0);
  const p95 = Math.round(percentile(all, 0.95) * 10) / 10;
  const summary = { requests: total, concurrency, mix, errors, errorRate: errors / total,
    p50: Math.round(percentile(all, 0.5)), p95, max: Math.round(Math.max(...all)),
    elapsedMs: Date.now() - startedAt,
    ...(mix ? { operations: { cycle: stats(byOperation.cycle), decision: stats(byOperation.decision), importRun: stats(byOperation.importRun) } } : {}) };
  if (errors || p95 > maxP95) { console.error(JSON.stringify(summary)); fail(`load: ${errors} errors, p95 ${p95}ms (limit ${maxP95}ms)`); }
  pass("load " + JSON.stringify(summary));
} else if (command === "month") {
  const cookie = await cookieHeader();
  const month = flags.month;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month))) fail("--month must be YYYY-MM");
  if (!flags.expected) usage("--expected is required.");
  const expected = JSON.parse(await readFile(flags.expected, "utf8"));
  const { status, body } = await json("/api/plan-kpis?month=" + month, cookie);
  if (status !== 200 || !body) fail(`plan-kpis did not answer 200 (${status})`);
  if (body.month !== month || !Array.isArray(body.rows)) fail("plan-kpis returned an unexpected period or shape");
  const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!isRecord(expected)) usage("The finance export must be a JSON object.");
  const mismatches = [];
  const fields = expected.fields ?? (expected.rows === undefined && expected.missing === undefined ? expected : undefined);
  if (fields !== undefined && !isRecord(fields)) usage("Finance fields must be a JSON object.");
  if (expected.rows !== undefined && !Array.isArray(expected.rows)) usage("Finance rows must be an array.");
  const numericFields = ["revenue", "returns", "returnedUnits", "expense", "units", "targetUnits", "targetRevenue", "budgetExpense"];
  const cellValue = value => value === null || Number.isFinite(value);
  const validIdentity = row => isRecord(row) && typeof row.branch === "string" && row.branch.trim() &&
    typeof row.product === "string" && row.product.trim();
  const identity = row => JSON.stringify([row.branch, row.product]);
  const rows = expected.rows ?? [];
  if (rows.some(row => !validIdentity(row) || !numericFields.some(field => Object.hasOwn(row, field)) ||
      numericFields.some(field => Object.hasOwn(row, field) && !cellValue(row[field]))) ||
      new Set(rows.map(identity)).size !== rows.length) usage("Review the finance rows, their identities and numeric values.");
  if (expected.missing !== undefined && (!isRecord(expected.missing) ||
      (expected.missing.count !== undefined && (!Number.isInteger(expected.missing.count) || expected.missing.count < 0)) ||
      (expected.missing.rows !== undefined && (!Array.isArray(expected.missing.rows) || expected.missing.rows.some(row => !validIdentity(row))))))
    usage("Review missing.count and missing.rows.");
  const entries = Object.entries(fields ?? {});
  if (!entries.length && !rows.length) usage("The finance export must include at least one KPI field or a branch/product row to compare.");
  for (const [path, value] of entries) {
    const actual = readPath(body, path);
    if (JSON.stringify(actual) !== JSON.stringify(value)) mismatches.push(`${path}: expected ${JSON.stringify(value)} got ${JSON.stringify(actual)}`);
  }
  // A signed finance export can also name the branch/class rows the month was
  // reconciled against, with returns and expenses per row, plus the rows the
  // source export is known to be missing.
  let comparedRows = 0;
  if (Array.isArray(expected.rows)) {
    const actualRows = new Map(body.rows.map(row => [identity(row), row]));
    for (const row of expected.rows) {
      const key = identity(row);
      const actual = actualRows.get(key);
      if (!actual) { mismatches.push(`row ${row.branch}/${row.product} is missing from plan-kpis`); continue; }
      for (const field of numericFields) {
        if (row[field] === undefined) continue;
        if (JSON.stringify(actual[field]) !== JSON.stringify(row[field]))
          mismatches.push(`${row.branch}/${row.product}.${field}: expected ${JSON.stringify(row[field])} got ${JSON.stringify(actual[field])}`);
      }
      comparedRows++;
    }
  }
  if (expected.missing?.count !== undefined && body.reconciliation?.incomplete !== expected.missing.count)
    mismatches.push(`reconciliation.incomplete: expected ${expected.missing.count} got ${body.reconciliation?.incomplete}`);
  if (Array.isArray(expected.missing?.rows)) {
    const actual = (body.reconciliation?.incompleteRows ?? []).map(identity).sort();
    const wanted = expected.missing.rows.map(identity).sort();
    if (JSON.stringify(actual) !== JSON.stringify(wanted))
      mismatches.push(`incomplete rows: expected ${JSON.stringify(wanted)} got ${JSON.stringify(actual)}`);
  }
  if (mismatches.length) fail("fiscal month mismatch\n" + mismatches.join("\n"));
  pass(`fiscal month ${month} matches the supplied finance export (${entries.length} fields, ${comparedRows} branch/product rows)`);
} else if (command === "journey") {
  const cookie = await cookieHeader();
  if (!flags.manifest) usage("--manifest is required.");
  const manifest = JSON.parse(await readFile(flags.manifest, "utf8"));
  const cycle = await json("/api/cycle", cookie);
  if (cycle.status !== 200) fail("cycle read failed");
  const strategy = await json("/api/strategy", cookie);
  if (strategy.status !== 200) fail("strategy read failed");
  const cases = cycle.body.cases ?? [];
  for (const [key, topic] of [["stockCase", "stock"], ["collectionCase", "cash"]]) {
    const record = cases.find(item => item.id === manifest[key]);
    if (!record) fail(`${key} ${manifest[key]} is not readable`);
    if (record.topic !== topic) fail(`${key} is not a ${topic} case`);
    if (record.stage !== "closed") fail(`${key} is not closed (${record.stage})`);
    const final = record.measures?.at(-1);
    if (!final) fail(`${key} has no measured impact`);
    if (final.evidencePeriod?.status !== "documented") fail(`${key} final evidence has no documented period`);
    pass(`${key} ${record.id} closed with documented final evidence ${final.source}`);
  }
  const linked = (strategy.body.caseImpact ?? []).find(row => row.fundingId === manifest.fundingId &&
    [manifest.stockCase, manifest.collectionCase].includes(row.caseId));
  if (!linked) fail("the approved funding row is not linked to a documented case impact");
  pass(`funding ${manifest.fundingId} is linked to case ${linked.caseId} with share ${linked.share} (${linked.basis})`);
} else {
  usage("Commands: health | load | month | journey");
}
