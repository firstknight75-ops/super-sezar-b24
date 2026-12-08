import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {login,startTestServer} from "./account-fixtures.mjs";

// The stock path is not covered by the collection/funding fixture. This walks a
// real stock observation through approval, assignment, execution proofs, an
// independent measured period and closure, then restarts the server on the same
// pair and reads the durable log back.
test("a stock case closes with measured evidence and survives a restart",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-stock-journey-"));
  const cycle=join(folder,"decision-cycle.sqlite");
  const settings={SEZAR_COMMERCIAL:"1",SEZAR_MEASURE_WINDOWS:'{"stock":[1]}'};
  let server;
  try{
    server=await startTestServer(folder,cycle,false,settings);
    const gm=await login(server,"ceasar");
    const admin=await login(server,"marwa.admin");
    const sales=await login(server,"sales.lead");
    const operations=await login(server,"omar.sales");

    async function call(path,cookie,body,status=200){
      const response=await fetch(server.base+"/api/"+path,{
        method:body?"POST":"GET",
        headers:{...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},
        body:body?JSON.stringify(body):undefined,
      });
      const value=await response.json();
      assert.equal(response.status,status,JSON.stringify(value));
      return value;
    }
    const state=()=>call("cycle",gm);
    const record=async id=>(await state()).cases.find(item=>item.id===id);
    const act=async(cookie,id,action,data={},status=200)=>call("cycle",cookie,
      {id,action,version:(await record(id)).version,request:randomUUID(),...data},status);

    const health=await call("health");
    assert.deepEqual(health,{ok:true});

    const today=(await state()).today;
    const date=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const observation={
      topic:"stock",subject:"BR:ST",city:"البصرة",zone:"المركز",product:"لبن مبرد",
      source:"STOCK-AR-1",title:"قرب انتهاء صلاحية دفعة مبردة",date:today,
      baseline:30,actual:5,quantity:120,
      targetIQD:10000,actualIQD:6000,previousIQD:6500,periodDays:1,margin:.2,
      plan:"اسحب الدفعة القريبة من الانتهاء ووزعها على مسار سريع",
      alternative:"تخفيض سعر الدفعة",budget:100,expected:300,owner:"sales.lead",
    };
    const observed=await call("observations",admin,observation);
    assert.ok(observed.caseId,"the stock observation raises a case");
    const caseId=observed.caseId;
    let current=await record(caseId);
    assert.equal(current.topic,"stock");
    assert.equal(current.stage,"proposed");
    assert.deepEqual(current.tasks.map(task=>task.role),["sales","operations"]);

    await act(gm,caseId,"approve");
    current=await record(caseId);
    assert.equal(current.stage,"approved");
    await act(gm,caseId,"assign",{tasks:current.tasks.map(task=>({
      role:task.role,owner:task.role==="sales"?"sales.lead":"omar.sales",due:today,
    }))});
    current=await record(caseId);
    assert.equal(current.stage,"assigned");

    for(const [role,cookie] of [["sales",sales],["operations",operations]]){
      const reference=`STOCK-EXEC-${role}`;
      await call("observations",admin,{caseId,kind:"proof",role,reference});
      await act(cookie,caseId,"proof",{role,source:reference});
    }
    current=await record(caseId);
    assert.equal(current.stage,"impact","every execution proof moves the case to measurement");

    // The measurement window opens one day after execution. Moving the recorded
    // completion day back keeps the check real without waiting a day.
    const fixture=new DatabaseSync(cycle);
    try{fixture.prepare('UPDATE case_tasks SET "completedAt"=? WHERE case_id=?').run(date(-1),caseId);}
    finally{fixture.close();}
    await call("observations",admin,{caseId,kind:"measure",reference:"STOCK-MEASURE-1",
      actual:500,periodStart:date(-1),periodEnd:today});
    await act(gm,caseId,"measure",{offset:1,actual:500,source:"STOCK-MEASURE-1"});
    current=await record(caseId);
    assert.equal(current.stage,"closed","500 - 100 budget clears the 300 target");
    assert.equal(current.measures[0].evidencePeriod.status,"documented");
    assert.equal(current.measures[0].source,"STOCK-MEASURE-1");

    const actions=new Set(current.log.map(entry=>entry.action));
    for(const action of ["اكتشاف انحراف","اعتماد الخطة","تكليف التنفيذ","إثبات التنفيذ","قياس الأثر","إغلاق بالأثر"]){
      assert.ok(actions.has(action),`the decision log keeps ${action}`);
    }

    await server.close();
    server=await startTestServer(folder,cycle,false,{...settings,SEZAR_MFA_KEY:server.mfaKey,testMfa:server.mfa,testSeeds:server.seeds});
    const restartedGm=await login(server,"ceasar");
    const restarted=await (await fetch(server.base+"/api/cycle",{headers:{Cookie:restartedGm}})).json();
    const reopened=restarted.cases.find(item=>item.id===caseId);
    assert.ok(reopened,"the stock case survives the restart");
    assert.equal(reopened.stage,"closed");
    assert.equal(reopened.tasks.every(task=>task.proof),true);
    assert.equal(reopened.measures[0].evidencePeriod.status,"documented");
    assert.ok(reopened.log.some(entry=>entry.action==="اعتماد الخطة"));
    assert.ok(reopened.log.some(entry=>entry.action==="إغلاق بالأثر"));
  }finally{
    await server?.close();
    await rm(folder,{recursive:true,force:true});
  }
});
