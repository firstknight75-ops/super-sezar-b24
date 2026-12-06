import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, after, test } from "node:test";
import { startTestServer, login } from "./account-fixtures.mjs";

let server, dir, base, cookie;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "sezar-core-"));
  server = await startTestServer(dir);
  base = server.base;
  cookie = await login(server, "ceasar");
});
after(async () => {
  await server?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

const post = (operation, input, extra={}) => fetch(`${base}/api/decision-core`, {
  method:"POST",headers:{"Content-Type":"application/json",Cookie:cookie},
  body:JSON.stringify({operation,input,input_mode:"manual",reference:"اختبار HTTP",...extra}),
});

test("transfer is computed, independently verified, and respects weighted shared capacities", async () => {
  const product = "SKU-01";
  const input = {
    donors:[{warehouse:"A",product,units:10}],
    receivers:[{warehouse:"B",product,units:6,penalty:20}],
    docks:[{warehouse:"B",capacity:8}],
    lanes:[{from:"A",to:"B",capacity:8,fixed:3,eta_days:1,source:"fixture",
            items:[{product,weight:2,cost:2}]}],
    strategy:"wide_search",
  };
  const response = await post("transfer",input);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  const data=await response.json();
  assert.equal(data.engine,"sezar_core/0.1.0");
  assert.equal(data.read_only,true);
  assert.equal(data.result.moves[0].units,4);
  assert.equal(data.result.total_cost,51);
  assert.equal(data.result.do_nothing_cost,120);
  assert.equal(data.result.verification.feasible,true);
  input.docks[0].capacity=6;
  assert.equal((await (await post("transfer",input)).json()).result.moves[0].units,3);
  input.receivers.push(input.receivers[0]);
  assert.equal((await post("transfer",input)).status,422);
});

test("expiry separates horizon arrivals, missing dates and minimum remaining life", async () => {
  const response = await post("expiry",{
    as_of:"2026-11-01",horizon_end:"2026-11-05",min_shelf_days:2,available:60,
    lots:[{code:"old",units:20,expiry:"2026-11-06"},{code:"good",units:30,expiry:"2026-11-12"},
          {code:"missing",units:10,expiry:null}],
    inbound:[{reference:"PO-1",units:16,expected_on:"2026-11-05",expiry_on:"2026-11-07"},
             {reference:"PO-2",units:9,expected_on:"2026-11-06",expiry_on:"2026-11-18"}],
  });
  assert.equal(response.status,200);
  const { result }=await response.json();
  assert.equal(result.available,30);
  assert.equal(result.excluded_on_hand,30);
  assert.equal(result.eligible_inbound,16);
  assert.equal(result.outside_window_inbound,1);
  assert.equal(result.missing_lots[0].reference,"missing");
});

test("forecast uses history and distinguishes insufficient data", async () => {
  const history = Array.from({length:182},(_,i)=>[51,49,54,57,56,64,31][i%7]+i%5);
  const response = await post("demand",{start:"2025-10-01",horizon:9,history});
  assert.equal(response.status,200);
  const { result }=await response.json();
  assert.equal(result.first_forecast_day,"2026-04-01");
  assert.equal(result.daily.length,9);
  assert.ok(result.daily.every(row=>row.length===result.levels.length));
  const low = await post("demand",{start:"2025-10-01",horizon:9,history:[2,null,3]});
  assert.equal((await low.json()).result.status,"INSUFFICIENT_DATA");
});

test("pricing computes a bounded single-item scenario and rejects improper elasticity", async () => {
  const input={ price:1200,base_units:1800,elasticity:-1.4,unit_cost:795,floor_margin:.12,max_move:.1,stock_cap:2200 };
  const response=await post("pricing",input);
  assert.equal(response.status,200);
  const { result }=await response.json();
  assert.equal(result.status,"OK");
  assert.ok(result.recommended_price>=1080 && result.recommended_price<=1320);
  assert.equal(result.robustness.cases.length,2);
  assert.equal((await post("pricing",{...input,elasticity:1.4})).status,422);
});

test("request boundary rejects unsupported methods and malformed or oversized input", async () => {
  assert.equal((await fetch(`${base}/api/decision-core`)).status,405);
  assert.equal((await post("invalid",{})).status,422);
  const raw = (body,headers={}) => fetch(`${base}/api/decision-core`,{
    method:"POST",headers:{"Content-Type":"application/json",Cookie:cookie,...headers},body,
  });
  assert.equal((await raw("broken")).status,400);
  assert.equal((await raw("{}",{"Content-Type":"text/plain"})).status,415);
  assert.equal((await raw("{}",{"Sec-Fetch-Site":"cross-site"})).status,403);
  assert.equal((await raw("{}",{"Origin":"http://evil.example"})).status,403);
  assert.equal((await raw("{}",{"Origin":"null"})).status,403);
  assert.equal((await raw(JSON.stringify({operation:"invalid",input:{}}),{"Origin":base})).status,422);
  assert.equal((await raw(JSON.stringify({ input:"x".repeat(70*1024) }))).status,413);
});

test("the initial page requires an account while the worker ships in the build", async () => {
  const html=await (await fetch(base)).text();
  assert.match(html,/جارٍ التحقق من الجلسة/);
  assert.deepEqual(await (await fetch(base+"/api/access/session")).json(),{user:null});
  assert.equal((await fetch(base + "/api/decision-core", { method:"POST" })).status, 401);
  assert.ok(await readFile(".next/standalone/python/decision_worker.py","utf8"));
});
