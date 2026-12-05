import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("RAID derives ownership, enforces capped delegation and financial separation, and persists its audit",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"raid-test-"));
  const database=join(folder,"cycle.sqlite");
  let server=await startTestServer(folder,database,true);
  try{
    const gm=await login(server,"ceasar"),finance=await login(server,"laith.fin");
    const commercial=await login(server,"omar.sales"),sales=await login(server,"sales.lead");
    async function call(path,cookie,input,status=200){
      const response=await fetch(server.base+"/api/"+path,{method:input?"POST":"GET",headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(input)});
      const data=await response.json();
      assert.equal(response.status,status,JSON.stringify(data));
      return data;
    }
    const go=(cookie,input,status)=>call("raid",cookie,input,status);
    const initial=await go(gm);
    const revision=(await call("strategy",gm)).version;
    const key=randomUUID(),today=initial.today;
    const date=(offset)=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const objective={id:randomUUID(),title:"جودة التوصيل",owner:"مسؤول قديم",start:date(-7),end:date(20),metrics:[
      {id:key,kind:"kr",title:"التسليم في الموعد",baseline:85,target:95,direction:"increase",
        source:{mode:"manual",unit:"%",actual:null,day:null,reference:""}}]};
    await call("strategy",gm,{version:revision,document:{vision:"",mission:"",objectives:[objective]}});
    const makeProject=(title,fields={})=>({id:randomUUID(),title,kind:"project",resultId:key,
      department:"logistics",market:"البصرة",budget:500,hours:5,mechanism:"تقليل تأخر المركبات في المسارات",
      status:"candidate",estimate:null,estimateSource:"",secondary:null,observation:null,...fields});
    const project=makeProject("مشروع التوزيع");
    const save=(version,work,status=200)=>call("strategy",gm,{action:"portfolio",version,portfolio:{work,synergies:[]}},status);
    await save(revision+1,[project]);
    async function role(name,username){
      const data=await go(gm,{action:"role",name,department:"الفريق"});
      const roleId=data.roles.find(r=>r.name===name).id;
      await go(gm,{action:"holder",roleId,userId:data.accounts.find(u=>u.username===username).id,starts:date(-1),ends:date(10)});
      return roleId;
    }
    const a=await role("مالك التمويل","laith.fin"), r=await role("مقدم التمويل","laith.fin"), deputy=await role("بديل التمويل","omar.sales");
    await go(gm,{action:"owner",nodeId:key,scope:"budget_approval",roleId:a});
    const input={action:"create",nodeId:project.id,kind:"decision",scope:"budget_approval",
      title:"موازنة توزيع",detail:"طلب تمويل تحسين المسارات",due:date(3),executorRole:r,amount:500,currency:"IQD"};
    await go(gm,{...input,nodeId:randomUUID()},422);
    const create=await go(gm,input);
    const item=create.items[0];
    assert.equal(item.accountability.source,"inherited");
    assert.equal((await go(sales)).items.length,0);
    const consulted=await role("مستشار التوزيع","sales.lead");
    await go(finance,{action:"participant",id:item.id,kind:"C",roleId:consulted});
    await go(finance,{action:"participant",id:item.id,kind:"I",roleId:deputy});
    assert.equal((await call("raid?inbox=1",sales)).rows[0].kind,"C");
    assert.equal((await call("raid?inbox=1",commercial)).rows.length,0);
    await save(revision+1,[],409);
    const submit={action:"submit",id:item.id,reason:"طلب موثق بالعرض المالي"};
    await go(finance,submit);
    const sign={action:"decide",id:item.id,accepted:true,reason:"اعتماد مبلغ تخصيص المسارات"};
    await go(finance,sign,409);
    await go(commercial,{action:"reply",id:item.id,roleId:consulted,reason:"رد من حساب غير مخول"},403);
    await go(sales,{action:"reply",id:item.id,roleId:consulted,reason:"راجعت أثر الشحن على التغطية"});
    assert.equal((await call("raid?inbox=1",sales)).rows.length,0);
    await go(sales,sign,403);
    await go(finance,sign,409);
    await go(finance,{action:"exception",id:item.id,reason:"استثناء لا يمكنه إقراره"},403);
    await go(gm,{action:"exception",id:item.id,reason:"استثناء مؤقت مع مراجعة المدير العام"});
    assert.equal((await go(finance,sign)).items[0].status,"accepted");
    assert.equal((await call("raid?inbox=1",commercial)).rows[0].kind,"I");
    await go(commercial,{action:"seen",id:item.id,roleId:deputy});
    assert.equal((await call("raid?inbox=1",commercial)).rows.length,0);

    const candidate=makeProject("مشروع محسوب",{budget:100,hours:3,estimate:2,estimateSource:"دراسة تجريبية"});
    await save(revision+2,[project,candidate]);
    const calculate=(cookie=gm)=>call("strategy",cookie,{action:"allocate",resultId:key,secondaryId:null,budget:140,hours:6,cut:25});
    assert.equal((await calculate(finance)).runId,null);
    const run=await calculate();
    const fundingExecutor=await role("منفذ الحزمة","sales.lead");
    const form={...input,nodeId:key,executorRole:fundingExecutor,amount:100,title:"حزمة تمويل مرتبطة",source:{type:"portfolio",runId:run.runId,variant:"base"}};
    await go(gm,{...form,amount:90},422);
    const funding=await go(gm,form);
    assert.equal(JSON.parse(funding.sources.find(x=>x.runId===run.runId).snapshot).budget,100);
    await go(gm,form,409);
    const fundingId=funding.sources.find(x=>x.runId===run.runId).itemId;
    await go(sales,{...submit,id:fundingId});
    await save(revision+3,[project,{...candidate,budget:110}]);
    await go(finance,{...sign,id:fundingId},409);
    await go(gm,form,409);
    await go(finance,{...sign,id:fundingId,accepted:false});
    const fresh=await calculate();
    const freshData=await go(gm,{...form,amount:110,
      source:{...form.source,runId:fresh.runId}});
    const freshId=freshData.sources.find(x=>x.runId===fresh.runId).itemId;
    await go(sales,{...submit,id:freshId});
    assert.equal((await go(finance,{...sign,id:freshId})).items.find(i=>i.id===freshId).status,"accepted");
    await go(gm,{action:"owner",nodeId:key,scope:"action_completion",roleId:a});
    const caseData=await call("cycle",gm);
    const original=caseData.cases.find(c=>c.tasks.some(t=>t.role==="sales"));
    assert.ok(original);
    const linked=await go(gm,{...input,nodeId:key,title:"إجراء مرتبط بقضية",kind:"action",scope:"action_completion",amount:null,currency:null,
      source:{type:"task",caseId:original.id,taskRole:"sales"}});
    assert.ok(linked.sources.some(s=>s.caseId===original.id&&s.taskRole==="sales"));
    await go(finance,{action:"delegate",nodeId:key,scope:"budget_approval",
      toRole:deputy,starts:today,ends:date(3),cap:200,currency:"IQD",reason:"غياب المالك لمدة محددة"});
    await go(commercial,{action:"delegate",nodeId:project.id,scope:"budget_approval",
      toRole:a,starts:today,ends:date(2),cap:100,currency:"IQD",reason:"تفويض آخر للفترة نفسها"},422);
    const low=(await go(gm,{...input,title:"طلب تحت السقف",amount:180})).items.find(i=>i.title==="طلب تحت السقف");
    const high=(await go(gm,{...input,title:"طلب خارج السقف"})).items.find(i=>i.title==="طلب خارج السقف");
    const usd=(await go(gm,{...input,title:"طلب بعملة مختلفة",amount:180,currency:"USD"})).items.find(i=>i.title==="طلب بعملة مختلفة");
    assert.equal(low.accountability.source,"delegated");
    assert.equal(high.accountability.source,"inherited");
    assert.equal(high.accountability.outsideCap,true);
    assert.equal(usd.accountability.outsideCap,true);
    await go(finance,{...submit,id:low.id});
    await go(finance,{...sign,id:low.id},403);
    assert.equal((await go(commercial,{...sign,id:low.id})).items.find(i=>i.id===low.id).status,"accepted");
    await go(finance,{action:"revoke",id:(await go(gm)).delegations[0].id,reason:"عودة المالك قبل نهاية الإجازة"});
    const connection=new DatabaseSync(database);
    try{
      connection.exec("PRAGMA foreign_keys=ON");
      assert.throws(()=>connection.prepare("UPDATE raid_item SET node_id=? WHERE id=?").run(randomUUID(),item.id),/FOREIGN KEY/);
      assert.throws(()=>connection.exec("DELETE FROM raid_audit"),/immutable/);
    }finally{connection.close();}
    await server.close();
    server=await startTestServer(folder,database,true);
    const saved=await go(await login(server,"ceasar"));
    assert.ok(saved.log.some(e=>e.action==="decide"&&e.itemId===low.id));
    assert.equal(saved.items.find(i=>i.id===low.id).accountability.source,"inherited");
  }finally{await server.close();await rm(folder,{recursive:true,force:true});}
});
