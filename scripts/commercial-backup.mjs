import { backup, DatabaseSync } from "node:sqlite";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";

const files=["accounts.sqlite","decision-cycle.sqlite"];

async function digest(path){
  const hash=createHash("sha256");
  for await(const chunk of createReadStream(path))hash.update(chunk);
  return hash.digest("hex");
}
function check(path,file){
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    db.exec("PRAGMA busy_timeout=5000");
    if(db.prepare("PRAGMA quick_check").get()?.quick_check!=="ok"||
      db.prepare("PRAGMA foreign_key_check").all().length)throw new Error("Invalid database: "+file);
    const table=file===files[0]?"accounts":"metadata";
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))
      throw new Error("Unexpected database schema: "+file);
    if(table==="metadata"&&db.prepare("SELECT value FROM metadata WHERE key='mode'").get()?.value!=="live")
      throw new Error("The decision database must be live.");
  }finally{db.close();}
}
async function clone(source,target,file){
  const db=new DatabaseSync(source,{readOnly:true});
  try{db.exec("PRAGMA busy_timeout=5000");await backup(db,target);}finally{db.close();}
  await chmod(target,0o600);
  check(target,file);
}
async function verify(folder){
  const manifest=JSON.parse(await readFile(join(folder,"manifest.json"),"utf8"));
  if(manifest.version!==1)throw new Error("Unsupported backup manifest.");
  for(const file of files){
    const path=join(folder,file);
    if(await digest(path)!==manifest.sha256?.[file])throw new Error("Checksum mismatch: "+file);
    check(path,file);
  }
}

process.umask(0o077);
const [mode,folder,target]=process.argv.slice(2);
if(!folder||!isAbsolute(folder)||!["backup","verify","restore"].includes(mode))
  throw new Error("Usage: node scripts/commercial-backup.mjs backup|verify|restore /absolute/backup-directory [/absolute/new-restore-directory]");
if(mode==="backup"){
  const inputs=[process.env.SEZAR_ACCOUNTS_DB,process.env.SEZAR_CYCLE_DB];
  if(inputs.some(path=>!path||!isAbsolute(path))||inputs[0]===inputs[1])
    throw new Error("Specify distinct absolute paths to the two live databases.");
  // node:sqlite backup() takes a consistent snapshot of each live WAL database,
  // so the scheduled copy runs while the application is serving. The two files
  // are separate databases and therefore may reflect moments a few milliseconds
  // apart; the manifest and quick_check prove each snapshot is complete.
  inputs.forEach((source,index)=>check(source,files[index]));
  await mkdir(folder,{mode:0o700});
  const sha256={};
  for(const [index,file] of files.entries()){
    const path=join(folder,file);
    await clone(inputs[index],path,file);
    sha256[file]=await digest(path);
  }
  await writeFile(join(folder,"manifest.json"),JSON.stringify({version:1,at:new Date().toISOString(),sha256},null,2),{flag:"wx",mode:0o600});
}
await verify(folder);
if(mode==="restore"){
  if(!target||!isAbsolute(target))throw new Error("A new absolute restore directory is required.");
  await mkdir(target,{mode:0o700});
  for(const file of files)await clone(join(folder,file),join(target,file),file);
  const accounts=new DatabaseSync(join(target,files[0]));
  try{accounts.exec("DELETE FROM sessions; DELETE FROM login_attempts;");}finally{accounts.close();}
}
console.log(mode+" verified");
