import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { startTestServer, login } from "./account-fixtures.mjs";

test("account changes persist, isolate each identity and restrict active sessions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sezar-accounts-"));
  let server;
  const password = "test-Customer.1207";
  try {
    server = await startTestServer(dir);
    const admin = await login(server, "marwa.admin");
    const originalSales = await login(server, "omar.sales");
    const request = (path, cookie = "", data) => fetch(server.base + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { Cookie: cookie, ...(data ? {"Content-Type":"application/json"} : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
    assert.equal((await request("access/users")).status,401);
    assert.equal((await request("access/users",originalSales)).status,403);
    // The import exercise log is the app manager's screen, on the server too.
    assert.equal((await request("import-runs",originalSales)).status,403);
    assert.equal((await request("import-runs",originalSales,{templateId:"x",fileName:"x",at:"x",rows:0,valid:0,rejected:0,rejectReason:"",checks:[],integrityErrors:[],verdict:"accepted"})).status,403);
    assert.notEqual((await request("import-runs",admin)).status,403);
    assert.equal((await request("cycle",admin)).status,403);
    // سجل تمارين الاستيراد مقصور على مصادر البيانات، ويُرفض قبل الوصول إلى القاعدة.
    assert.equal((await request("import-runs")).status,401);
    assert.equal((await request("import-runs",originalSales)).status,403);
    // This server runs the demo workbook: the log is readable but never written
    // from a run-through, so the request stops at the view-mode gate.
    assert.equal((await request("import-runs",admin,{run:{}})).status,409);
    assert.equal((await request("access/users",admin,{action:"active",id:"U-001",active:false})).status,403);
    assert.equal((await request("access/users",admin,{action:"permission",id:"U-002",key:"users_admin",granted:true})).status,422);
    // The app manager sets permissions and the city scope for every account,
    // the owner's included, but never their own.
    const owner = await login(server, "ceasar");
    assert.equal((await request("access/users",admin,{action:"permission",id:"U-001",key:"group",granted:false})).status,200);
    assert.ok(!(await (await request("access/session",owner)).json()).user.permissions.includes("group"));
    assert.equal((await request("access/users",admin,{action:"permission",id:"U-001",key:"group",granted:true})).status,200);
    assert.ok((await (await request("access/session",owner)).json()).user.permissions.includes("group"));
    // نبض الشركة is the owner's only way into strategy and nobody else can
    // restore it, so it is not revocable even by the app manager.
    assert.equal((await request("access/users",admin,{action:"permission",id:"U-001",key:"pulse",granted:false})).status,422);
    assert.ok((await (await request("access/session",owner)).json()).user.permissions.includes("pulse"));
    // Every other withdrawal stays possible, but the owner restores the role's
    // baseline themselves, and only the owner can.
    assert.equal((await request("access/users",admin,{action:"permission",id:"U-001",key:"rules_admin",granted:false})).status,200);
    assert.ok(!(await (await request("access/session",owner)).json()).user.permissions.includes("rules_admin"));
    assert.equal((await request("access/permissions",admin,{action:"restore"})).status,403);
    assert.equal((await request("access/permissions",originalSales,{action:"restore"})).status,403);
    const restored = await request("access/permissions",owner,{action:"restore"});
    assert.equal(restored.status,200);
    const restoredUser = (await restored.json()).user;
    const baseline = ["core","pulse","approvals","alerts","deviations","pricing","collection","tasks","ask","weekly","reliability","group","rules_admin"].sort();
    assert.deepEqual([...restoredUser.permissions].sort(), baseline);
    assert.deepEqual((await (await request("access/session",owner)).json()).user.permissions.sort(), baseline);
    const legacy = new DatabaseSync(join(dir, "accounts.sqlite"));
    legacy.prepare("INSERT INTO account_cities(account,city) VALUES('U-001','البصرة')").run();
    legacy.close();
    assert.equal((await request("access/permissions",owner,{action:"restore"})).status,200);
    assert.deepEqual((await (await request("access/session",owner)).json()).user.cities,[]);
    // A narrowed scope closes the company-wide strategy to the owner, so the
    // app manager cannot impose one; the owner's recovery clears a leftover.
    assert.equal((await request("access/users",admin,{action:"cities",id:"U-001",cities:["البصرة"]})).status,422);
    assert.deepEqual((await (await request("access/session",owner)).json()).user.cities,[]);
    assert.equal((await request("access/users",admin,{action:"cities",id:"U-001",cities:[]})).status,200);
    const self = (await (await request("access/users",admin)).json()).users.find(user => user.username === "marwa.admin");
    assert.equal((await request("access/users",admin,{action:"permission",id:self.id,key:"reliability",granted:false})).status,403);
    assert.equal((await request("access/users",admin,{action:"cities",id:self.id,cities:["بغداد"]})).status,403);

    const create = {action:"create",role:"commercial",name:"حساب التحقق",username:"audit.sales",password};
    const added = await request("access/users",admin,create);
    assert.equal(added.status,200);
    const payload = await added.json();
    const account = payload.users.find(user => user.username === create.username);
    assert.ok(account.permissions.includes("core"));
    assert.ok(!JSON.stringify(payload).includes(password));
    assert.equal((await request("access/users",admin,create)).status,409);
    const active = await login(server, create.username, password);
    const second = await login(server, create.username, password);

    const set = (key, granted) => request("access/users",admin,{action:"permission",id:account.id,key,granted});
    assert.equal((await set("inventory",false)).status,200);
    assert.equal((await set("core",false)).status,200);
    assert.equal((await set("reps",false)).status,200);
    assert.equal((await set("tasks",false)).status,200);
    const current = await (await request("access/session",active)).json();
    for (const key of ["inventory","core","reps","tasks"]) assert.ok(!current.user.permissions.includes(key));
    assert.ok((await (await request("access/session",originalSales)).json()).user.permissions.includes("core"));
    assert.equal((await request("decision-core",active,{})).status,403);
    assert.equal((await request("cycle",second,{action:"visits-assign",role:"sales",city:"بغداد",request:randomUUID()})).status,403);
    assert.equal((await request("cycle",active,{action:"proof",id:"D-BAS-01",role:"sales",request:randomUUID()})).status,403);
    assert.equal((await request("cycle",active,{action:"approve",id:"D-BAS-01",role:"gm",version:1,request:randomUUID()})).status,403);
    assert.deepEqual((await (await request("cycle",second)).json()).visits,[]);
    assert.equal((await set("core",true)).status,200);
    assert.equal((await request("decision-core",active,{})).status,422);

    await server.close();
    server = await startTestServer(dir);
    assert.ok(!(await (await request("access/session",active)).json()).user.permissions.includes("inventory"));
    assert.equal((await request("access/users",admin,{action:"active",id:account.id,active:false})).status,200);
    assert.equal((await (await request("access/session",active)).json()).user,null);
    assert.equal((await request("cycle",second)).status,401);
    assert.equal((await request("access/login","",{username:create.username,password})).status,401);
    assert.equal((await request("access/users",admin,{action:"active",id:account.id,active:true})).status,200);
    const next = await login(server, create.username, password);
    const reset = await request("access/users",admin,{action:"password",id:account.id,password:password+"-reset"});
    assert.equal(reset.status,200);
    assert.ok((await reset.json()).audit.some(row=>row.action==="إعادة تعيين كلمة المرور"));
    assert.equal((await request("cycle",next)).status,401);
    assert.equal((await request("access/login","",{username:create.username,password})).status,401);
    const ready = await login(server, create.username, password+"-reset");
    assert.equal((await request("access/password",ready,{current:password+"-reset",password:password+"-final"})).status,200);
    const renewed = await login(server, create.username, password+"-final");
    assert.equal((await request("access/users",admin,{action:"remove",id:account.id})).status,200);
    assert.equal((await request("cycle",renewed)).status,401);
  } finally {
    await server?.close();
    await rm(dir,{recursive:true,force:true});
  }
});

test("the first company owner can provision and recover an app manager before licensing any service group",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sezar-company-manager-"));
  const {licenseFixture}=await import("./license-fixture.mjs");
  const license=await licenseFixture(dir,{enable:[]});
  const server=await startTestServer(dir,undefined,false,{
    ...license.env,SEZAR_COMMERCIAL:"1",SEZAR_BOOTSTRAP:"0",SEZAR_BOOTSTRAP_LOCAL_OWNER:"1",SEZAR_HOST:"127.0.0.1",
  });
  try{
    assert.deepEqual(server.seeds.map(x=>x.role),["gm"]);
    const owner=await login(server,"ceasar");
    const send=(cookie,data)=>fetch(server.base+"/api/access/users",{
      method:data?"POST":"GET",headers:{Cookie:cookie,...(data?{"Content-Type":"application/json"}:{})},
      body:data?JSON.stringify(data):undefined,
    });
    assert.equal((await fetch(server.base+"/settings",{headers:{Cookie:owner}})).status,200);
    assert.deepEqual((await (await send(owner)).json()).users,[]);
    const password="Example-test-password";
    const create={action:"create",name:"Test manager",username:"test.manager",role:"admin",password};
    assert.equal((await send(owner,{...create,role:"finance"})).status,403);
    const added=await send(owner,create);
    assert.equal(added.status,200);
    const [admin]=(await added.json()).users;
    assert.equal(admin.role,"admin");
    assert.deepEqual(admin.permissions,["users_admin","accounts_create"]);
    const manager=await login(server,create.username,password);
    assert.equal((await send(manager,{...create,username:"other.manager"})).status,403);
    const employee={...create,role:"finance",username:"test.finance"};
    assert.equal((await send(manager,employee)).status,200);
    const users=(await (await send(manager)).json()).users;
    const target=users.find(x=>x.username===employee.username);
    assert.deepEqual(target.permissions,["dashboard","tasks"]);
    const status={action:"active",id:target.id,active:false};
    const grant=(key,granted)=>send(owner,{action:"permission",id:admin.id,key,granted});
    assert.equal((await send(manager,status)).status,403);
    assert.equal((await grant("accounts_status",true)).status,200);
    assert.equal((await send(manager,status)).status,200);
    assert.equal((await send(manager,{...status,active:true})).status,200);
    assert.equal((await grant("accounts_status",false)).status,200);
    assert.equal((await send(manager,status)).status,403);
    assert.equal((await send(manager,{action:"permission",id:admin.id,key:"accounts_status",granted:true})).status,403);
    assert.equal((await grant("accounts_create",false)).status,200);
    assert.equal((await send(manager,{...employee,username:"blocked.finance"})).status,403);
    assert.equal((await grant("accounts_create",true)).status,200);
    assert.equal((await send(owner,status)).status,403);
    assert.equal((await send(await login(server,employee.username,password))).status,403);
    assert.equal((await send(owner,{action:"active",id:admin.id,active:false})).status,200);
    assert.equal((await send(manager)).status,401);
    assert.equal((await send(owner,{action:"password",id:admin.id,password:password+"-reset"})).status,200);
    assert.equal((await send(owner,{action:"active",id:admin.id,active:true})).status,200);
    const renewed=await login(server,create.username,password+"-reset");
    assert.equal((await send(renewed)).status,200);
    const db=new DatabaseSync(join(dir,"accounts.sqlite"));
    db.prepare("DELETE FROM account_permissions WHERE account=? AND permission='users_admin'").run(admin.id);
    db.close();
    assert.equal((await send(renewed)).status,403);
    assert.equal((await send(owner,{action:"permission",id:admin.id,key:"users_admin",granted:true})).status,200);
    assert.equal((await send(renewed)).status,200);
    assert.equal((await (await send(owner)).json()).users.length,1);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
