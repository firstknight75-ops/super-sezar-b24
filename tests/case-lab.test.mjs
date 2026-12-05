import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("case lab compares outcomes reproducibly, blocks contested stock and freezes a selected run",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"case-lab-"));
  const server=await startTestServer(dir,join(dir,"cycle.sqlite"),false);
  try{
    const admin=await login(server,"marwa.admin"),gm=await login(server,"ceasar"),sales=await login(server,"sales.lead");
    const call=async(path,cookie,payload,status=200)=>{
      const headers={Cookie:cookie,"Content-Type":"application/json"};
      const response=await fetch(server.base+"/api/"+path,payload===undefined?{headers}:
        {method:"POST",headers,body:JSON.stringify(payload)});
      const data=await response.json();
      assert.equal(response.status,status,data.error);
      return data;
    };
    const observation={topic:"sales",subject:"LAB",city:"البصرة",zone:"المركز",product:"LAB",
      source:"lab/daily",title:"LAB",baseline:100,actual:50,targetIQD:10000,actualIQD:5000,
      previousIQD:6000,margin:.20,plan:"LAB",alternative:"ALT",budget:100,expected:300,owner:"sales.lead"};
    await call("observations",admin,{...observation,date:"2025-02-01"});
    const {caseId}=await call("observations",admin,{...observation,date:"2025-02-02"});
    const path="cases/"+caseId+"/scenario?operation=case_lab";
    const common={name:"Fixture",executor:"Operator",reference:"lab/reference",assumption:"Fixture assumptions",
      measureDay:7,demand:[3,5,8],price:10,unitCost:4,stock:10,inbound:0,arrivalDay:0,shelfLife:30,
      coldLoss:0,transport:0,cooling:0,intervention:0,capacity:10,receivables:0,collectionRate:0,creditLoss:0,donorLoss:0};
    const alternatives=[{...common,kind:"continue"},{...common,kind:"transfer",stockPool:"A",recipient:"B",poolUnits:30,inbound:30,
      transport:4,donorLoss:10},{...common,kind:"redistribution",stockPool:"A",recipient:"C",poolUnits:30,inbound:20},
      {...common,kind:"operations",stock:35}];
    const input={horizon:7,cashBudget:1000,alternatives};
    const first=await call(path,gm,input);
    assert.deepEqual(await call(path,gm,input),first);
    assert.equal(first.result.options[0].expectedImpact,0);
    assert.equal(first.result.requiresPortfolio,true);
    assert.equal(first.result.options[1].contested,true);
    assert.equal(first.result.preferred,3);
    assert.equal(first.result.portfolio.indices.length,1);
    assert.ok(first.result.portfolio.capital<=input.cashBudget);
    assert.deepEqual(first.result.portfolio.indices,[1]);
    await call(path,sales,input,403);
    assert.equal(first.run_id,undefined);
    assert.equal(first.result.options[0].viability,"baseline");
    assert.ok(first.result.options[3].expectedSales>first.result.options[0].expectedSales);
    assert.ok(Math.abs(first.result.options[3].expectedContribution-first.result.options[0].expectedContribution-
      first.result.options[3].expectedImpact)<=.011);
    const late={...common,kind:"transfer",inbound:20,arrivalDay:7,transport:100};
    const constrained={...input,cashBudget:50,alternatives:[alternatives[0],late]};
    const comparison=await call(path,gm,constrained);
    assert.deepEqual(comparison.result.options[1].blockers,["outside-horizon","cash-limit"]);
    assert.equal(comparison.result.options[1].viability,"negative");
    assert.equal(comparison.result.preferred,0);
    await call(path,gm,{...constrained,cashBudget:1000,selectedIndex:1},422);
    await call(path,gm,{...input,selectedIndex:1},422);
    await call(path,gm,{...input,horizon:0},422);
    const donor={branch:"بغداد",sku:"LAB",available:60,dailyDemand:5,minimumDays:8,source:"donor/ledger"};
    const protectedOptions=[alternatives[0],
      {...alternatives[1],inbound:14,donorCoverage:donor},
      {...alternatives[2],stockPool:"alias-two",inbound:12,donorCoverage:donor}];
    const protectedRun=await call(path,gm,{...input,alternatives:protectedOptions});
    assert.equal(protectedRun.result.options[1].coverage.transferable,20);
    assert.equal(protectedRun.result.options[1].coverage.before,12);
    assert.equal(protectedRun.result.options[1].coverage.after,9.2);
    assert.ok(protectedRun.result.portfolio.indices.length<=1);
    const boundary={...input,alternatives:[alternatives[0],{...protectedOptions[1],inbound:20}]};
    const atLimit=await call(path,gm,boundary);
    assert.equal(atLimit.result.options[1].coverage.after,8);
    const smallerPool={...boundary,alternatives:[alternatives[0],{...boundary.alternatives[1],poolUnits:19}]};
    assert.ok((await call(path,gm,smallerPool)).result.options[1].blockers.includes("stock-pool-limit"));
    const tooMuch={...boundary,alternatives:[alternatives[0],{...boundary.alternatives[1],inbound:21}]};
    assert.ok((await call(path,gm,tooMuch)).result.options[1].blockers.includes("donor-coverage"));
    await call(path,gm,{...tooMuch,selectedIndex:1},422);
    await call(path,gm,{...boundary,alternatives:[alternatives[0],{...boundary.alternatives[1],donorCoverage:{...donor,dailyDemand:0}}]},422);

    const offer={...common,kind:"offer",stock:20,demand:[4,4,4],intervention:12,offerTerms:{discount:2,scope:"all",gifts:0}};
    const offerInput={...input,alternatives:[{...alternatives[0],demand:[5,5,5]},offer]};
    const resultForOffer=async(overrides={})=>(await call(path,gm,{...offerInput,alternatives:[
      offerInput.alternatives[0],{...offer,...overrides},
    ]})).result.options[1];
    assert.deepEqual((await resultForOffer()).breakEven,{requiredUnits:18,additionalUnits:8,capacity:20,status:"reachable"});
    assert.equal((await resultForOffer({stock:17})).breakEven.status,"capacity-limit");
    assert.equal((await resultForOffer({offerTerms:{discount:6,scope:"all",gifts:0}})).breakEven.status,"margin-limit");
    assert.equal((await resultForOffer({offerTerms:{discount:2,scope:"incremental",gifts:0}})).breakEven.requiredUnits,13);
    const gifted=await resultForOffer({offerTerms:{discount:2,scope:"all",gifts:3}});
    assert.equal(gifted.breakEven.capacity,17);
    assert.equal(gifted.details.giftCost,12);
    const bridge={plan:{units:1200,price:45000,discount:0,purchase:30000,freight:0,service:0,source:"plan"},
      actual:{units:840,price:45000,discount:0,purchase:31000,freight:0,service:0,source:"actual"}};
    const explained=(await call(path,gm,{...input,contribution:bridge})).result.contributionBridge;
    assert.equal(explained.delta,-6240000);
    assert.equal(explained.drivers.reduce((sum,driver)=>sum+driver.value,0),explained.delta);
    const above=(await call(path,gm,{...input,contribution:{...bridge,actual:{...bridge.actual,units:1500}}})).result.contributionBridge;
    assert.ok(above.delta>0);
    const fx=(await call(path,gm,{...input,contribution:{plan:{...bridge.plan,purchase:20,exchangeRate:1500},
      actual:{...bridge.actual,purchase:22,exchangeRate:1550,discount:.05,freight:120,service:35}}})).result.contributionBridge;
    assert.equal(fx.drivers.find(driver=>driver.key==="exchange").value,-924000);
    assert.ok(Math.abs(fx.drivers.reduce((sum,driver)=>sum+driver.value,0)-fx.delta)<.001);

    const saved=await call(path,gm,{...input,selectedIndex:3});
    assert.equal(saved.result.selected.kind,"operations");
    assert.equal(saved.provenance.references[0],"lab/reference");
    const state=await call("cycle",gm);
    const version=state.cases.find(row=>row.id===caseId).version;
    await call("cycle",gm,{id:caseId,version,action:"approve",request:crypto.randomUUID(),runId:saved.run_id,
      approvedBudget:100,approvedTarget:200});
    const final=await call("cycle",gm);
    const approval=final.cases.find(row=>row.id===caseId).approval;
    assert.equal(approval.expected,200);
    assert.deepEqual(approval.result.selected,saved.result.selected);
    const updated={...input,alternatives:alternatives.map((option,i)=>i===3?
      {...option,stock:40,reference:"lab/revised"}:option)};
    await call(path,gm,{...updated,selectedIndex:0,followup:true},422);
    await call(path,gm,{...updated,horizon:6,selectedIndex:3,followup:true},422);
    const followup=await call(path,gm,{...updated,selectedIndex:3,followup:true});
    assert.equal(followup.operation,"case_lab_followup");
    assert.equal(followup.result.approvedRunId,saved.run_id);
    const refreshed=(await call("cycle",gm)).cases.find(row=>row.id===caseId);
    assert.equal(refreshed.labFollowup.impact,followup.result.selected.expectedImpact);
    assert.equal(refreshed.labFollowup.reference,"lab/revised");
    assert.equal(refreshed.expected,200);
    assert.deepEqual(refreshed.approval.result.selected,saved.result.selected);
    assert.ok(!refreshed.runs.some(row=>row.id===followup.run_id));


    const today=final.today;
    const periodStart=new Date(Date.parse(today)-7*86400000).toISOString().slice(0,10);
    const act=async(cookie,action,fields,status=200)=>{
      const current=(await call("cycle",gm)).cases.find(row=>row.id===caseId);
      return call("cycle",cookie,{id:caseId,version:current.version,action,request:crypto.randomUUID(),...fields},status);
    };
    async function execute(number){
      const reference="lab/proof-"+number;
      await act(gm,"assign",{tasks:[{role:"sales",owner:"sales.lead",due:today}]});
      await call("observations",admin,{caseId,kind:"proof",role:"sales",reference});
      await act(sales,"proof",{role:"sales",source:reference});
      const fixture=new DatabaseSync(join(dir,"cycle.sqlite"));
      try{fixture.prepare('UPDATE case_tasks SET "completedAt"=? WHERE case_id=?').run(periodStart,caseId);}
      finally{fixture.close();}
    }
    async function register(reference,actual){
      return call("observations",admin,{caseId,kind:"measure",reference,actual,periodStart,periodEnd:today});
    }
    await execute(1);
    const visibleToSales=(await call("cycle",sales)).cases.find(row=>row.id===caseId);
    assert.equal(visibleToSales.approval.operation,"case_lab");
    assert.equal(visibleToSales.approval.result,undefined);
    assert.equal(visibleToSales.approval.input,undefined);
    assert.equal(visibleToSales.labFollowup,undefined);
    await register("lab/revised",200);
    await act(gm,"measure",{source:"lab/revised",offset:7,actual:200},422);
    await register("lab/reference",200);
    await act(gm,"measure",{source:"lab/reference",offset:7,actual:200},422);
    await register("lab/loss",-20);
    await act(gm,"measure",{source:"lab/loss",offset:7,actual:-20});
    await act(gm,"retry",{note:"صحح التدخل بعد قياس الأثر"});
    await execute(2);
    await register("lab/independent",200);
    await act(gm,"measure",{source:"lab/independent",offset:7,actual:200});
    assert.equal((await call("cycle",gm)).cases.find(row=>row.id===caseId).stage,"closed");
  }finally{
    await server.close();
    await rm(dir,{recursive:true,force:true});
  }
});
