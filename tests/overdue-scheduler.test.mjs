import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer} from "./account-fixtures.mjs";

// The timer is only useful if an operator can see the last success and the last
// failure. The runner writes both; --status fails the monitoring check when the
// last run failed or the last success is older than the allowed age.
test("the scheduled runner records success, failure and stale state",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-overdue-scheduler-"));
  const cycle=join(folder,"decision-cycle.sqlite");
  const statusPath=join(folder,"status","overdue-sweep.json");
  const token="scheduler-Token.1207";
  const server=await startTestServer(folder,cycle,false,{SEZAR_OVERDUE_TOKEN:token});
  const run=(env={})=>spawnSync(process.execPath,["scripts/overdue-sweep.mjs"],{
    encoding:"utf8",
    env:{...process.env,SEZAR_OVERDUE_URL:server.base+"/api/overdue",SEZAR_OVERDUE_TOKEN:token,
      SEZAR_OVERDUE_STATUS:statusPath,SEZAR_OVERDUE_MAX_AGE_MINUTES:"45",...env},
  });
  const status=env=>spawnSync(process.execPath,["scripts/overdue-sweep.mjs","--status"],{
    encoding:"utf8",
    env:{...process.env,SEZAR_OVERDUE_STATUS:statusPath,SEZAR_OVERDUE_MAX_AGE_MINUTES:"45",...env},
  });
  const read=async()=>JSON.parse(await readFile(statusPath,"utf8"));
  try{
    const first=run();
    assert.equal(first.status,0,first.stderr||first.stdout);
    let saved=await read();
    assert.equal(saved.ok,true);
    assert.equal(saved.created,0);
    assert.equal(saved.escalated,0);
    assert.equal(saved.consecutiveFailures,0);
    assert.ok(Date.parse(saved.lastSuccessAt)>0);
    assert.equal(saved.runs.length,1);
    const firstSuccess=saved.lastSuccessAt;

    const rejected=run({SEZAR_OVERDUE_TOKEN:"not-the-token"});
    assert.equal(rejected.status,1);
    saved=await read();
    assert.equal(saved.ok,false);
    assert.equal(saved.httpStatus,401);
    assert.equal(saved.consecutiveFailures,1);
    assert.equal(saved.lastSuccessAt,firstSuccess);
    assert.equal(saved.runs.length,2);
    assert.ok(saved.runs[1].error);

    const missing=run({SEZAR_OVERDUE_TOKEN:""});
    assert.equal(missing.status,1);
    saved=await read();
    assert.match(saved.error,/SEZAR_OVERDUE_TOKEN/);
    assert.equal(saved.consecutiveFailures,2);
    assert.equal(saved.lastSuccessAt,firstSuccess);

    const failingRead=status();
    assert.equal(failingRead.status,1,"a failed last run fails monitoring");

    const recovered=run();
    assert.equal(recovered.status,0,recovered.stderr||recovered.stdout);
    saved=await read();
    assert.equal(saved.ok,true);
    assert.equal(saved.consecutiveFailures,0);
    assert.equal(saved.runs.length,4);
    assert.equal(status().status,0,"a fresh success passes monitoring");

    // A missed timer without a new run is stale even when the last run succeeded.
    saved.lastSuccessAt=new Date(Date.now()-60*60000).toISOString();
    await writeFile(statusPath,JSON.stringify(saved));
    const stale=status();
    assert.equal(stale.status,1,"a success older than 45 minutes fails monitoring");
    assert.equal(JSON.parse(stale.stdout).stale,true);
  }finally{
    await server.close();
    await rm(folder,{recursive:true,force:true});
  }
});
