import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {startTestServer,login} from "./account-fixtures.mjs";
test("wide search emits verified checkpoints and final result",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sezar-progress-"));const server=await startTestServer(dir);
 try{
  const cookie=await login(server,"ceasar"),product="A";
  const input={strategy:"wide_search",donors:[{warehouse:"S",product,units:20}],receivers:[{warehouse:"D",product,units:5,penalty:20}],docks:[{warehouse:"D",capacity:10}],lanes:[{from:"S",to:"D",capacity:10,fixed:2,eta_days:1,source:"TEST",items:[{product,weight:1,cost:1}]}]};
  const r=await fetch(server.base+"/api/decision-core",{method:"POST",headers:{Cookie:cookie,"content-type":"application/json",accept:"application/x-ndjson"},body:JSON.stringify({operation:"transfer",input_mode:"manual",reference:"T",input})});
  const rows=(await r.text()).trim().split("\n").map(x=>JSON.parse(x));
  assert.ok(rows.some(x=>x.checkpoint&&Array.isArray(x.checkpoint.moves)));assert.equal(rows.at(-1).reply.result.verification.feasible,true);
 }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
