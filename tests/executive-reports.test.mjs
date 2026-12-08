import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

test("the commercial director can raise a monitored case, and reliability uses registered data",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"sezar-executive-report-"));
  const server=await startTestServer(directory);
  try{
    const owner=await login(server,"ceasar"),commercial=await login(server,"omar.sales"),sales=await login(server,"sales.lead");
    const call=(path,cookie,data)=>fetch(server.base+path,{method:data?"POST":"GET",headers:{Cookie:cookie,
      ...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined});
    const record=(await (await call("/api/cycle",commercial)).json()).cases.find(c=>c.id==="D-BAS-01");
    const payload={action:"raise-case",id:record.id,version:record.version,note:"تراجع المبيعات يستلزم قرارًا من الإدارة",request:randomUUID()};
    assert.equal((await call("/api/cycle",owner,payload)).status,403);
    const response=await call("/api/cycle",commercial,payload);
    assert.equal(response.status,200,await response.clone().text());
    const raised=(await response.json()).cases.find(c=>c.id===record.id);
    assert.equal(raised.stage,record.stage);
    assert.equal(raised.log.at(-1).action,"رفع القضية للإدارة");
    assert.equal((await call("/api/cycle",commercial,{...payload,request:randomUUID(),version:raised.version})).status,409);
    assert.equal((await call("/api/reliability",sales)).status,403);
    const first=(await (await call("/api/reliability",owner)).json());
    assert.equal(first.score,0);
    const db=new DatabaseSync(join(directory,"history.sqlite"));
    try{
      const insert=db.prepare("INSERT INTO intake_register VALUES(?,?,?,?)");
      insert.run("branches",'["B1"]',"test",JSON.stringify({code:"B1",city:"البصرة",source:"test"}));
      insert.run("invoices",'["A",1]',"test",JSON.stringify({date:first.today,branch:"B1",source:"test"}));
    }finally{db.close();}
    const next=(await (await call("/api/reliability",owner)).json());
    assert.equal(next.score,11.25);
    const field=next.groups.find(g=>g.id==="sales").sources.find(s=>s.id==="salesTargets");
    assert.equal(field.potential,10);
  }finally{await server.close();await rm(directory,{recursive:true,force:true});}
});
