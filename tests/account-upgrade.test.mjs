import assert from "node:assert/strict";
import {test} from "node:test";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {scryptSync,createHash} from "node:crypto";
import {startTestServer,login} from "./account-fixtures.mjs";
test("B24 account migration retains credential, session and exact grants",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sezar-account-upgrade-"));
 const file=join(dir,"accounts.sqlite"),db=new DatabaseSync(file);
 const password="upgrade-local-fixture",token="b".repeat(64);
 const user={id:"old",username:"old.finance",role:"finance",name:"المالية",permissions:["weekly"],active:true,createdAt:"2025-01-01",lastLogin:"",isCore:false};
 db.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,username TEXT UNIQUE,data TEXT NOT NULL,hash TEXT NOT NULL);CREATE TABLE sessions(token TEXT PRIMARY KEY,account TEXT REFERENCES accounts(id),expiry INTEGER NOT NULL)");
 const salt="a".repeat(32);
 db.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(user.id,user.username,JSON.stringify(user),salt+":"+scryptSync(password,salt,64).toString("hex"));
 db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(createHash("sha256").update(token).digest("hex"),user.id,Date.now()+3600_000);
 db.close();await writeFile(file+".initial-logins.json","[]");
 let server;
 try{
  server=await startTestServer(dir);
  const old=await(await fetch(server.base+"/api/access/session",{headers:{Cookie:"sezar_session="+token}})).json();
  assert.deepEqual(old.user.permissions,["weekly"]);
  await login(server,user.username,password);
  const result=new DatabaseSync(file);try{assert.ok(!result.prepare("PRAGMA table_info(accounts)").all().some(r=>r.name==="data"));}finally{result.close();}
 }finally{await server?.close();await rm(dir,{recursive:true,force:true});}
});
