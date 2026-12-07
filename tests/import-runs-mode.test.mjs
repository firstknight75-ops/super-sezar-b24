import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

// The contract is the same in both modes: sources_admin may read the log, only
// live may append to it. A valid run is written to the live SQLite pair and is
// visible on the next read; demo refuses the write before it touches a row.
const validRun={
  templateId:"invoices",fileName:"invoices-2026-11.csv",at:"2026-11-30T12:00:00.000Z",
  rows:3,valid:3,rejected:0,rejectReason:"",
  checks:[{label:"lines",fileValue:"3",systemValue:"3",status:"ok",diffPct:0}],
  integrityErrors:[],verdict:"accepted",
};

test("the import exercise log reads in both modes and writes a valid run only in live",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"import-runs-mode-"));
  let demo,live;
  const request=async(server,cookie,body)=>{
    const response=await fetch(server.base+"/api/import-runs",{
      method:body?"POST":"GET",
      headers:{...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},
      body:body?JSON.stringify(body):undefined,
    });
    return {status:response.status,body:await response.json()};
  };
  try{
    demo=await startTestServer(folder,join(folder,"demo.sqlite"),true);
    const demoAdmin=await login(demo,"marwa.admin");
    const demoSales=await login(demo,"sales.lead");
    assert.equal((await request(demo,null)).status,401,"the log requires a session");
    assert.equal((await request(demo,demoSales)).status,403,"a commercial account cannot read the log");
    assert.equal((await request(demo,demoSales,validRun)).status,403);
    const demoRead=await request(demo,demoAdmin);
    assert.equal(demoRead.status,200);
    assert.deepEqual(demoRead.body.runs,[],"a fresh demo workbook has no company history");
    const demoWrite=await request(demo,demoAdmin,validRun);
    assert.equal(demoWrite.status,409,"demo keeps the log read-only even for a valid run");
    assert.deepEqual((await request(demo,demoAdmin)).body.runs,[]);

    live=await startTestServer(folder,join(folder,"live.sqlite"),false);
    const liveAdmin=await login(live,"marwa.admin");
    const liveSales=await login(live,"sales.lead");
    assert.equal((await request(live,null)).status,401);
    assert.equal((await request(live,liveSales)).status,403);
    assert.equal((await request(live,liveSales,validRun)).status,403);
    const liveRead=await request(live,liveAdmin);
    assert.equal(liveRead.status,200);
    assert.deepEqual(liveRead.body.runs,[]);
    assert.equal((await request(live,liveAdmin,{run:{}})).status,422,"an invalid run is rejected");
    const written=await request(live,liveAdmin,validRun);
    assert.equal(written.status,200,JSON.stringify(written.body));
    assert.equal(written.body.run.templateId,validRun.templateId);
    assert.equal(written.body.run.verdict,validRun.verdict);
    assert.equal(written.body.run.actor.length>0,true);
    const readBack=await request(live,liveAdmin);
    assert.equal(readBack.status,200);
    assert.equal(readBack.body.runs.length,1);
    assert.equal(readBack.body.runs[0].id,written.body.run.id);
    assert.deepEqual(readBack.body.runs[0].checks,validRun.checks);
  }finally{
    if(demo)await demo.close();
    if(live)await live.close();
    await rm(folder,{recursive:true,force:true});
  }
});
