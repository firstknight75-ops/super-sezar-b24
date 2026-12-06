import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("an overdue task stores one notification and logs each escalation exactly once",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"overdue-notice-"));
  const cycle=join(folder,"cycle.sqlite");
  let server=await startTestServer(folder,cycle,true);
  try{
    let cookie=await login(server,"ceasar");
    const call=async(path,input,status=200)=>{
      const response=await fetch(server.base+"/api/"+path,{method:input?"POST":"GET",
        headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(input)});
      const data=await response.json();
      assert.equal(response.status,status,JSON.stringify(data));
      return data;
    };
    const read=()=>call("cycle");
    const sqlite=fn=>{const c=new DatabaseSync(cycle);try{c.exec("PRAGMA busy_timeout=5000");return fn(c);}finally{c.close();}};

    let state=await read();
    const today=state.today;
    const day=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const target=state.cases.find(record=>record.stage==="proposed"&&record.tasks.length>=4);
    assert.ok(target,"a seeded case can be approved and assigned");

    let next=await call("cycle",{action:"approve",id:target.id,version:target.version,request:randomUUID()});
    const approved=next.cases.find(record=>record.id===target.id);
    next=await call("cycle",{action:"assign",id:target.id,version:approved.version,request:randomUUID(),
      tasks:approved.tasks.map(task=>({role:task.role,owner:task.owner,due:today}))});
    const assigned=next.cases.find(record=>record.id===target.id);
    assert.equal(assigned.stage,"assigned");
    assert.equal(next.notifications.length,0,"nothing is notified before the due date passes");

    const seq=sqlite(c=>Number(c.prepare("SELECT seq FROM case_tasks WHERE case_id=? AND role=?").get(target.id,"gm").seq));
    const setDue=offset=>sqlite(c=>c.prepare("UPDATE case_tasks SET due=? WHERE case_id=? AND seq=?").run(day(offset),target.id,seq));
    const counts=()=>sqlite(c=>({
      notices:Number(c.prepare("SELECT count(*) AS n FROM task_notifications WHERE case_id=?").get(target.id).n),
      escalations:Number(c.prepare("SELECT count(*) AS n FROM decision_log WHERE case_id=? AND action=?").get(target.id,"تصعيد مهمة متأخرة").n),
    }));
    const notice=()=>state.notifications.find(item=>item.caseId===target.id&&item.taskSeq===seq);

    // The due date passes once: one stored notification, no escalation yet.
    setDue(-1);
    state=await read();
    assert.equal(state.notifications.filter(item=>item.caseId===target.id).length,1);
    assert.equal(notice().level,1);
    assert.equal(notice().daysLate,1);
    assert.deepEqual(counts(),{notices:1,escalations:0});

    // Re-reading the same state must not duplicate the notification.
    state=await read();
    state=await read();
    assert.equal(state.notifications.filter(item=>item.caseId===target.id).length,1);
    assert.deepEqual(counts(),{notices:1,escalations:0});

    // Three days late crosses the first escalation threshold; it is logged once.
    setDue(-4);
    state=await read();
    assert.equal(notice().level,2);
    assert.equal(notice().daysLate,4);
    assert.ok(notice().escalatedAt);
    assert.deepEqual(counts(),{notices:1,escalations:1});
    state=await read();
    assert.deepEqual(counts(),{notices:1,escalations:1});

    // Seven days late crosses the final escalation threshold, again once.
    setDue(-9);
    state=await read();
    assert.equal(notice().level,3);
    assert.deepEqual(counts(),{notices:1,escalations:2});
    await read();
    assert.deepEqual(counts(),{notices:1,escalations:2});

    // A retried server (fresh process, same database) keeps the same rows.
    await server.close();
    server=await startTestServer(folder,cycle,true);
    cookie=await login(server,"ceasar");
    state=await read();
    const saved=state.notifications.filter(item=>item.caseId===target.id);
    assert.equal(saved.length,1);
    assert.equal(saved[0].level,3);
    assert.deepEqual(counts(),{notices:1,escalations:2});
  }finally{await server.close();await rm(folder,{recursive:true,force:true});}
});
