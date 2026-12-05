import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";
for (const strict of [false,true]) {
test(strict?"proposed policy rejects a measurement missing its period":"live ingestion, distinct duties, verified source documents and immutable audit",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"decision-v2-"));
 const server=await startTestServer(dir,join(dir,"cycle.sqlite"),false,{SEZAR_REQUIRE_MEASURE_PERIOD:strict?"1":"0"});
 try{
  const admin=await login(server,"marwa.admin"),gm=await login(server,"ceasar"),sales=await login(server,"sales.lead"),finance=await login(server,"laith.fin");
  const post=async(path,cookie,payload,status=200)=>{
    const r=await fetch(server.base+"/api/"+path,{method:"POST",headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;
  };
  const state=async()=>await(await fetch(server.base+"/api/cycle",{headers:{Cookie:gm}})).json();
  assert.equal((await state()).mode,"live");assert.equal((await state()).cases.length,0);
  const today=(await state()).today;
  const input={topic:"sales",subject:"P-1",city:"البصرة",zone:"المركز",product:"عصير",source:"ERP-1",title:"انخفاض الطلب",baseline:100,actual:60,targetIQD:10000,actualIQD:6000,previousIQD:6500,margin:.2,plan:"أعد التغطية",alternative:"اختبار عرض",budget:100,expected:300,owner:"sales.lead",date:"2025-01-01"};
  await post("observations",sales,input,403);
  assert.equal((await post("observations",admin,input)).caseId,null);
  const next={...input,date:"2025-01-02",source:"ERP-2"};
  const {caseId:id}=await post("observations",admin,next);
  assert.ok(id);assert.equal((await post("observations",admin,next)).caseId,id);
  assert.equal((await state()).cases[0].metrics.length,2);
  const core=await post("cases/"+id+"/scenario?operation=demand",gm,{});assert.equal(core.result.status,"INSUFFICIENT_DATA");
  assert.equal(core.input_basis.quantityUnit,"unverified");
  const act=async(who,action,data={},status=200)=>post("cycle",who,{id,action,version:(await state()).cases[0].version,request:randomUUID(),...data},status);
  await act(sales,"approve",{},403);await act(finance,"finance-review",{note:"الميزانية مقبولة"});
  await act(gm,"approve");await act(gm,"assign",{tasks:[{role:"sales",owner:"sales.lead",due:today}]});
  await act(sales,"proof",{role:"sales",source:"ERP-PROOF"},422);
  await post("observations",admin,{caseId:id,kind:"proof",role:"sales",reference:"ERP-PROOF"});
  await act(sales,"proof",{role:"sales",source:"ERP-PROOF"});
  assert.equal((await state()).cases[0].stage,"impact");
  const offset=(await state()).cases[0].windows?.at(-1)??7;
  const previous=new Date(Date.parse(today)-offset*86400000).toISOString().slice(0,10);
  function ageExecution(){
    // Advance the fixture's execution date without changing the host clock.
    const fixture=new DatabaseSync(join(dir,"cycle.sqlite"));
    try{fixture.prepare('UPDATE case_tasks SET "completedAt"=? WHERE case_id=?').run(previous,id);}
    finally{fixture.close();}
  }
  async function importMeasure(reference,actual,periodStart=previous){
    const rows=[{caseId:id,reference,actual,periodStart,periodEnd:today}];
    const input={dataset:"measure",rows};
    const preview=await post("intake",admin,{...input,action:"preview"});
    assert.equal(preview.ready,true,JSON.stringify(preview));
    const result=await post("intake",admin,{...input,action:"commit",token:preview.token});
    assert.equal(result.committed,true,JSON.stringify(result));
  }
  await importMeasure("ERP-EARLY",200,today);
  await act(gm,"measure",{source:"ERP-EARLY",offset,actual:200},422);
  ageExecution();
  const legacy=await post("observations",admin,{caseId:id,kind:"measure",reference:"LEGACY",actual:200});
  assert.equal(legacy.periodStatus,"missing-period");
  if(strict)await act(gm,"measure",{source:"LEGACY",offset,actual:200},422);
  await post("observations",admin,{caseId:id,kind:"measure",reference:"INVALID",actual:200,periodStart:"2025-02-30",periodEnd:today},422);
  const documented=await post("observations",admin,{caseId:id,kind:"measure",reference:"ERP-LOW",actual:200,periodStart:previous,periodEnd:today});
  assert.equal(documented.periodStatus,"documented");
  await act(gm,"measure",{source:"ERP-LOW",offset,actual:200});
  assert.equal((await state()).cases[0].stage,"impact");
  assert.deepEqual((await state()).cases[0].measures[0].evidencePeriod,{status:"documented",start:previous,end:today,timezone:"Asia/Baghdad"});
  await act(gm,"retry",{note:"راجع أسباب الانحراف وأعد التغطية"});
  assert.equal((await state()).cases[0].correctionHistory[0].measures[0].actual,200);
  await act(gm,"assign",{tasks:[{role:"sales",owner:"sales.lead",due:today}]});
  await post("observations",admin,{caseId:id,kind:"proof",role:"sales",reference:"ERP-PROOF-2"});
  await act(sales,"proof",{role:"sales",source:"ERP-PROOF-2"});
  ageExecution();
  await importMeasure("ERP-PASS",450);
  await act(gm,"measure",{source:"ERP-PASS",offset,actual:450});
  assert.equal((await state()).cases[0].stage,"closed");

  const db=new DatabaseSync(join(dir,"cycle.sqlite"));try{assert.throws(()=>db.exec("DELETE FROM decision_log"),/immutable/);}finally{db.close();}
 }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
}
