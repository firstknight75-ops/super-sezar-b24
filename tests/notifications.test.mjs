import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

const CASE="D-BAS-01";

async function start(file) {
  const server = await startTestServer(dirname(file), file);
  try {
    return {...server,
      gm:await login(server,"ceasar"),
      sales:await login(server,"omar.sales"),
      admin:await login(server,"marwa.admin")};
  } catch (error) { await server.close(); throw error; }
}

function rows(file,sql,...params){
  const db=new DatabaseSync(file);
  try{return db.prepare(sql).all(...params);}finally{db.close();}
}
async function post(server,cookie,body){
  const response=await fetch(server.base+"/api/cycle",{method:"POST",
    headers:{"Content-Type":"application/json",Cookie:cookie},
    body:JSON.stringify({request:randomUUID(),...body})});
  return {status:response.status,data:await response.json()};
}
const notices=(data,id,role)=>data.notifications.filter(row=>row.caseId===id&&row.taskRole===role);

test("overdue tasks notify the assignee and the escalation owner once, and stop after completion or reassignment",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-notify-"));
  const file=join(dir,"history.sqlite");
  let server;
  try {
    server=await start(file);
    const read=async cookie=>await (await fetch(server.base+"/api/cycle",{headers:{Cookie:cookie}})).json();
    const state=await read(server.gm);
    const today=state.today;
    const base=state.cases.find(c=>c.id===CASE);

    // اعتماد وتكليف بأربع مهام، مهمة المبيعات مسندة إلى حساب فعلي.
    const changed=await post(server,server.gm,{role:"gm",id:CASE,version:base.version,action:"change",note:"تحضير اختبار الإشعارات"});
    assert.equal(changed.status,200,JSON.stringify(changed.data));
    const approved=await post(server,server.gm,{role:"gm",id:CASE,version:changed.data.cases.find(c=>c.id===CASE).version,action:"approve"});
    assert.equal(approved.status,200,JSON.stringify(approved.data));
    const record=approved.data.cases.find(c=>c.id===CASE);
    const assigned=await post(server,server.gm,{role:"gm",id:CASE,version:record.version,action:"assign",
      tasks:record.tasks.map(task=>({role:task.role,owner:task.role==="sales"?"omar.sales":task.owner,due:today}))});
    assert.equal(assigned.status,200,JSON.stringify(assigned.data));

    // تأخير موعد مهمة المبيعات ثلاث ليالٍ ثم إعادة تشغيل الخادم.
    await server.close();
    const writer=new DatabaseSync(file);
    writer.prepare("UPDATE case_tasks SET due=? WHERE case_id=? AND role='sales'").run(
      new Date(Date.parse(today)-3*86400000).toISOString().slice(0,10),CASE);
    writer.close();
    server=await start(file);

    const sales=await read(server.sales);
    const mine=notices(sales,CASE,"sales");
    assert.equal(mine.length,1,"the assignee receives exactly one notification");
    assert.equal(mine[0].kind,"task-overdue");
    assert.match(mine[0].title,/مهمتك متأخرة/);

    const owner=await read(server.gm);
    const escalated=notices(owner,CASE,"sales");
    assert.equal(escalated.length,1,"the escalation owner receives exactly one notification");
    assert.equal(escalated[0].kind,"task-overdue-escalation");

    // إعادة الفحص (قراءات متتالية ومتوازية) ثم إعادة التشغيل لا تكرار.
    await Promise.all(Array.from({length:6},()=>read(server.gm)));
    await read(server.sales);
    const count=()=>Number(rows(file,
      "SELECT count(*) AS n FROM task_notifications WHERE case_id=? AND task_role='sales'",CASE)[0].n);
    assert.equal(count(),2,"one assignee row and one escalation row, no duplicates");
    await server.close();
    server=await start(file);
    await read(server.gm);await read(server.gm);
    assert.equal(count(),2,"restarting the scanner does not duplicate a stored notification");

    // إعادة الإسناد: إشعار المكلّف السابق يُغلق ويصل الجديدَ إشعار واحد.
    const password="notify.Test.1207";
    const created=await (await fetch(server.base+"/api/access/users",{method:"POST",
      headers:{"Content-Type":"application/json",Cookie:server.admin},
      body:JSON.stringify({action:"create",role:"sales",name:"حساب إعادة الإسناد",username:"audit.sales",password})})).json();
    const account=created.users.find(user=>user.username==="audit.sales");
    assert.ok(account,"the reassignment account exists");
    const renewed=await read(server.gm);
    const current=renewed.cases.find(c=>c.id===CASE);
    const reassigned=await post(server,server.gm,{role:"gm",id:CASE,version:current.version,action:"reassign",
      taskRole:"sales",owner:"audit.sales",due:today});
    assert.equal(reassigned.status,200,JSON.stringify(reassigned.data));
    const auditCookie=await login(server,"audit.sales",password);

    // إعادة الإسناد تضع موعدًا جديدًا؛ تأخّره مجددًا (بانتظار الموعد) يجب أن يصل للمكلّف الجديد.
    await server.close();
    const second=new DatabaseSync(file);
    second.prepare("UPDATE case_tasks SET due=? WHERE case_id=? AND role='sales'").run(
      new Date(Date.parse(today)-3*86400000).toISOString().slice(0,10),CASE);
    second.close();
    server=await start(file);
    const audit=await read(auditCookie);
    assert.equal(notices(audit,CASE,"sales").length,1,"the new assignee is notified");
    assert.equal(notices(await read(server.sales),CASE,"sales").length,0,"the previous assignee's notice is closed");

    // إكمال المهمة: الإشعار يُغلق ولا يُعاد إنشاؤه.
    const evidence={caseId:CASE,kind:"proof",role:"sales",reference:"NOTIFY-PROOF-1"};
    assert.equal((await fetch(server.base+"/api/observations",{method:"POST",
      headers:{"Content-Type":"application/json",Cookie:server.admin},body:JSON.stringify(evidence)})).status,200);
    const fresh=(await read(server.gm)).cases.find(c=>c.id===CASE);
    const proven=await post(server,auditCookie,{role:"sales",id:CASE,version:fresh.version,
      action:"proof",source:"NOTIFY-PROOF-1"});
    assert.equal(proven.status,200,JSON.stringify(proven.data));
    assert.equal(notices(await read(auditCookie),CASE,"sales").length,0,"completion closes the notification");
    assert.equal(notices(await read(server.gm),CASE,"sales").filter(row=>row.kind==="task-overdue-escalation").length,0,
      "completion closes the escalation");
    await read(server.gm);
    const unique=rows(file,"SELECT count(*) AS total,count(DISTINCT dedupe_key) AS keys FROM task_notifications")[0];
    assert.equal(unique.total,unique.keys,"closed notifications are kept, not duplicated");
  } finally {
    await server?.close();
    await rm(dir,{recursive:true,force:true});
  }
});
