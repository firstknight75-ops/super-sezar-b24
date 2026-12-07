import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {promisify} from "node:util";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

const exec=promisify(execFile);
const script="scripts/commercial-backup.mjs";

test("a paired backup restores an approved case that still opens with its evidence",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-restore-app-"));
  let server;
  try {
    server=await startTestServer(dir);
    const gm=await login(server,"ceasar");
    const read=async()=>await (await fetch(server.base+"/api/cycle",{headers:{Cookie:gm}})).json();
    const initial=await read();
    const base=initial.cases.find(c=>c.id==="D-BAS-01");
    const post=async body=>{
      const response=await fetch(server.base+"/api/cycle",{method:"POST",
        headers:{"Content-Type":"application/json",Cookie:gm},
        body:JSON.stringify({request:crypto.randomUUID(),role:"gm",...body})});
      const data=await response.json();
      assert.equal(response.status,200,JSON.stringify(data));
      return data;
    };
    const changed=await post({id:base.id,version:base.version,action:"change",note:"قضية اعتماد للاستعادة"});
    const approved=await post({id:base.id,version:changed.cases.find(c=>c.id===base.id).version,action:"approve"});
    const record=approved.cases.find(c=>c.id===base.id);
    assert.equal(record.stage,"approved");
    assert.ok(record.approval?.approvedAt,"the approval snapshot is stored");
    assert.ok(record.proofs.length>0,"the approved case keeps its evidence rows");
    await server.close();

    // The commercial backup takes live databases only; the fixture is demo data.
    const cycle=join(dir,"history.sqlite");
    const live=new DatabaseSync(cycle);
    live.prepare("UPDATE metadata SET value='live' WHERE key='mode'").run();
    live.close();

    const snapshot=join(dir,"snapshot"),restored=join(dir,"restored");
    const env={...process.env,SEZAR_ACCOUNTS_DB:join(dir,"accounts.sqlite"),SEZAR_CYCLE_DB:cycle};
    await exec(process.execPath,[script,"backup",snapshot],{env});
    await exec(process.execPath,[script,"restore",snapshot,restored],{env});
    const manifest=JSON.parse(await readFile(join(snapshot,"manifest.json"),"utf8"));
    assert.equal(manifest.consistency,"paired-writer-lock");

    // Restoring keeps the case, but sessions are cleared, so the owner signs in again.
    await copyFile(join(dir,"accounts.sqlite.initial-logins.json"),join(restored,"accounts.sqlite.initial-logins.json"));
    server=await startTestServer(restored,join(restored,"decision-cycle.sqlite"),false);
    const renewed=await login(server,"ceasar");
    const state=await (await fetch(server.base+"/api/cycle",{headers:{Cookie:renewed}})).json();
    const kept=state.cases.find(c=>c.id===base.id);
    assert.equal(kept.stage,"approved");
    assert.equal(kept.approval.approvedAt,record.approval.approvedAt);
    assert.equal(kept.approval.plan,record.approval.plan);
    assert.ok(kept.log.some(entry=>entry.action==="اعتماد الخطة"),"the approval stays in the decision log");
    assert.equal(kept.proofs.length,record.proofs.length);
  } finally {
    await server?.close();
    await rm(dir,{recursive:true,force:true});
  }
});
