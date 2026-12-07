import {strict as assert} from "node:assert";
import http from "node:http";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {startTestServer,login} from "./account-fixtures.mjs";

// sameOrigin() has to hold in two directions at once:
//   - a browser on another site must never mutate the live record, and
//   - a trusted reverse proxy may rewrite Host to an internal address (the cloud
//     preview tunnel does exactly that), so a request the browser itself reports
//     as same-origin is accepted even when Origin's host differs from Host.
// Sec-Fetch-Site is set by the browser and cannot be forged from a page, and the
// function consults no environment variable, so no preview/tunnel setting can add
// a trusted origin in production. A non-browser client with no fetch metadata is
// allowed by design: the check targets cross-site browser requests, not spoofing.
const validRun={
  templateId:"invoices",fileName:"invoices-2026-11.csv",at:"2026-11-30T12:00:00.000Z",
  rows:1,valid:1,rejected:0,rejectReason:"",
  checks:[{label:"lines",fileValue:"1",systemValue:"1",status:"ok"}],integrityErrors:[],verdict:"accepted",
};

function post(port,headers,body=validRun){
  const payload=JSON.stringify(body);
  return new Promise((resolve,reject)=>{
    const request=http.request({host:"127.0.0.1",port,path:"/api/import-runs",method:"POST",
      headers:{"Content-Type":"application/json","Content-Length":Buffer.byteLength(payload),...headers}},
    response=>{
      let text="";response.on("data",chunk=>{text+=chunk;});
      response.on("end",()=>resolve({status:response.statusCode,body:text}));
    });
    request.on("error",reject);request.write(payload);request.end();
  });
}

test("mutations accept a same-origin browser behind a Host-rewriting proxy and refuse a foreign origin",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"same-origin-"));
  let server;
  try{
    // SEZAR_DEV_ORIGIN is the only origin setting the app reads (next.config.ts,
    // development asset origins). Set to a foreign site here to prove it cannot
    // widen the mutation check in live mode.
    server=await startTestServer(folder,join(folder,"live.sqlite"),false,{SEZAR_DEV_ORIGIN:"https://evil.example"});
    const port=Number(new URL(server.base).port);
    const cookie=await login(server,"marwa.admin");

    const plain=await post(port,{Cookie:cookie});
    assert.equal(plain.status,200,plain.body);

    const crossSite=await post(port,{Cookie:cookie,"Sec-Fetch-Site":"cross-site",Origin:"https://evil.example"});
    assert.equal(crossSite.status,403,"a browser on another site cannot append to the live log");

    const foreignOrigin=await post(port,{Cookie:cookie,Origin:"https://evil.example"});
    assert.equal(foreignOrigin.status,403,"an unmatched Origin is refused when the browser sends no fetch metadata");

    const nullOrigin=await post(port,{Cookie:cookie,Origin:"null"});
    assert.equal(nullOrigin.status,403);

    // The proxy case: the browser says same-origin, Host was rewritten to the
    // internal address, Origin keeps the public host.
    const proxied=await post(port,{Cookie:cookie,Host:"10.0.0.7:3000",Origin:"https://sezar-preview.example",
      "Sec-Fetch-Site":"same-origin"});
    assert.equal(proxied.status,200,proxied.body);

    // same-site is not same-origin: a sibling subdomain does not get the bypass.
    const sibling=await post(port,{Cookie:cookie,Host:"10.0.0.7:3000",Origin:"https://sezar-preview.example",
      "Sec-Fetch-Site":"same-site"});
    assert.equal(sibling.status,403);

    const list=await fetch(server.base+"/api/import-runs",{headers:{Cookie:cookie}});
    const runs=(await list.json()).runs;
    assert.equal(runs.length,2,"only the plain and proxied requests were recorded");
    assert.deepEqual(runs.map(entry=>entry.fileName),[validRun.fileName,validRun.fileName]);
  }finally{
    if(server)await server.close();
    await rm(folder,{recursive:true,force:true});
  }
});
