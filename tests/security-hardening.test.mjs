import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";
import {codeFor,login,startTestServer} from "./account-fixtures.mjs";

test("privileged commercial login enforces enrollment, replay protection and one-use recovery",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-mfa-"));
  const server=await startTestServer(dir,undefined,false,{SEZAR_COMMERCIAL:"1",SEZAR_TRUST_CADDY:"1",testProxy:true});
  const proxy={"x-forwarded-proto":"https","x-sezar-client-ip":"192.0.2.41"};
  const seed=server.seeds.find(user=>user.role==="gm");
  const credentials={username:seed.username,password:seed.password};
  const post=(body,headers=proxy)=>fetch(server.base+"/api/access/login",{method:"POST",
    headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body)});
  try{
    assert.equal((await post(credentials,{})).status,426);
    const publicHealth=await fetch(server.base+"/api/health",{headers:proxy});
    assert.deepEqual(await publicHealth.json(),{ok:true});
    const challenge=await post(credentials);
    assert.equal(challenge.status,202);
    assert.equal(challenge.headers.has("set-cookie"),false);
    const {mfa,secret,challenge:token}=await challenge.json();
    assert.equal(mfa,"enroll");
    assert.match(secret,/^[A-Z2-7]{32}$/);
    const unauthenticated=await fetch(server.base+"/api/access/users",{headers:proxy});
    assert.equal(unauthenticated.status,401);
    const code=codeFor(secret);
    const completion=await post({...credentials,challenge:token,code});
    assert.equal(completion.status,200);
    const {recoveryCodes}=await completion.json();
    assert.equal(recoveryCodes.length,10);
    assert.match(completion.headers.get("set-cookie"),/; Secure/);
    const setup=JSON.parse(await readFile(join(dir,"accounts.sqlite.initial-logins.json"),"utf8"));
    assert(!setup.some(entry=>entry.username===seed.username));
    const db=new DatabaseSync(join(dir,"accounts.sqlite"));
    try{
      assert(!JSON.stringify(db.prepare("SELECT * FROM account_mfa").all()).includes(secret));
      assert(!JSON.stringify(db.prepare("SELECT * FROM mfa_recovery").all()).includes(recoveryCodes[0]));
      db.exec("UPDATE sessions SET mfa=0");
    }finally{db.close();}
    const cookie=completion.headers.get("set-cookie").split(";")[0];
    assert.equal((await (await fetch(server.base+"/api/access/session",{headers:{...proxy,Cookie:cookie}})).json()).user,null);
    const pending=await post(credentials);
    assert.equal(pending.status,202);
    assert.deepEqual(await pending.json(),{mfa:"verify"});
    assert.equal((await post({...credentials,code})).status,401);
    assert.equal((await post({...credentials,code:recoveryCodes[0]})).status,200);
    assert.equal((await post({...credentials,code:recoveryCodes[0]})).status,401);

    const invalid={...credentials,password:"intentionally-incorrect"};
    const unknown={...invalid,username:"absent.company"};
    const denied=await post(invalid),missing=await post(unknown);
    assert.equal(denied.status,401);
    assert.equal(missing.status,401);
    assert.deepEqual(await denied.json(),await missing.json());
    for(let i=0;i<7;i++)await post(unknown);
    const throttled=await post(unknown);
    assert.equal(throttled.status,429);
    assert(throttled.headers.has("retry-after"));
    const other=await post(unknown,{...proxy,"x-sezar-client-ip":"192.0.2.42"});
    assert.equal(other.status,401);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});

test("HTML uses a request-specific nonce and private reads enforce the account scope",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-security-routes-"));
  const server=await startTestServer(dir);
  try{
    const pages=await Promise.all([fetch(server.base),fetch(server.base)]);
    const policies=pages.map(r=>r.headers.get("content-security-policy"));
    assert.notEqual(policies[0],policies[1]);
    for(const [index,response] of pages.entries()){
      const nonce=policies[index].match(/'nonce-([^']+)'/)?.[1];
      assert(nonce);
      assert.equal(response.headers.get("x-powered-by"),null);
      assert.equal(response.headers.get("x-frame-options"),"DENY");
      assert.equal(response.headers.get("x-content-type-options"),"nosniff");
      const html=await response.text();
      assert(html.includes(`nonce="${nonce}"`));
      const inline=[...html.matchAll(/<script\b([^>]*)>/g)].map(match=>match[1]).filter(attrs=>!attrs.includes("src="));
      assert(inline.length>0);
      assert(inline.every(attrs=>attrs.includes(`nonce="${nonce}"`)));
    }
    const get=["","/access/users","/access/activation","/access/page-visibility","/company-map","/cycle",
      "/import-runs","/intake","/overdue","/plan-kpis","/raid","/reliability","/rules","/strategy"];
    const post=["/cases/unknown/scenario","/decision-core","/observations"];
    const api=(suffix,headers={},method="GET")=>fetch(server.base+"/api"+suffix,{
      method,headers:method==="POST"?{...headers,"Content-Type":"application/json"}:headers,
      ...(method==="POST"?{body:"{}"}:{}),
    });
    for(const path of get)assert.equal((await api(path)).status,401,path);
    for(const path of post)assert.equal((await api(path,{},"POST")).status,401,path);
    const sales={Cookie:await login(server,"sales.lead")};
    for(const path of ["/access/users","/access/page-visibility","/import-runs","/intake","/reliability","/rules","/strategy"])
      assert.equal((await api(path,sales)).status,403,path);
    const gm={Cookie:await login(server,"ceasar")};
    const path="/cycle";
    const company=await (await api(path,gm)).json();
    const scoped=await (await api(path,sales)).json();
    assert(scoped.cases.length<company.cases.length);
    assert(scoped.cases.every(item=>item.tasks.some(task=>task.role==="sales"&&task.ownerId==="U-SALES")));
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
