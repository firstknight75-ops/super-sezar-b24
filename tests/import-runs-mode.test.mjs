import {strict as assert} from "node:assert";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

// Two servers: one seeded demo workbook and one live fiscal database. The
// import exercise log is readable in both, but a demo run-through must never
// append to the company's history the finance audit relies on.
test("the import exercise log reads in both modes and writes only in live",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"import-runs-mode-"));
  let demo, live;
  const post=(server,cookie,body)=>fetch(server.base+"/api/import-runs",{method:"POST",
    headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(body)});
  try{
    demo=await startTestServer(folder,join(folder,"demo.sqlite"),true);
    const demoAdmin=await login(demo,"marwa.admin");
    assert.equal((await post(demo,demoAdmin,{run:{}})).status,409,"demo writes stop at the view-mode gate");
    const demoRead=await fetch(demo.base+"/api/import-runs",{headers:{Cookie:demoAdmin}});
    assert.notEqual(demoRead.status,403,"the log stays readable in the demo workbook");

    live=await startTestServer(folder,join(folder,"live.sqlite"),false);
    const liveAdmin=await login(live,"marwa.admin");
    assert.equal((await post(live,liveAdmin,{run:{}})).status,422,"live reaches the input contract");
    const liveRead=await fetch(live.base+"/api/import-runs",{headers:{Cookie:liveAdmin}});
    assert.notEqual(liveRead.status,403);
  }finally{
    if(demo)await demo.close();
    if(live)await live.close();
    await rm(folder,{recursive:true,force:true});
  }
});
