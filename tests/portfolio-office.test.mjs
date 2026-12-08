import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

test("the portfolio connects strategy, accountable work, assignment, evidence and reports",async()=>{
  const branch=await mkdtemp(join(tmpdir(),"sezar-portfolio-"));
  const token=randomBytes(32).toString("hex");
  const server=await startTestServer(branch,undefined,true,{SEZAR_PORTFOLIO_REPORT_TOKEN:token});
  try{
    const [gm,sales,finance]=await Promise.all(["ceasar","sales.lead","laith.fin"].map(name=>login(server,name)));
    const call=async(path,cookie,body,status=200)=>{
      const r=await fetch(server.base+"/api/"+path,{method:body?"POST":"GET",
        headers:{Cookie:cookie,...(body?{"Content-Type":"application/json"}:{})},
        ...(body?{body:JSON.stringify(body)}:{})});
      const data=await r.json();
      assert.equal(r.status,status,JSON.stringify(data));
      return data;
    };
    const view=()=>call("portfolio",gm);
    const send=(payload,status)=>call("portfolio",gm,payload,status);
    const strategy=await call("strategy",gm);
    const first=strategy.document.objectives[0].metrics[0];
    const makeWork=(kind,title)=>({id:randomUUID(),title,kind,resultId:first.id,mechanism:"تفاصيل التحسن التشغيلي",
      department:"sales",market:"العراق",budget:100,hours:12,status:"active",estimate:null,estimateSource:"",secondary:null,observation:null});
    const parent=makeWork("programme","برنامج التغطية"),work=makeWork("project","مشروع زيارات العملاء");
    const setWork=(patch,status)=>call("strategy",gm,{action:"portfolio",version:strategy.version+1,
      portfolio:{work:[parent,{...work,...patch}],synergies:[]}},status);
    await call("strategy",gm,{action:"portfolio",version:strategy.version,portfolio:{work:[parent,work],synergies:[]}});
    const today=strategy.today;
    assert.equal((await fetch(server.base+"/api/portfolio")).status,401);
    await call("portfolio",sales,undefined,403);
    await call("portfolio",finance,{action:"unit",name:"المالية",parent:null},403);
    await send({action:"unit",name:"العمليات",parent:null});
    const unit=(await view()).units[0].id;
    await send({action:"unit",name:"التوزيع",parent:unit});
    const leaf=(await view()).units.find(x=>x.parent===unit).id;
    await send({action:"unit",id:unit,name:"العمليات",parent:leaf},422);
    await send({action:"plan",work:work.id,parent:parent.id,unit:leaf,start:today,due:today});
    const roleData=await call("raid",gm,{action:"role",name:"مسؤول الزيارات",department:"التوزيع"});
    const role=roleData.roles.find(r=>r.name==="مسؤول الزيارات").id;
    await call("raid",gm,{action:"holder",roleId:role,userId:"U-SALES",starts:today,ends:"2099-12-01"});
    await send({action:"role-unit",role,unit:leaf});
    await call("raid",gm,{action:"owner",nodeId:first.id,scope:"risk_closure",roleId:role});
    await call("raid",gm,{action:"create",nodeId:work.id,scope:"risk_closure",kind:"risk",title:"تداخل المسارات",
      detail:"مراجعة التغطية قبل التنفيذ",due:today,executorRole:null,amount:null,currency:null});
    await send({action:"activity",work:work.id,label:"اعتماد المسارات",kind:"activity",role:null,due:today});
    await send({action:"activity",work:work.id,label:"اكتمال أول جولة",kind:"milestone",role,due:today});
    const result=await view();
    const [a,b]=["اعتماد المسارات","اكتمال أول جولة"].map(label=>result.activities.find(x=>x.label===label));
    assert.equal(result.raci[0].source,"inherited");
    assert.equal(result.raci[0].accountable,role);
    assert.equal(result.metrics.milestones,1);
    await send({action:"link",before:a.id,after:b.id,why:"الاعتماد قبل الزيارة"});
    await send({action:"link",before:b.id,after:a.id,why:"إعادة ربط عكس الاتجاه"},409);
    await send({action:"link",before:work.id,after:b.id,why:"تعارض مع استكمال المشروع"},409);
    await setWork({status:"complete"},409);
    const inbox=await call("portfolio?inbox=1",sales);
    assert.deepEqual(inbox.tasks.map(x=>x.id),[b.id]);
    assert.equal(inbox.alerts.length,1);
    await call("portfolio",finance,{action:"progress",id:b.id,state:"done",proof:"FIN-1"},403);
    await call("portfolio",sales,{action:"progress",id:b.id,state:"done",proof:"SALES-1"},409);
    await send({action:"progress",id:a.id,state:"done",proof:"PLAN-7"});
    await call("portfolio",sales,{action:"progress",id:b.id,state:"done",proof:"SALES-1"});
    await setWork({status:"complete"});
    await send({action:"reading",kind:"metric",id:first.id,day:today,actual:128,reference:"ERP-NEW-1"});
    const strategyAfter=await call("strategy",gm);
    assert.equal(strategyAfter.objectives[0].metrics[0].reading.actual,128);
    await send({action:"benefit",work:work.id,label:"عدد زيارات إضافية",unit:"زيارة",due:today,baseline:100,target:120,direction:"increase"});
    const benefit=(await view()).benefits[0];
    await send({action:"reading",kind:"benefit",id:benefit.id,day:today,actual:120,reference:"VISITS-2026"});
    await send({action:"dashboard",view:"board",unit,widgets:["strategy","value"]});
    await call("portfolio",finance,{action:"dashboard",view:"board",unit:null,widgets:["strategy"]},403);
    const final=await view();
    assert.equal(final.metrics.completed,1);
    assert.equal(final.metrics.realized,1);
    assert.equal(final.snapshots[0].metrics.realized,1);
    assert.equal(final.settings[0].unit,unit);
    const snapshot=async(headers)=>fetch(server.base+"/api/portfolio/snapshot",{method:"POST",headers});
    assert.equal((await snapshot({})).status,401);
    const scheduled=await snapshot({Authorization:"Bearer "+token});
    assert.deepEqual(await scheduled.json(),{ok:true,day:today});
  }finally{
    await server.close();
    await rm(branch,{recursive:true,force:true});
  }
});
