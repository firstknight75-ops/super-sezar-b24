import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

// The scheduled entry point is what makes a notice arrive when nobody opens a
// screen. Every assertion below reads the databases or the sweep response, and
// no /api/cycle read happens between moving the due date and the sweep.
test("the scheduled sweep raises and escalates overdue notices without a screen read",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"overdue-sweep-"));
  const cycle=join(folder,"cycle.sqlite");
  const token="sweep-Token.1207";
  const server=await startTestServer(folder,cycle,true,{SEZAR_OVERDUE_TOKEN:token});
  try{
    const gm=await login(server,"ceasar");
    const admin=await login(server,"marwa.admin");
    const sales=await login(server,"sales.lead");
    const call=async(path,cookie,input,status=200)=>{
      const response=await fetch(server.base+"/api/"+path,{method:input?"POST":"GET",
        headers:{Cookie:cookie,"Content-Type":"application/json"},body:input?JSON.stringify(input):undefined});
      const data=await response.json();
      assert.equal(response.status,status,JSON.stringify(data));
      return data;
    };
    const sweep=async header=>{
      const response=await fetch(server.base+"/api/overdue",{headers:header?{Authorization:header}:{}});
      return {status:response.status,body:await response.json()};
    };
    const sqlite=fn=>{const c=new DatabaseSync(cycle);try{c.exec("PRAGMA busy_timeout=5000");return fn(c);}finally{c.close();}};

    assert.equal((await sweep()).status,401,"the token is required");
    assert.equal((await sweep("Bearer not-the-token")).status,401);

    let state=await call("cycle",gm);
    const today=state.today;
    const day=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const target=state.cases.find(record=>record.id==="D-BAS-01");
    assert.ok(target,"the seeded Basra case is available");
    await call("cycle",gm,{action:"approve",id:target.id,version:target.version,request:randomUUID()});
    state=await call("cycle",gm);
    let record=state.cases.find(item=>item.id===target.id);
    const owners={gm:"ceasar",sales:"sales.lead",operations:"omar.sales",marketing:"omar.sales"};
    const assign=async(who,due)=>call("cycle",gm,{action:"assign",id:target.id,version:record.version,request:randomUUID(),
      tasks:record.tasks.map(task=>({role:task.role,owner:who[task.role]??owners[task.role],due}))});
    state=await assign(owners,today);
    record=state.cases.find(item=>item.id===target.id);
    assert.equal(record.stage,"assigned");
    const seq=sqlite(c=>Number(c.prepare("SELECT seq FROM case_tasks WHERE case_id=? AND role=?").get(target.id,"sales").seq));
    const setDue=offset=>sqlite(c=>c.prepare("UPDATE case_tasks SET due=? WHERE case_id=? AND seq=?").run(day(offset),target.id,seq));
    const counts=()=>sqlite(c=>({
      notices:Number(c.prepare("SELECT count(*) AS n FROM task_notifications WHERE case_id=?").get(target.id).n),
      open:Number(c.prepare("SELECT count(*) AS n FROM task_notifications WHERE case_id=? AND resolved_at IS NULL").get(target.id).n),
      escalations:Number(c.prepare("SELECT count(*) AS n FROM decision_log WHERE case_id=? AND action=?").get(target.id,"تصعيد مهمة متأخرة").n),
      recipients:Number(c.prepare("SELECT count(*) AS n FROM notification_recipients WHERE notification_id=?").get(`task-overdue:${target.id}:${seq}`).n),
    }));
    const notice=cookie=>call("cycle",cookie).then(data=>data.notifications.find(item=>item.caseId===target.id));

    // The due date passes with no screen opened: the scheduled call alone stores
    // the first notice for the assignee.
    setDue(-1);
    const first=await sweep("Bearer "+token);
    assert.equal(first.status,200);
    assert.equal(first.body.swept,true);
    assert.ok(first.body.created>=1);
    assert.deepEqual(counts(),{notices:1,open:1,escalations:0,recipients:1});

    // Overlapping scheduled runs cannot append a second row.
    await Promise.all(Array.from({length:6},()=>sweep("Bearer "+token)));
    assert.deepEqual(counts(),{notices:1,open:1,escalations:0,recipients:1});

    // Two days late escalates once, again without a screen read, and addresses
    // the approvals owner alongside the assignee.
    setDue(-2);
    const second=await sweep("Bearer "+token);
    assert.ok(second.body.escalated>=1);
    assert.deepEqual(counts(),{notices:1,open:1,escalations:1,recipients:2});
    const level=sqlite(c=>Number(c.prepare("SELECT level FROM task_notifications WHERE case_id=? AND task_seq=?").get(target.id,seq).level));
    assert.equal(level,2,"two days late is the first escalation");
    const repeated=await sweep("Bearer "+token);
    await sweep("Bearer "+token);
    assert.equal(repeated.body.escalated,0,"the same level is never logged twice");
    assert.deepEqual(counts(),{notices:1,open:1,escalations:1,recipients:2});
    assert.equal((await notice(sales))?.level,2);
    assert.equal((await notice(gm))?.level,2,"the escalation owner receives it after escalation");

    // Reassignment with a future due date closes the open notice.
    state=await call("cycle",gm);
    record=state.cases.find(item=>item.id===target.id);
    await assign({...owners,sales:"omar.sales"},day(3));
    await sweep("Bearer "+token);
    assert.equal(counts().open,0);
    assert.equal(await notice(gm),undefined);

    // The new assignee's due date passes two days: the same stored notice is
    // re-opened for them and the escalation owner is addressed again, without a
    // second row or a second audit entry.
    setDue(-3);
    await sweep("Bearer "+token);
    assert.deepEqual(counts(),{notices:1,open:1,escalations:1,recipients:2});
    const omar=await login(server,"omar.sales");
    assert.equal((await notice(omar))?.level,2,"the moved notice follows the new assignee");
    assert.equal((await notice(gm))?.level,2);
    assert.equal(await notice(sales),undefined);

    // Completing the task closes it, and the scheduled run keeps it closed.
    state=await call("cycle",gm);
    record=state.cases.find(item=>item.id===target.id);
    await assign({...owners,sales:"sales.lead"},day(3));
    setDue(-1);
    const reference=randomUUID();
    await call("observations",admin,{caseId:target.id,kind:"proof",role:"sales",reference});
    state=await call("cycle",sales);
    record=state.cases.find(item=>item.id===target.id);
    await call("cycle",sales,{action:"proof",id:target.id,version:record.version,role:"sales",source:reference,request:randomUUID()});
    const closed=await sweep("Bearer "+token);
    assert.equal(closed.status,200);
    assert.equal(counts().open,0,"a completed task stops being an open notice");
    assert.equal((await notice(sales)),undefined);
    assert.equal(await notice(gm),undefined);
  }finally{await server.close();await rm(folder,{recursive:true,force:true});}
});
