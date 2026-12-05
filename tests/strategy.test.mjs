import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {randomUUID} from "node:crypto";
import {login,startTestServer} from "./account-fixtures.mjs";

test("strategy protects edits and computes objective status from key results and existing monthly records",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"b24-strategy-"));
  const server=await startTestServer(dir,join(dir,"cycle.sqlite"),false);
  try {
    const gm=await login(server,"ceasar"), finance=await login(server,"laith.fin");
    const admin=await login(server,"marwa.admin"), sales=await login(server,"sales.lead");
    async function call(path,cookie,body,expected=200){
      const response=await fetch(server.base+"/api/"+path,{
        method:body===undefined?"GET":"POST",
        headers:{...(cookie?{Cookie:cookie}:{}),"Content-Type":"application/json"},body:JSON.stringify(body),
      });
      const data=await response.json();
      assert.equal(response.status,expected,data.error);
      return data;
    }
    const initial=await call("strategy",gm);
    assert.equal(initial.version,0);
    assert.equal(initial.editable,true);
    await call("strategy",null,undefined,401);
    await call("strategy",sales,undefined,403);
    assert.equal((await call("strategy",finance)).editable,false);
    const period={start:"2025-01-01",end:"2025-01-31"};
    const manual={id:randomUUID(),kind:"kr",title:"اخفض الذمم",direction:"decrease",baseline:100,target:50,
      source:{mode:"manual",unit:"د.ع",actual:50,day:"2025-01-25",reference:"كشف-1"}};
    const monthly={id:randomUUID(),kind:"kpi",title:"إيراد البصرة",direction:"increase",baseline:0,target:1000,
      source:{mode:"monthly",metric:"revenue",month:"2025-01",branch:"BSR",product:"J1"}};
    const objective={id:randomUUID(),title:"جودة التوزيع",owner:"المالية",...period,metrics:[manual,monthly]};
    const missing={...objective,id:randomUUID(),title:"متابعة بلا قراءة",metrics:[{...manual,id:randomUUID(),
      source:{...manual.source,actual:null,day:null,reference:""}}]};
    const document={vision:"شركة توزيع يعتمد عليها",mission:"توصيل دقيق",objectives:[objective,missing]};
    await call("strategy",finance,{version:0,document},403);
    await call("strategy",gm,{version:0,document:{...document,objectives:[{...objective,metrics:[{...manual,target:150}]}]}},422);
    await call("strategy",gm,{version:0,document:{...document,objectives:[{...objective,start:"2025-01-02"}]}},422);
    const saved=await call("strategy",gm,{version:0,document});
    assert.equal(saved.version,1);
    assert.equal(saved.objectives[0].progress.percent,100);
    assert.equal(saved.objectives[0].progress.rag,"green");
    assert.equal(saved.objectives[0].metrics[1].reading.actual,null);
    assert.equal(saved.objectives[1].progress.rag,"unknown");
    await call("strategy",gm,{version:0,document},409);

    const row={document:"INV",line:"1",date:"2025-01-15",customer:"C1",branch:"BSR",product:"J1",quantity:9,revenue:900,source:"INV"};
    const rows=[row,{...row,document:"RET",quantity:-2,revenue:-200},{...row,document:"OTHER",branch:"BGD",revenue:1000}];
    const preview=await call("intake",admin,{dataset:"invoices",action:"preview",rows});
    assert.equal(preview.ready,true,JSON.stringify(preview.errors));
    await call("intake",admin,{dataset:"invoices",action:"commit",rows,token:preview.token});
    const measured=await call("strategy",finance);
    assert.equal(measured.objectives[0].metrics[1].reading.actual,700);
    assert.equal(measured.objectives[0].metrics[1].progress.rag,"red");
    assert.equal(measured.objectives[0].progress.rag,"green");
    const updated={...document,objectives:[{...objective,metrics:[{...manual,source:{...manual.source,actual:75}},monthly]},missing]};
    const second=await call("strategy",gm,{version:1,document:updated});
    assert.equal(second.objectives[0].progress.percent,50);
    assert.equal(second.objectives[0].progress.rag,"red");
    assert.equal((await call("strategy",gm)).version,2);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
