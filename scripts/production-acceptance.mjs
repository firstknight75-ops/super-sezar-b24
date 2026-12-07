#!/usr/bin/env node
// Production acceptance — run against the approved HTTPS environment only.
//
//   node scripts/production-acceptance.mjs health  --base https://sezar.example --cookie-file session.txt
//   node scripts/production-acceptance.mjs load    --base https://sezar.example --cookie-file session.txt --requests 400 --concurrency 20 --max-p95 800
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

const [command, ...rest] = process.argv.slice(2);
const flags = {};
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
async function cookieHeader() {
  if (!flags["cookie-file"]) usage("--cookie-file is required.");
  const raw = (await readFile(flags["cookie-file"], "utf8")).trim();
  if (!raw) fail("the cookie file is empty");
  return raw.startsWith("sezar_session=") ? raw : "sezar_session=" + raw;
}
function baseUrl() {
  if (!flags.base) usage("--base is required.");
  if (!flags.base.startsWith("https://") && !flags["allow-http"]) fail("production acceptance requires https");
  return flags.base.replace(/\/$/, "");
}
async function json(path, cookie, init = {}) {
  const response = await fetch(baseUrl() + path, {
    ...init, headers: { Cookie: cookie, Accept: "application/json", ...(init.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}
function readPath(value, path) {
  return path.split(".").reduce((current, key) => current?.[key], value);
}

if (command === "health") {
  const cookie = await cookieHeader();
  const { status, body } = await json("/api/health", cookie);
  if (status !== 200 || !body) fail("health endpoint did not answer 200");
  for (const field of ["ready", "database", "administrator"]) if (body[field] !== true) fail(`${field} is not ready`);
  pass(`health ready · mode=${body.mode}`);
} else if (command === "load") {
  const cookie = await cookieHeader();
  const total = Number(flags.requests ?? 200), concurrency = Number(flags.concurrency ?? 10);
  const maxP95 = Number(flags["max-p95"] ?? 800);
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(concurrency) || concurrency < 1) fail("review --requests and --concurrency");
  let next = 0, errors = 0;
  const latencies = [];
  const startedAt = Date.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < total) {
      next++;
      const at = performance.now();
      try {
        const response = await fetch(baseUrl() + "/api/cycle", { headers: { Cookie: cookie } });
        await response.arrayBuffer();
        if (!response.ok) errors++;
      } catch { errors++; }
      latencies.push(performance.now() - at);
    }
  }));
  latencies.sort((a, b) => a - b);
  const percentile = (p) => latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * p) - 1)];
  const p95 = Math.round(percentile(0.95) * 10) / 10;
  const elapsed = Date.now() - startedAt;
  const errorRate = errors / total;
  const summary = { requests: total, concurrency, errors, errorRate, p50: Math.round(percentile(0.5)), p95, max: Math.round(latencies.at(-1)), elapsedMs: elapsed };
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
  const mismatches = [];
  for (const [path, value] of Object.entries(expected)) {
    const actual = readPath(body, path);
    if (JSON.stringify(actual) !== JSON.stringify(value)) mismatches.push(`${path}: expected ${JSON.stringify(value)} got ${JSON.stringify(actual)}`);
  }
  if (mismatches.length) fail("fiscal month mismatch\n" + mismatches.join("\n"));
  pass(`fiscal month ${month} matches the signed finance export (${Object.keys(expected).length} fields)`);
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
