import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("import preview, rule-version guard, atomic validation, and durable deduplication",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"b24-intake-"));
  const path=join(dir,"history.sqlite");
  const server=await startTestServer(dir,path,false);
  const database=new DatabaseSync(path);
  try{
    const admin=await login(server,"marwa.admin");
    const sales=await login(server,"sales.lead");
    async function request(route,body,cookie=admin,status=200){
      const response=await fetch(server.base+"/api/"+route,{
        method:body?"POST":"GET",headers:{Cookie:cookie,"Content-Type":"application/json"},body:body&&JSON.stringify(body)
      });
      const output=await response.json();
      assert.equal(response.status,status,JSON.stringify(output));
      return output;
    }
    const count=table=>Number(database.prepare("SELECT count(*) AS n FROM "+table).get().n);
    const first={subject:"P-1",city:"البصرة",zone:"المركز",product:"عصير",source:"DEMO-1",title:"انخفاض الطلب",
      baseline:100,actual:60,targetIQD:10000,actualIQD:6000,previousIQD:6500,periodDays:1,margin:.2,
      plan:"أعد التغطية",alternative:"اختبار عرض",budget:100,expected:300,owner:"sales.lead",date:"2025-01-01"};
    const rows=[first,{...first,source:"DEMO-2",date:"2025-01-02"}];
    const preview={dataset:"sales",rows,action:"preview"};
    await request("intake",preview,sales,403);
    assert.equal((await request("intake",{...preview,rows:[first,first]})).ready,false);
    assert.equal(count("cases"),0);
    const before=await request("intake",preview);
    assert.equal(before.ready,true);
    const {rules}=await request("rules");
    const rule=rules.find(r=>r.id==="sales");
    await request("rules",{...rule,days:3});
    await request("intake",{...preview,action:"commit",token:before.token},admin,409);
    assert.equal(count("intake_batches"),0);
    assert.equal(count("cases"),0);
    const after=await request("intake",preview);
    assert.equal(count("intake_register"),0);
    const commit={...preview,action:"commit",token:after.token};
    assert.equal((await request("intake",commit)).committed,true);
    assert.equal(count("intake_register"),2);
    assert.equal(count("cases"),0);
    assert.equal((await request("intake",commit)).alreadyImported,true);
    const third={...preview,rows:[{...first,date:"2025-01-03",source:"DEMO-3"}]};
    const final=await request("intake",third);
    assert.equal(count("cases"),0);
    await request("intake",{...third,action:"commit",token:final.token});
    assert.equal(count("cases"),1);
    assert.equal(count("intake_batches"),2);
    assert.equal((await request("rules")).audit.length,1);
    await server.close();
    const restarted=await startTestServer(dir,path,false);
    try{
      const cookie=await login(restarted,"marwa.admin");
      const response=await fetch(restarted.base+"/api/intake",{headers:{Cookie:cookie}});
      assert.equal(response.status,200);
      assert.equal((await response.json()).batches.length,2);
    }finally{await restarted.close();}
  }finally{database.close();await server.close();await rm(dir,{recursive:true,force:true});}
});
