import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {licenseFixture} from "./license-fixture.mjs";
import {login,startTestServer} from "./account-fixtures.mjs";
import {applyActivation,licenseStatus} from "../src/lib/licensing/server.mjs";

test("licenses verify issuance, installation, independent expiry and monotonic updates",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-licensing-"));
  try{
    const a=await licenseFixture(dir,{enable:["strategy"]});
    const b=await licenseFixture(dir,{enable:[]});
    const env={...a.env,SEZAR_COMMERCIAL:"1"};
    assert.deepEqual(licenseStatus(env).features,["strategy"]);
    assert.throws(()=>applyActivation(a.code("strategy"),env),/newer/);
    assert.throws(()=>applyActivation(a.code("strategy",{revision:2,installation:b.identity.installation}),env),/another installation/);
    const valid=a.code("strategy",{revision:2});
    const [header,body,signature]=valid.split(".");
    assert.throws(()=>applyActivation([header,body,(signature[0]==="A"?"B":"A")+signature.slice(1)].join("."),env),/signature/);
    assert.throws(()=>applyActivation(a.code("geography",{from:1,until:2}),env),/expired/);
    const expires=Date.now()+10000;
    applyActivation(a.code("strategy",{revision:2,until:expires}),env);
    assert.deepEqual(licenseStatus(env,expires).features,[]);
    assert.equal(licenseStatus(env,expires).active,true);
    applyActivation(a.code("app",{revision:2,enabled:false}),env);
    assert.equal(licenseStatus(env).active,false);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("production checks the app and feature license on pages and APIs even with a valid session",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-licensed-http-"));
  const fixture=await licenseFixture(dir,{enable:[]});
  const server=await startTestServer(dir,undefined,false,{...fixture.env,SEZAR_COMMERCIAL:"1"});
  try{
    const cookie=await login(server,"ceasar");
    const read=path=>fetch(server.base+path,{headers:{Cookie:cookie}});
    assert.equal((await read("/me")).status,200);
    assert.equal((await read("/mind-lab")).status,403);
    assert.equal((await read("/api/decision-core")).status,403);
    assert.equal((await read("/api/cases/example/scenario")).status,403);
    assert.equal((await read("/api/strategy")).status,403);
    applyActivation(fixture.code("strategy"),fixture.env);
    assert.equal((await read("/strategy")).status,200);
    assert.equal((await read("/api/strategy")).status,200);
    const {user}=await (await read("/api/access/session")).json();
    assert.deepEqual(user.licenseFeatures,["strategy"]);
    applyActivation(fixture.code("strategy",{revision:2,enabled:false}),fixture.env);
    assert.equal((await read("/api/strategy")).status,403);
    await writeFile(join(fixture.env.SEZAR_LICENSE_DIR,"app.license"),fixture.code("app",{from:1,until:2}));
    assert.equal((await read("/me")).status,402);
    assert.equal((await read("/api/access/session")).status,200);
    assert.equal((await read("/activation")).status,200);
    assert.equal((await read("/api/strategy")).status,402);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});

test("profile is self-service and page visibility respects the account permissions",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-profile-http-"));
  const server=await startTestServer(dir);
  try{
    const admin=await login(server,"marwa.admin");
    const owner=await login(server,"ceasar");
    const post=(resource,cookie,data)=>fetch(server.base+"/api/access/"+resource,
      {method:"POST",headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(data)});
    const get=(resource,cookie)=>fetch(server.base+"/api/access/"+resource,{headers:{Cookie:cookie}});
    const me=(await (await get("session",owner)).json()).user;
    const account=(await (await get("session",admin)).json()).user;
    assert.equal((await get("page-visibility",admin)).status,200);
    assert.equal((await post("page-visibility",admin,{id:me.id,page:"weekly-report",visible:false})).status,200);
    assert.equal((await post("page-visibility",admin,{id:account.id,page:"weekly-report",visible:true})).status,403);
    assert.equal((await post("page-visibility",admin,{id:me.id,page:"company-map",section:"map-risks",visible:false})).status,200);
    const edited=await post("profile",admin,{id:me.id,name:"Updated admin",language:"ckb",reduceMotion:true});
    assert.equal(edited.status,200);
    assert.equal((await edited.json()).user.id,account.id);
    assert.equal((await (await get("session",owner)).json()).user.name,me.name);
    assert.deepEqual((await (await get("session",admin)).json()).user.preferences,{language:"ckb",reduceMotion:true});
    assert.equal((await post("page-visibility",owner,{id:me.id,page:"account-settings",visible:false})).status,422);
    assert.equal((await post("page-visibility",owner,{id:me.id,page:"weekly-report",visible:false})).status,200);
    assert.ok((await (await get("session",owner)).json()).user.hiddenPages.includes("weekly-report"));
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});


test("company owner copies a registration code and applies one signed plan in activation mode",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-register-"));
  const fixture=await licenseFixture(dir,{enable:[]});
  const server=await startTestServer(dir,undefined,false,{...fixture.env,SEZAR_COMMERCIAL:"1"});
  try{
    const owner=await login(server,"ceasar"),admin=await login(server,"marwa.admin");
    await rm(join(fixture.env.SEZAR_LICENSE_DIR,"app.license"));
    const endpoint=server.base+"/api/access/activation";
    const post=(cookie,body)=>fetch(endpoint,{method:"POST",headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal((await fetch(server.base+"/me")).status,402);
    assert.equal((await post(admin,{action:"register",company:"test-company",name:"Test Co"})).status,403);
    const registered=await post(owner,{action:"register",company:"test-company",name:"Test Co"});
    assert.equal(registered.status,200);
    const {registration}=await registered.json();
    assert.match(registration.registrationCode,/^SEZAR-REG1\./);
    const request=JSON.parse(Buffer.from(registration.registrationCode.split(".")[1],"base64url"));
    assert.equal(request.installation,fixture.identity.installation);
    const strategyExpiry=Date.now()+120000;
    const code=fixture.code("app",{revision:2,plan:[{scope:"strategy",until:strategyExpiry}]});
    const key=fixture.env.SEZAR_LICENSE_PUBLIC_KEY;
    const pem=await readFile(key);
    await rm(key);
    const missing=await post(owner,{action:"activate",code});
    assert.equal(missing.status,422);
    assert.match((await missing.json()).error,/ملف المفتاح العام غير موجود/);
    await writeFile(key,"not a key");
    const invalidKey=await post(owner,{action:"activate",code});
    assert.equal(invalidKey.status,422);
    assert.match((await invalidKey.json()).error,/ملف المفتاح العام غير صالح/);
    const other=await licenseFixture(dir,{enable:[]});
    await writeFile(key,await readFile(other.env.SEZAR_LICENSE_PUBLIC_KEY));
    const mismatch=await post(owner,{action:"activate",code});
    assert.equal(mismatch.status,422);
    assert.match((await mismatch.json()).error,/توقيع الكود لا يطابق/);
    await writeFile(key,pem);
    const registrationInsteadOfActivation=await post(owner,{action:"activate",code:registration.registrationCode});
    assert.equal(registrationInsteadOfActivation.status,422);
    assert.match((await registrationInsteadOfActivation.json()).error,/sezar1/);
    const activated=await post(owner,{action:"activate",code});
    assert.equal(activated.status,200);
    assert.deepEqual((await activated.json()).license.features,["strategy"]);
    assert.deepEqual(licenseStatus({...fixture.env,SEZAR_COMMERCIAL:"1"},strategyExpiry).features,[]);
    assert.equal((await fetch(server.base+"/me")).status,200);
    assert.equal((await fetch(server.base+"/mind-lab")).status,403);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});


test("each group has a separate signed scope and expiry, under an active application license",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-group-license-"));
  try{
    const fixture=await licenseFixture(dir,{enable:[]});
    const env={...fixture.env,SEZAR_COMMERCIAL:"1"};
    await rm(join(env.SEZAR_LICENSE_DIR,"app.license"));
    const expiry=Date.now()+60000;
    const management=fixture.code("management",{until:expiry});
    assert.throws(()=>applyActivation(management,env,"commercial"),/another section/);
    applyActivation(management,env,"management");
    assert.equal(licenseStatus(env).groups.management.enabled,true);
    assert.deepEqual(licenseStatus(env).features,[]);
    applyActivation(fixture.code("app"),env,"app");
    assert.deepEqual(licenseStatus(env).features,["strategy","governance","reporting"]);
    applyActivation(fixture.code("data"),env,"data");
    applyActivation(fixture.code("app",{revision:2}),env,"app");
    assert.deepEqual(licenseStatus(env,expiry).features,["ingestion"]);
    assert.throws(()=>applyActivation(management,env,"management"),/newer/);
    applyActivation(fixture.code("data",{enabled:false,revision:2}),env,"data");
    assert.deepEqual(licenseStatus(env,expiry).features,[]);
  }finally{await rm(dir,{recursive:true,force:true});}
});
