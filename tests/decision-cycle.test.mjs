import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

async function start(file) {
  const server = await startTestServer(dirname(file), file);
  try {
    return {...server, gm:await login(server,"ceasar"), sales:await login(server,"omar.sales"), admin:await login(server,"marwa.admin")};
  } catch (error) { await server.close(); throw error; }
}

test("decisions share a durable case, require four execution proofs and close only after qualifying evidence",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sezar-cycle-"));
 const file=join(dir,"history.sqlite");
 let server;
 try {
  server=await start(file);
  const read=async()=>await (await fetch(server.base+"/api/cycle",{headers:{Cookie:server.gm}})).json();
  const post=async(body,expect=200)=>{
    const r=await fetch(server.base+"/api/cycle",{method:"POST",headers:{"Content-Type":"application/json",Cookie:body.role==="gm"?server.gm:server.sales},
      body:JSON.stringify({request:randomUUID(),...body})});
    const data=await r.json();
    assert.equal(r.status,expect,JSON.stringify(data));
    return data;
  };
  const obs=async(payload,status=200)=>{
    const r=await fetch(server.base+"/api/observations",{method:"POST",headers:{"Content-Type":"application/json",Cookie:server.admin},body:JSON.stringify(payload)});
    const data=await r.json();
    assert.equal(r.status,status,JSON.stringify(data));
    return data;
  };
  const item=(data,id)=>data.cases.find(c=>c.id===id);
  const raw=await read();assert.equal(raw.mode,"demo");
  assert.equal(raw.cases[0].baseline-raw.cases[0].actual,48000000);
  const id="D-BAS-01";
  await post({role:"sales",id,version:1,action:"approve"},403);
  const change=await post({role:"gm",id,version:1,action:"change",note:"خطة حالات الاختبار"});
  const approval={request:randomUUID(),role:"gm",id,version:item(change,id).version,action:"approve"};
  const confirmed=await post(approval);
  assert.equal(item(confirmed,id).stage,"approved");
  assert.equal(item(await post(approval),id).version,item(confirmed,id).version);
  await post({...approval,action:"reject",note:"مختلف"},409);
  const assigned=await post({role:"gm",id,version:item(confirmed,id).version,action:"assign",
    tasks:item(confirmed,id).tasks.map(task=>({role:task.role,owner:task.owner,due:raw.today}))});
  assert.equal(item(assigned,id).stage,"assigned");
  await obs({caseId:id,kind:"measure",reference:"LATEST",actual:17000000});
  await post({role:"gm",id,version:item(assigned,id).version,action:"measure",offset:7,actual:17000000,source:"LATEST"},409);
  let active=item(assigned,id);
  for(const role of ["gm","sales","operations","marketing"]){
    await obs({caseId:id,kind:"proof",role,reference:"TEST-EXEC-"+role});
    active=item(await post({role,id,version:active.version,action:"proof",source:"TEST-EXEC-"+role}),id);
  }
  assert.equal(active.stage,"impact");
  assert.equal(active.closedAt,undefined);
  await obs({caseId:id,kind:"measure",reference:"EARLY",actual:17000000});
  await post({role:"gm",id,version:active.version,action:"measure",offset:1,actual:17000000,source:"EARLY"},409);
  const pilot=item(raw,"D-SUL-04");
  await post({role:"gm",id:pilot.id,version:pilot.version,action:"measure",offset:1,actual:9200000,source:pilot.tasks[0].proof},422);
  await obs({caseId:pilot.id,kind:"measure",reference:"PILOT-3",actual:450000});
  const insufficient=item(await post({role:"gm",id:pilot.id,version:pilot.version,action:"measure",offset:3,actual:450000,source:"PILOT-3"}),pilot.id);
  assert.equal(insufficient.stage,"impact");
  await obs({caseId:pilot.id,kind:"measure",reference:"PILOT-7",actual:6200000});
  const closed=item(await post({role:"gm",id:pilot.id,version:insufficient.version,action:"measure",offset:7,actual:6200000,source:"PILOT-7"}),pilot.id);
  assert.equal(closed.stage,"closed");
  assert.equal(closed.measures.length,2);
  const plan=await post({role:"sales",city:"البصرة",action:"visits-assign"});
  const scheduled=plan.visits.filter(x=>x.city==="البصرة"&&x.assigned);
  assert.equal(scheduled.length,15);
  const first=scheduled[0];
  const noSale=await post({role:"sales",id:first.id,action:"visit-proof",sold:0,source:"VISIT-1",reason:"نفاد"});
  assert.equal(noSale.visits.find(x=>x.id===first.id).sold,0);
  const sale=await post({role:"sales",id:first.id,action:"visit-proof",sold:500000,source:"INVOICE-1"});
  assert.equal(sale.visits.find(x=>x.id===first.id).sold,500000);
  await server.close();server=await start(file);
  const restarted=await read();
  assert.equal(item(restarted,id).stage,"impact");
  assert.equal(item(restarted,pilot.id).stage,"closed");
  const commercial=await (await fetch(server.base+"/api/cycle",{headers:{Cookie:server.sales}})).json();
  assert.equal(commercial.visits.find(x=>x.id===first.id).proof,"INVOICE-1");
 } finally {
  await server?.close();await rm(dir,{recursive:true,force:true});
 }
});

test("adds the original Karrada case to an existing database and respects the original sales threshold",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sezar-cycle-upgrade-"));
 const file=join(dir,"history.sqlite");
 let server;
 try {
  server=await start(file);
  const originalState=await (await fetch(server.base+"/api/cycle",{headers:{Cookie:server.gm}})).json();
  await server.close();
  await rm(file);
  const db=new DatabaseSync(file);
  db.exec("CREATE TABLE cycle_state(id INTEGER PRIMARY KEY,data TEXT)");
  const previous={...originalState,requests:{}};
  previous.cases=previous.cases.filter(c=>c.id!=="D-KAR-LEGACY");
  previous.cases[0].plan="historical approved test content";
  db.prepare("INSERT INTO cycle_state VALUES(1,?)").run(JSON.stringify(previous));
  db.close();

  server=await start(file);
  const state=await (await fetch(server.base+"/api/cycle",{headers:{Cookie:server.gm}})).json();
  assert.equal(state.cases[0].plan,"historical approved test content");
  const caseId="D-KAR-LEGACY";
  const c=state.cases.find(item=>item.id===caseId);
  assert.deepEqual([c.legacy.deviation,c.legacy.approval,c.legacy.task],["DV-001","AP-001","TK-101"]);
  assert.deepEqual([c.baseline,c.expected,c.budget,c.legacy.reportedCost],[400000,360000,850000,1850000]);

  await server.close();
  const writer=new DatabaseSync(file);
  const data={...state,requests:{}};
  const original=data.cases.find(item=>item.id===caseId);
  original.stage="impact";
  const assignment=new Date(state.today+"T12:00:00Z");
  assignment.setUTCDate(assignment.getUTCDate()-9);
  original.assignedAt=assignment.toISOString().slice(0,10);
  original.tasks.forEach(task=>{task.proof="TEST-PROOF-"+task.role;});
  const inadequate=structuredClone(original);
  inadequate.id="D-KAR-BELOW";
  data.cases.push(inadequate);
  writer.close();
  await rm(file);
  const fixture=new DatabaseSync(file);fixture.exec("CREATE TABLE cycle_state(id INTEGER PRIMARY KEY,data TEXT)");fixture.prepare("INSERT INTO cycle_state VALUES(1,?)").run(JSON.stringify(data));fixture.close();

  server=await start(file);
  for(const [id,actual,stage] of [[caseId,360000,"closed"],[inadequate.id,359999,"impact"]]){
   const obsRes=await fetch(server.base+"/api/observations",{method:"POST",headers:{"Content-Type":"application/json",Cookie:server.admin},body:JSON.stringify({caseId:id,kind:"measure",reference:"TEST-SALES-7-"+id,actual})});
   assert.equal(obsRes.status,200,await obsRes.text());
   const response=await fetch(server.base+"/api/cycle",{method:"POST",headers:{"Content-Type":"application/json",Cookie:server.gm},
     body:JSON.stringify({id,actual,source:"TEST-SALES-7-"+id,request:randomUUID(),role:"gm",version:1,action:"measure",offset:7})});
   const result=await response.json();
   assert.equal(response.status,200,JSON.stringify(result));
   assert.equal(result.cases.find(c=>c.id===id).stage,stage);
  }
 } finally {
  await server?.close();
  await rm(dir,{recursive:true,force:true});
 }
});
