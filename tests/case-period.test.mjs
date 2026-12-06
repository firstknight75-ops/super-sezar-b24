import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { login, startTestServer } from "./account-fixtures.mjs";

test("a case without a recorded period declares the gap and lets its owner record the duration",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-case-period-"));
  const cycle=join(folder,"cycle.sqlite");
  const server=await startTestServer(folder,cycle,false,{});
  try{
    const [gm,admin,sales]=await Promise.all(["ceasar","marwa.admin","sales.lead"].map(name=>login(server,name)));
    async function call(path,cookie,body,status=200){
      const response=await fetch(server.base+"/api/"+path,{
        method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})},
        body:body?JSON.stringify(body):undefined,
      });
      const value=await response.json();
      assert.equal(response.status,status,JSON.stringify(value));
      return value;
    }
    const today=(await call("cycle",gm)).today;
    const observation={topic:"cash",subject:"BR:PERIOD",city:"البصرة",zone:"المركز",product:"SKU",source:"AR-PERIOD",
      title:"تجاوز سقف الذمم",date:today,baseline:100,actual:1000,targetIQD:10000,actualIQD:6000,previousIQD:6500,
      margin:.2,plan:"تنفيذ التسوية",alternative:"مراجعة السقف",budget:100,expected:300,owner:"sales.lead"};
    const {caseId}=await call("observations",admin,observation);
    const readCase=async()=>(await call("cycle",gm)).cases.find(item=>item.id===caseId);
    assert.equal((await readCase()).periodDays,undefined);

    const setPeriod=async(cookie,periodDays,status=200)=>{
      const version=(await readCase()).version;
      return call("cycle",cookie,{id:caseId,action:"set-period",version,periodDays,request:randomUUID()},status);
    };
    assert.equal((await setPeriod(gm,0,422)).error!==undefined,true);
    assert.equal((await setPeriod(gm,367,422)).error!==undefined,true);
    assert.equal((await setPeriod(gm,30)).cases.find(item=>item.id===caseId).periodDays,30);
    assert.equal((await setPeriod(gm,21)).cases.find(item=>item.id===caseId).periodDays,21);
    assert.equal((await readCase()).log.at(-1).action,"تثبيت مدة الرصد");
    assert.equal((await setPeriod(sales,45,403)).error!==undefined,true);
    assert.equal((await readCase()).periodDays,21);

    const d=new DatabaseSync(cycle);
    try{
      assert.deepEqual({...d.prepare("SELECT period_days FROM case_periods WHERE case_id=?").get(caseId)},{period_days:21});
      assert.equal(d.prepare("SELECT count(*) AS n FROM decision_log WHERE case_id=? AND action='تثبيت مدة الرصد'").get(caseId).n,2);
      assert.throws(()=>d.prepare("INSERT INTO case_periods VALUES(?,?) ON CONFLICT(case_id) DO UPDATE SET period_days=excluded.period_days").run(caseId,0),/خارج النطاق/);
      assert.throws(()=>d.prepare("UPDATE case_periods SET period_days=? WHERE case_id=?").run(400,caseId),/خارج النطاق/);
    }finally{d.close();}
  }finally{await server.close();await rm(folder,{recursive:true,force:true});}
});
