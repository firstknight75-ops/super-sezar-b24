import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { promisify } from "node:util";
import { login, startTestServer } from "./account-fixtures.mjs";

const exec=promisify(execFile);

test("commercial mode verifies fiscal data, closes a case, links funded impact and boots a restored database",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-commercial-"));
  const cycle=join(folder,"cycle.sqlite");
  const accounts=join(folder,"accounts.sqlite");
  const settings={SEZAR_COMMERCIAL:"1",SEZAR_MEASURE_WINDOWS:'{"cash":[1]}'};
  let server=await startTestServer(folder,cycle,false,settings);
  try{
    const [gm,admin,sales,finance,commercial]=await Promise.all(
      ["ceasar","marwa.admin","sales.lead","laith.fin","omar.sales"].map(name=>login(server,name)));
    async function call(path,cookie,body,status=200){
      const response=await fetch(server.base+"/api/"+path,{
        method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})},
        body:body?JSON.stringify(body):undefined,
      });
      const value=await response.json();
      assert.equal(response.status,status,JSON.stringify(value));
      return value;
    }
    assert.deepEqual(await call("health"),{ready:true});
    const today=(await call("cycle",gm)).today;
    const date=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    async function intake(dataset,rows,expected=true){
      const preview=await call("intake",admin,{action:"preview",dataset,rows});
      assert.equal(preview.ready,expected,JSON.stringify(preview));
      if(expected)assert.equal((await call("intake",admin,{action:"commit",dataset,rows,token:preview.token})).committed,true);
    }
    const invoice={document:"INV-A",line:"1",date:today,customer:"CL",branch:"BR",product:"SKU",quantity:4,revenue:4000,source:"LEDGER-A"};
    await intake("invoices",[invoice],false);
    await intake("branches",[{code:"BR",name:"البصرة",city:"البصرة",zone:"المركز",source:"BR"}]);
    await intake("products",[{code:"SKU",name:"الصنف",category:"غذاء",unit:"كرتون",source:"SKU"}]);
    await intake("customers",[{code:"CL",name:"العميل",city:"البصرة",channel:"الجملة",source:"CL"}]);
    await intake("invoices",[invoice]);
    await intake("vendors",[{code:"V1",name:"المورد",source:"VENDORS"}]);
    const delivery={document:"PO-A",line:"1",vendor:"V1",branch:"BR",product:"SKU",due:today,received:today,
      ordered:10,delivered:11,rejected:1,source:"RECEIPT-A"};
    await intake("supplierDeliveries",[delivery]);
    await intake("supplierDeliveries",[{...delivery,line:"2",ordered:12}]);
    const kpi=await call("plan-kpis",gm);
    assert.equal(kpi.reconciliation.sourceRevenue,4000);
    assert.equal(kpi.reconciliation.incomplete,1);
    assert.deepEqual(kpi.suppliers,[{code:"V1",lines:2,onTimeInFull:1,received:22,rejected:2}]);
    const caseInput={topic:"cash",subject:"BR:CL",city:"البصرة",zone:"المركز",product:"SKU",source:"AR-1",
      title:"تجاوز سقف الذمم",date:today,baseline:100,actual:160,targetIQD:10000,actualIQD:6000,
      previousIQD:6500,periodDays:1,margin:.2,plan:"تنفيذ التسوية",alternative:"مراجعة السقف",budget:100,
      expected:300,owner:"sales.lead"};
    const {caseId}=await call("observations",admin,caseInput);
    await call("observations",admin,{...caseInput,city:"بغداد",date:date(-1),source:"AR-2"},409);
    const readCase=async()=>(await call("cycle",gm)).cases.find(item=>item.id===caseId);
    const action=async(cookie,action,data={},status=200)=>call("cycle",cookie,
      {id:caseId,action,version:(await readCase()).version,request:randomUUID(),...data},status);
    assert.deepEqual((await readCase()).tasks.map(item=>item.role),["sales","finance"]);

    const scenarioBase={kind:"continue",name:"استمرار",executor:"الفريق",reference:"وقت العمليات",assumption:"توزيع وصول منتظم",
      measureDay:1,demand:[3,4,5],price:50,unitCost:10,stock:20,inbound:0,arrivalDay:0,shelfLife:7,coldLoss:0,
      transport:0,cooling:0,intervention:0,capacity:20,receivables:0,collectionRate:0,creditLoss:0,donorLoss:0};
    const result=await call("cases/"+caseId+"/scenario?operation=case_lab",gm,{
      horizon:1,cashBudget:100,alternatives:[scenarioBase,{...scenarioBase,kind:"operations",name:"وردية",
        shiftQueue:{stations:1,shiftMinutes:30,serviceMinutes:10,jobs:5,arrivalMinutes:0}}],
    });
    assert.deepEqual(result.result.options[1].shiftQueue,{completed:3,remaining:2,unstarted:2,averageWait:10,p90Wait:20,utilization:1});
    const kr=randomUUID(),work=randomUUID();
    const document={vision:"",mission:"",objectives:[{id:randomUUID(),title:"تحسين مساهمة العملاء",owner:"الإدارة",
      start:date(-4),end:date(10),metrics:[{id:kr,kind:"kr",title:"صافي المساهمة",direction:"increase",baseline:0,target:1000,
        source:{mode:"manual",unit:"د.ع",actual:null,day:null,reference:""}}]}]};
    await call("strategy",gm,{version:0,document});
    const portfolio={synergies:[],work:[{id:work,title:"تسوية عملاء الجملة",kind:"project",resultId:kr,
      mechanism:"تقليل خسارة التعثر المالي",department:"finance",market:"البصرة",budget:100,hours:1,status:"candidate",
      estimate:400,estimateSource:"دراسة تسوية",secondary:null,observation:null}]};
    await call("strategy",gm,{action:"portfolio",version:1,portfolio});
    const run=await call("strategy",gm,{action:"allocate",resultId:kr,secondaryId:null,budget:100,hours:1,cut:0});
    const raid=(cookie,data,status)=>call("raid",cookie,data,status);
    async function role(name,username){
      const snapshot=await raid(gm,{action:"role",name,department:"الإدارة"});
      const {id}=snapshot.roles.find(role=>role.name===name);
      await raid(gm,{action:"holder",roleId:id,userId:snapshot.accounts.find(user=>user.username===username).id,
        starts:date(-2),ends:date(4)});
      return id;
    }
    const owner=await role("مالك القرار المالي","laith.fin");
    const executor=await role("منفذ طلب التمويل","sales.lead");
    await raid(gm,{action:"owner",nodeId:kr,scope:"budget_approval",roleId:owner});
    const created=await raid(gm,{action:"create",nodeId:kr,scope:"budget_approval",kind:"decision",title:"طلب تمويل",
      detail:"تسوية الذمم للعميل",due:date(2),executorRole:executor,amount:100,currency:"IQD",
      source:{type:"portfolio",runId:run.runId,variant:"base"}});
    const fundingId=created.sources.find(row=>row.runId===run.runId).itemId;
    await raid(sales,{action:"submit",id:fundingId,reason:"تقديم طلب التسوية"});
    await raid(finance,{action:"decide",id:fundingId,accepted:true,reason:"اعتماد مبلغ التسوية"});
    const duplicateRun=await call("strategy",gm,{action:"allocate",resultId:kr,secondaryId:null,budget:100,hours:1,cut:0});
    await raid(gm,{action:"create",nodeId:kr,scope:"budget_approval",kind:"decision",title:"طلب تمويل متكرر",
      detail:"تسوية الذمم للعميل",due:date(2),executorRole:executor,amount:100,currency:"IQD",
      source:{type:"portfolio",runId:duplicateRun.runId,variant:"base"}},409);
    const link={action:"funded-impact",caseId,workId:work,fundingId,share:1,basis:"direct",
      rationale:"التسوية تخص العميل والفرع الواردين في المشروع."};
    assert.equal((await call("strategy",gm,{...link,share:0.5},422)).error!==undefined,true);
    assert.equal((await call("strategy",gm,{...link,basis:"shared",share:0},422)).error!==undefined,true);
    assert.equal((await call("strategy",gm,{...link,basis:"legacy"},422)).error!==undefined,true);
    await call("strategy",gm,link,422);

    await action(gm,"approve");
    await action(gm,"assign",{tasks:[{role:"sales",owner:"sales.lead",due:today},{role:"finance",owner:"sales.lead",due:today}]},422);
    await action(gm,"assign",{tasks:[{role:"sales",owner:"sales.lead",due:today},{role:"finance",owner:"laith.fin",due:today}]});
    for(const [proofRole,actor] of [["sales",sales],["finance",finance]]){
      const reference="AR-PROOF-"+proofRole;
      await call("observations",admin,{caseId,kind:"proof",role:proofRole,reference});
      if(proofRole==="sales")await action(commercial,"proof",{role:proofRole,source:reference},403);
      await action(actor,"proof",{role:proofRole,source:reference});
    }
    assert.equal((await readCase()).stage,"impact");
    const fixture=new DatabaseSync(cycle);
    try{fixture.prepare('UPDATE case_tasks SET "completedAt"=? WHERE case_id=?').run(date(-1),caseId);}
    finally{fixture.close();}
    await call("observations",admin,{caseId,kind:"measure",reference:"AR-MISSING",actual:500});
    await action(gm,"measure",{offset:1,actual:500,source:"AR-MISSING"},422);
    await call("observations",admin,{caseId,kind:"measure",reference:"AR-FINAL",actual:500,periodStart:date(-1),periodEnd:today});
    await action(gm,"measure",{offset:1,actual:500,source:"AR-FINAL"});
    assert.equal((await readCase()).stage,"closed");
    await call("strategy",commercial,link,403);
    const attribution=await call("strategy",gm,{...link,share:0.6,basis:"shared"});
    assert.equal(attribution.caseImpact[0].impact,400);
    assert.equal(attribution.caseImpact[0].share,0.6);
    assert.equal(attribution.caseImpact[0].basis,"shared");
    assert.equal(attribution.caseImpact[0].reference,"AR-FINAL");
    assert.equal(attribution.objectives[0].metrics[0].reading.actual,null);
    await call("strategy",gm,link,409);
    await call("strategy",gm,{action:"portfolio",version:2,portfolio:{work:[],synergies:[]}},409);
    const reads=await Promise.all(Array.from({length:20},()=>call("strategy",gm)));
    assert.ok(reads.every(data=>data.caseImpact[0].caseId===caseId));
    await server.close();

    const backup=join(folder,"backup"),restored=join(folder,"restored");
    const script="scripts/commercial-backup.mjs";
    const env={...process.env,SEZAR_ACCOUNTS_DB:accounts,SEZAR_CYCLE_DB:cycle};
    await exec(process.execPath,[script,"backup",backup],{env});
    await exec(process.execPath,[script,"verify",backup]);
    await exec(process.execPath,[script,"restore",backup,restored]);
    server=await startTestServer(folder,join(restored,"decision-cycle.sqlite"),false,{
      ...settings,SEZAR_ACCOUNTS_DB:join(restored,"accounts.sqlite"),
    });
    const restoredGm=await login(server,"ceasar");
    assert.equal((await call("strategy",restoredGm)).caseImpact[0].caseId,caseId);
  }finally{
    await server.close();
    await rm(folder,{recursive:true,force:true});
  }
});
