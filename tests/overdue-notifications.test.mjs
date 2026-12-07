import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("overdue notices reach the assignee, move on reassignment, escalate once and resolve on proof",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"overdue-notice-"));
  const cycle=join(folder,"cycle.sqlite");
  const password="test-Overdue.1207";
  let server=await startTestServer(folder,cycle,true);
  try{
    let gm=await login(server,"ceasar");
    const admin=await login(server,"marwa.admin");
    const sales=await login(server,"sales.lead");
    const call=async(path,cookie,input,status=200)=>{
      const response=await fetch(server.base+"/api/"+path,{method:input?"POST":"GET",
        headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(input)});
      const data=await response.json();
      assert.equal(response.status,status,JSON.stringify(data));
      return data;
    };
    const read=cookie=>call("cycle",cookie);
    const sqlite=fn=>{const c=new DatabaseSync(cycle);try{c.exec("PRAGMA busy_timeout=5000");return fn(c);}finally{c.close();}};

    let state=await read(gm);
    const today=state.today;
    const day=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const target=state.cases.find(record=>record.id==="D-BAS-01");
    assert.ok(target,"the seeded Basra case is available");

    // A second sales account receives the task after reassignment.
    const created=await call("access/users",admin,{action:"create",role:"sales",name:"مبيعات المتأخرات",username:"audit.sales",password});
    assert.ok(created.users.some(user=>user.username==="audit.sales"));
    let reassigned=await login(server,"audit.sales",password);

    await call("cycle",gm,{action:"approve",id:target.id,version:target.version,request:randomUUID()});
    state=await read(gm);
    let record=state.cases.find(item=>item.id===target.id);
    const owners={gm:"ceasar",sales:"sales.lead",operations:"omar.sales",marketing:"omar.sales"};
    const assign=(cookie,version,who)=>call("cycle",cookie,{action:"assign",id:target.id,version,request:randomUUID(),
      tasks:record.tasks.map(task=>({role:task.role,owner:who[task.role],due:today}))});
    state=await assign(gm,record.version,owners);
    record=state.cases.find(item=>item.id===target.id);
    assert.equal(record.stage,"assigned");
    assert.equal(state.notifications.length,0,"nothing is notified before the due date passes");

    const seq=sqlite(c=>Number(c.prepare("SELECT seq FROM case_tasks WHERE case_id=? AND role=?").get(target.id,"sales").seq));
    const setDue=offset=>sqlite(c=>c.prepare("UPDATE case_tasks SET due=? WHERE case_id=? AND seq=?").run(day(offset),target.id,seq));
    const counts=()=>sqlite(c=>({
      notices:Number(c.prepare("SELECT count(*) AS n FROM task_notifications WHERE case_id=?").get(target.id).n),
      escalations:Number(c.prepare("SELECT count(*) AS n FROM decision_log WHERE case_id=? AND action=?").get(target.id,"تصعيد مهمة متأخرة").n),
    }));
    const notice=(cookie)=>read(cookie).then(data=>data.notifications.find(item=>item.caseId===target.id));

    // The due date passes once: only the assignee is addressed, and a burst of
    // concurrent reads still stores exactly one notice.
    setDue(-1);
    await Promise.all(Array.from({length:8},()=>read(gm)));
    assert.deepEqual(counts(),{notices:1,escalations:0});
    assert.equal((await notice(sales))?.level,1);
    assert.equal((await notice(sales))?.daysLate,1);
    assert.equal(await notice(gm),undefined,"the escalation owner is not addressed on the first notice");

    // Reassignment moves the same stored notice to the new account.
    state=await read(gm);
    record=state.cases.find(item=>item.id===target.id);
    state=await assign(gm,record.version,{...owners,sales:"audit.sales"});
    record=state.cases.find(item=>item.id===target.id);
    assert.ok(record.tasks.find(task=>task.role==="sales").ownerId,"the reassigned task points at the new account");
    setDue(-1);
    assert.equal((await notice(reassigned))?.level,1);
    assert.equal(await notice(sales),undefined,"the previous assignee no longer receives the notice");
    assert.deepEqual(counts(),{notices:1,escalations:0});

    // Three days late escalates once, addressed to the escalation owner too;
    // concurrent sweeps cannot duplicate the audit entry.
    setDue(-4);
    await Promise.all(Array.from({length:8},()=>read(gm)));
    assert.equal((await notice(reassigned))?.level,2);
    assert.equal((await notice(reassigned))?.daysLate,4);
    assert.ok((await notice(reassigned))?.escalatedAt);
    assert.equal((await notice(gm))?.level,2,"the escalation owner is addressed after escalation");
    assert.equal(await notice(sales),undefined);
    assert.deepEqual(counts(),{notices:1,escalations:1});

    // Proving the task resolves the notice.
    const reference=randomUUID();
    await call("observations",admin,{caseId:target.id,kind:"proof",role:"sales",reference});
    state=await read(reassigned);
    record=state.cases.find(item=>item.id===target.id);
    await call("cycle",reassigned,{action:"proof",id:target.id,version:record.version,role:"sales",source:reference,request:randomUUID()});
    assert.equal(await notice(reassigned),undefined,"a completed task drops out of the open notices");
    assert.equal((await notice(gm)),undefined);
    assert.deepEqual(counts(),{notices:1,escalations:1});

    // A restarted process keeps the same rows and routing.
    await server.close();
    server=await startTestServer(folder,cycle,true);
    gm=await login(server,"ceasar");
    reassigned=await login(server,"audit.sales",password);
    assert.equal(await notice(reassigned),undefined);
    assert.equal(await notice(sales),undefined);
    assert.deepEqual(counts(),{notices:1,escalations:1});
  }finally{await server.close();await rm(folder,{recursive:true,force:true});}
});
