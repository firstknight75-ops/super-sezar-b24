import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

test("one commercial proposal passes through financial review and the owner's decision",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"sezar-offer-workflow-"));
  const server=await startTestServer(directory);
  try{
    const commercial=await login(server,"omar.sales");
    const finance=await login(server,"laith.fin");
    const owner=await login(server,"ceasar");
    const cycle=(cookie,input)=>fetch(server.base+"/api/cycle",{
      method:input?"POST":"GET",headers:{Cookie:cookie,...(input?{"Content-Type":"application/json"}:{})},
      body:input?JSON.stringify(input):undefined,
    });
    const request=randomUUID();
    const proposal={action:"offer-propose",kind:"pricing",request,title:"مقترح الربيع",city:"البصرة",
      zone:"المعقل",product:"منتج تجريبي",channel:"جملة",increasedUnits:100,contributionUnit:2000,
      directCost:20000,discountCost:10000,duration:14,plan:"حلّل الأثر قبل إصدار العرض"};
    assert.equal((await cycle(finance,proposal)).status,403);
    assert.equal((await cycle(owner,proposal)).status,403);
    const saved=await cycle(commercial,proposal);
    assert.equal(saved.status,200,await saved.clone().text());
    const id="OFR-"+request;
    const draft=(await saved.json()).cases.find(item=>item.id===id);
    assert.equal(draft.expected,170000);
    assert.equal(draft.log[0].action,"رفع مقترح تسعير");
    assert.equal((await cycle(commercial,proposal)).status,200);
    assert.equal((await cycle(commercial,{...proposal,directCost:20001})).status,409);
    const review=await cycle(finance,{action:"finance-review",id,version:draft.version,
      request:randomUUID(),recommendation:"approve",note:"التكلفة ضمن السقف المالي"});
    assert.equal(review.status,200);
    const reviewed=(await review.json()).cases.find(item=>item.id===id);
    assert.equal(reviewed.stage,"proposed");
    assert.match(reviewed.log.at(-1).note,/موافقة مالية/);
    const decision={action:"approve",id,version:reviewed.version,request:randomUUID()};
    assert.equal((await cycle(finance,decision)).status,403);
    const approved=await cycle(owner,decision);
    assert.equal(approved.status,200,await approved.clone().text());
    assert.equal((await approved.json()).cases.find(item=>item.id===id).stage,"approved");
    for(const [former,canonical] of [["view-core","mind-lab"],["view-pricing","offers"],["view-tasks","me"]]){
      const response=await fetch(server.base+"/"+former,{redirect:"manual"});
      assert.equal(response.status,307);
      assert.equal(new URL(response.headers.get("location"),server.base).pathname,"/"+canonical);
    }
  }finally{await server.close();await rm(directory,{recursive:true,force:true});}
});
