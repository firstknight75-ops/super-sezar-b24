#!/usr/bin/env node
// Online backup/restore drill for the acceptance host.
//
//   node scripts/restore-drill.mjs --data /srv/sezar/data --work /tmp/sezar-drill \
//     --credentials /srv/sezar/accept/drill-credentials.json
//
// --data holds accounts.sqlite and decision-cycle.sqlite (or set
// SEZAR_ACCOUNTS_DB / SEZAR_CYCLE_DB). --work must not exist yet. The drill:
//   1. takes a paired online backup with the production script,
//   2. verifies and restores it into --work/restored,
//   3. starts the built server on the restored pair and checks /api/health,
//   4. optionally signs in with --credentials {"username","password"} and reads
//      the case log and the account list,
//   5. compares accounts, active admins, permission grants, city scopes, cases by
//      stage, evidence references, decision actions, approvals, funded shares
//      and overdue notices between the source and the restored pair.
// --credentials is a private file; its values are never printed.
import {spawn, spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync} from "node:fs";
import {mkdir, readFile} from "node:fs/promises";
import {createServer} from "node:net";
import {dirname, isAbsolute, join, resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {DatabaseSync} from "node:sqlite";

const flags={};
const argv=process.argv.slice(2);
for(let index=0;index<argv.length;index++){
  const key=argv[index];
  if(!key.startsWith("--"))throw new Error("Usage: --name value pairs.");
  const value=argv[index+1];
  if(value===undefined||value.startsWith("--"))flags[key.slice(2)]=true;
  else{flags[key.slice(2)]=value;index++;}
}

function fail(message){console.error("FAIL "+message);process.exitCode=1;throw new Error(message);}
function absolute(name,value){
  if(!value||value===true||!isAbsolute(value))fail(`${name} must be an absolute path`);
  return value;
}
const source=absolute("--data",flags.data??dirname(process.env.SEZAR_ACCOUNTS_DB??""));
const work=absolute("--work",flags.work);
const serverScript=flags.server?absolute("--server",flags.server):resolve(".next/standalone/server.js");
const credentialsFile=flags.credentials?absolute("--credentials",flags.credentials):null;

if(existsSync(work))fail(`${work} exists; use a new empty --work directory`);
await mkdir(work,{recursive:true,mode:0o700});
const backupDir=join(work,"backup"),restoredDir=join(work,"restored");
const env={...process.env,SEZAR_ACCOUNTS_DB:join(source,"accounts.sqlite"),
  SEZAR_CYCLE_DB:join(source,"decision-cycle.sqlite")};
const backupArgs=["scripts/commercial-backup.mjs"];

function run(mode,target){
  const result=spawnSync(process.execPath,[...backupArgs,mode,backupDir,...(target?[target]:[])],{env,encoding:"utf8"});
  if(result.status!==0)fail(`${mode} failed: ${(result.stderr||result.stdout).trim()}`);
}

function digest(values){
  return createHash("sha256").update(values.sort().join("\n")).digest("hex");
}
function snapshot(pair){
  const accounts=new DatabaseSync(join(pair,"accounts.sqlite"),{readOnly:true});
  const cycle=new DatabaseSync(join(pair,"decision-cycle.sqlite"),{readOnly:true});
  const has=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  const all=(db,sql)=>has(db,sql.match(/FROM\s+([A-Za-z_]+)/i)[1])?db.prepare(sql).all():[];
  try{
    return {
      accounts:Number(accounts.prepare("SELECT count(*) AS n FROM accounts").get().n),
      activeAdmins:Number(accounts.prepare("SELECT count(*) AS n FROM accounts WHERE active=1 AND role IN ('gm','admin')").get().n),
      permissions:digest(accounts.prepare("SELECT a.username||':'||p.permission AS row FROM accounts a JOIN account_permissions p ON p.account=a.id").all().map(row=>String(row.row))),
      cities:digest(accounts.prepare("SELECT a.username||':'||c.city AS row FROM accounts a JOIN account_cities c ON c.account=a.id").all().map(row=>String(row.row))),
      casesByStage:Object.fromEntries(all(cycle,"SELECT stage,count(*) AS n FROM cases GROUP BY stage").map(row=>[String(row.stage),Number(row.n)])),
      evidence:digest(all(cycle,"SELECT reference||'|'||case_id||'|'||kind||'|'||coalesce(actual,'') AS row FROM source_evidence").map(row=>String(row.row))),
      decisionActions:Object.fromEntries(all(cycle,"SELECT action,count(*) AS n FROM decision_log GROUP BY action").map(row=>[String(row.action),Number(row.n)])),
      approvals:digest(all(cycle,"SELECT case_id||'|'||version AS row FROM approved_choices").map(row=>String(row.row))),
      fundedShares:Number(all(cycle,"SELECT count(*) AS n FROM funded_impact_share")[0]?.n??0),
      notices:Number(all(cycle,"SELECT count(*) AS n FROM task_notifications")[0]?.n??0),
      // The import exercise log lives in the decision pair; a restored pair must
      // carry the same rows, ids and timestamps.
      importRuns:Number(all(cycle,"SELECT count(*) AS n FROM import_runs")[0]?.n??0),
      importRunDigest:digest(all(cycle,"SELECT id||'|'||created_at||'|'||verdict||'|'||actor AS row FROM import_runs").map(row=>String(row.row))),
    };
  }finally{accounts.close();cycle.close();}
}

function freePort(){
  return new Promise((done,reject)=>{
    const socket=createServer();
    socket.on("error",reject);
    socket.listen(0,"127.0.0.1",()=>{const {port}=socket.address();socket.close(()=>done(port));});
  });
}

async function waitFor(base,child){
  for(let attempt=0;attempt<80;attempt++){
    if(child.exitCode!==null)throw new Error("the restored server exited");
    try{const response=await fetch(base+"/api/health");if(response.ok)return await response.json();}catch{}
    await delay(250);
  }
  throw new Error("the restored server did not become ready");
}

run("backup");
run("verify");
run("restore",restoredDir);

// Compare the captured pair with the restored pair: the source may keep
// serving writes during the drill, while the backup is the exact record the
// restoration is required to reproduce.
const before=snapshot(backupDir),after=snapshot(restoredDir);
const differences=Object.keys(before).filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key]))
  .map(key=>`${key}: source ${JSON.stringify(before[key])} restored ${JSON.stringify(after[key])}`);
if(differences.length)fail("the restored pair differs\n"+differences.join("\n"));

let login="not-run-no-server",health=null,readCaseCount=null,readAccountCount="not-requested";
let child=null;
if(existsSync(serverScript)){
  const port=await freePort(),base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,[serverScript],{env:{...process.env,PORT:String(port),HOSTNAME:"127.0.0.1",
    SEZAR_ACCOUNTS_DB:join(restoredDir,"accounts.sqlite"),SEZAR_CYCLE_DB:join(restoredDir,"decision-cycle.sqlite"),
    SEZAR_SECURE_COOKIES:"0",SEZAR_COMMERCIAL:"1",SEZAR_DEMO:"0"},stdio:["ignore","pipe","pipe"]});
  let logs="";for(const stream of [child.stdout,child.stderr])stream.on("data",chunk=>{logs+=chunk;});
  try{
    health=await waitFor(base,child);
    if(credentialsFile){
      const credentials=JSON.parse(await readFile(credentialsFile,"utf8"));
      const response=await fetch(base+"/api/access/login",{method:"POST",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(credentials)});
      if(response.status===202)fail("Use a scoped drill account or provide a current TOTP / one recovery code in the protected credentials file as the code field.");
      if(response.status!==200)fail(`login on the restored pair failed (${response.status})`);
      const cookie=response.headers.get("set-cookie")?.split(";")[0];
      const cycle=await fetch(base+"/api/cycle",{headers:{Cookie:cookie}});
      if(cycle.status!==200)fail(`the restored case log did not answer (${cycle.status})`);
      readCaseCount=(await cycle.json()).cases.length;
      const users=await fetch(base+"/api/access/users",{headers:{Cookie:cookie}});
      // Account-administration access depends on the drill user's grants; the
      // permission matrix itself is compared from both databases above. The
      // status is recorded, not treated as a restore failure.
      readAccountCount=users.status;
      login="verified";
    }else login="skipped-no-credentials";
  }catch(error){fail(error.message+(logs?": "+logs.slice(-500):""));}
  finally{if(child&&child.exitCode===null)child.kill();}
}else login="skipped-no-built-server";

console.log(JSON.stringify({pass:true,source,work,restored:restoredDir,health,login,
  readCaseCount,readAccountCount,compared:before},null,2));
console.log("PASS restored pair matches the source record; inspect "+restoredDir);
