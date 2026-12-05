import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";
import {validDecisionIQD} from "../src/lib/cycle/money.ts";

test("decision amounts preserve original IQD integer and safe range rules",()=>{
  assert.equal(validDecisionIQD(0),true);
  assert.equal(validDecisionIQD(0,1),false);
  assert.equal(validDecisionIQD(1e13),true);
  for(const rejected of [1e13+1,12.50,-1,Infinity,"12",null])
    assert.equal(validDecisionIQD(rejected),false);
});

test("opt-in demand policy distinguishes undocumented metrics from a registered daily unit series",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"proposed-demand-"));
  const server=await startTestServer(dir,join(dir,"cycle.sqlite"),false,{SEZAR_REQUIRE_VERIFIED_DEMAND_UNIT:"1"});
  try {
    const admin=await login(server,"marwa.admin"),gm=await login(server,"ceasar");
    const post=async(path,cookie,payload,status=200)=>{
      const response=await fetch(server.base+"/api/"+path,{method:"POST",
        headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(payload)});
      assert.equal(response.status,status);
      return response.json();
    };
    const observation={topic:"sales",subject:"TEST",source:"synthetic",city:"بغداد",zone:"المركز",
      product:"TEST",title:"TEST",baseline:100,actual:40,periodDays:1,targetIQD:100000,actualIQD:40000,previousIQD:40000,
      margin:.2,plan:"TEST",alternative:"TEST",budget:100,expected:200,owner:"sales.lead"};
    await post("observations",admin,{...observation,date:"2025-03-01"});
    const {caseId}=await post("observations",admin,{...observation,date:"2025-03-02"});
    const path="cases/"+caseId+"/scenario?operation=demand";
    const rejected=await post(path,gm,{},422);
    assert.equal(rejected.input_basis.quantityUnit,"unverified");
    const rows=[{caseId,operation:"demand",reference:"DAILY-1",source:"synthetic",input:{
      start:"2025-03-01",history:[4,5],horizon:7,
      evidence:{unit:"item-unit",series:"daily-demand",reference:"DAILY-1"},
    }}];
    const preview=await post("intake",admin,{dataset:"scenarios",action:"preview",rows});
    await post("intake",admin,{dataset:"scenarios",action:"commit",rows,token:preview.token});
    const accepted=await post(path,gm,{});
    assert.equal(accepted.input_basis.quantityUnit,"item-unit");
    assert.equal(accepted.input_basis.period.end,"2025-03-02");
    assert.equal(accepted.result.status,"INSUFFICIENT_DATA");
  } finally {
    await server.close();
    await rm(dir,{recursive:true,force:true});
  }
});
