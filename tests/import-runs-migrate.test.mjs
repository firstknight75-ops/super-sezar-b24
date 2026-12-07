import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {DatabaseSync} from "node:sqlite";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";

// The import log moved from a Postgres table into the live SQLite decision pair.
// This proves the migration tool: it is re-runnable without duplicating rows,
// refuses to overwrite a row whose content changed, validates against the same
// contract as the API, normalizes Postgres timestamptz text, verifies a run, and
// leaves the log readable after an online backup and restore.
const script="scripts/import-runs-migrate.mjs";
function migrate(args){
  return spawnSync(process.execPath,[script,...args],{encoding:"utf8"});
}
function pair(dir){
  const accounts=new DatabaseSync(join(dir,"accounts.sqlite"));
  accounts.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY);\n"+
    "CREATE TABLE sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expiry INTEGER NOT NULL);\n"+
    "CREATE TABLE login_attempts(user TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL);");
  accounts.close();
  const cycle=new DatabaseSync(join(dir,"decision-cycle.sqlite"));
  cycle.exec("CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);\nINSERT INTO metadata VALUES('mode','live');");
  cycle.close();
  return {accounts:join(dir,"accounts.sqlite"),cycle:join(dir,"decision-cycle.sqlite")};
}
function rows(){
  return [
    {id:"run-001",template_id:"invoices",file_name:"invoices-2026-11.csv",at:"2026-11-30T12:00:00.000Z",
      rows:120,valid:118,rejected:2,reject_reason:"صفّان بلا رمز عميل",
      checks:[{label:"lines",fileValue:"120",systemValue:"118",status:"warn",diffPct:1.67,note:"مراجعة"},
        {label:"total",fileValue:"480000.00",systemValue:"480000.00",status:"ok"}],
      integrity_errors:[{id:"dup-invoice",rule:"unique invoice",sample:"INV-9 / INV-9",count:1}],
      verdict:"held",actor:"U-002",created_at:"2026-11-30 12:01:02+00"},
    {id:"run-002",template_id:"returns",file_name:"returns-2026-11.csv",at:"2026-11-30T15:00:00.000Z",
      rows:9,valid:9,rejected:0,reject_reason:"",checks:[],integrity_errors:[],
      verdict:"accepted",actor:"U-002",created_at:"2026-11-30 15:00:10+00"},
    {id:"run-003",template_id:"expenses",file_name:"expenses-2026-11.csv",at:"2026-11-30T16:30:00.000Z",
      rows:0,valid:0,rejected:0,reject_reason:"الملف فارغ",checks:[],integrity_errors:[],
      verdict:"rejected",actor:"U-003",created_at:"2026-11-30T16:30:30.000Z"},
  ];
}
function stored(path){
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    return db.prepare(`SELECT id,file_name AS "fileName",rows,verdict,actor,created_at AS "createdAt",
      checks,integrity_errors AS "integrityErrors" FROM import_runs ORDER BY id`).all();
  }finally{db.close();}
}

test("the migration is re-runnable, verifies, and keeps Postgres timestamps exact",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-migrate-"));
  try{
    const {cycle}=pair(dir);
    const sourceFile=join(dir,"import-runs.json");
    await writeFile(sourceFile,JSON.stringify(rows()));
    const reportFile=join(dir,"report.json");

    const first=migrate(["--source",sourceFile,"--target",cycle,"--report",reportFile]);
    assert.equal(first.status,0,first.stdout+first.stderr);
    assert.match(first.stdout,/migrated 3 row\(s\)/);
    const report=JSON.parse(await readFile(reportFile,"utf8"));
    assert.equal(report.ok,true);
    assert.equal(report.inserted,3);
    assert.equal(report.source.verdicts.held,1);
    assert.equal(report.source.totalRows,129);

    const after=stored(cycle);
    assert.equal(after.length,3);
    assert.equal(after[0].createdAt,"2026-11-30T12:01:02.000Z","Postgres timestamptz text is normalized");
    assert.equal(after[2].createdAt,"2026-11-30T16:30:30.000Z");
    assert.deepEqual(JSON.parse(after[0].checks),rows()[0].checks);
    assert.deepEqual(JSON.parse(after[0].integrityErrors),rows()[0].integrity_errors);

    const again=migrate(["--source",sourceFile,"--target",cycle]);
    assert.equal(again.status,0,again.stderr);
    assert.match(again.stdout,/migrated 0 row\(s\); 3 already identical/);
    assert.equal(stored(cycle).length,3,"re-running does not duplicate rows");

    const verified=migrate(["--source",sourceFile,"--target",cycle,"--verify"]);
    assert.equal(verified.status,0,verified.stderr);
    assert.match(verified.stdout,/PASS verified 3 import-run row\(s\)/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("a changed row stops the migration instead of overwriting the record",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-conflict-"));
  try{
    const {cycle}=pair(dir);
    const sourceFile=join(dir,"import-runs.json");
    await writeFile(sourceFile,JSON.stringify(rows()));
    assert.equal(migrate(["--source",sourceFile,"--target",cycle]).status,0);

    const changed=rows();
    changed[0].checks[0].fileValue="121";
    const changedFile=join(dir,"changed.json");
    await writeFile(changedFile,JSON.stringify(changed));
    const conflict=migrate(["--source",changedFile,"--target",cycle]);
    assert.equal(conflict.status,1);
    assert.match(conflict.stderr,/different content/);
    assert.match(conflict.stderr,/run-001: checks/);
    assert.deepEqual(JSON.parse(stored(cycle)[0].checks),rows()[0].checks,"the stored row was not touched");
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("rows that break the import-run contract are refused before any write",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-invalid-"));
  try{
    const {cycle}=pair(dir);
    const bad=[...rows(),{...rows()[1],id:"run-bad",verdict:"maybe"}];
    const sourceFile=join(dir,"bad.json");
    await writeFile(sourceFile,JSON.stringify(bad));
    const result=migrate(["--source",sourceFile,"--target",cycle]);
    assert.equal(result.status,1);
    assert.match(result.stderr,/verdict must be accepted, rejected or held/);
    const db=new DatabaseSync(cycle,{readOnly:true});
    const table=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='import_runs'").get();
    db.close();
    assert.equal(table,undefined,"nothing was created or written for an invalid source");

    const duplicate=join(dir,"duplicate.json");
    await writeFile(duplicate,JSON.stringify([rows()[1],rows()[1]]));
    const repeated=migrate(["--source",duplicate,"--target",cycle]);
    assert.equal(repeated.status,1);
    assert.match(repeated.stderr,/repeats ids/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("a dry run reports the work without writing",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-dry-"));
  try{
    const {cycle}=pair(dir);
    const sourceFile=join(dir,"import-runs.json");
    await writeFile(sourceFile,JSON.stringify(rows()));
    const result=migrate(["--source",sourceFile,"--target",cycle,"--dry-run"]);
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/DRY-RUN would insert 3 row\(s\)/);
    const db=new DatabaseSync(cycle,{readOnly:true});
    const table=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='import_runs'").get();
    db.close();
    assert.equal(table,undefined);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("the CSV export path parses quoted jsonb columns",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-csv-"));
  try{
    const {cycle}=pair(dir);
    const row=rows()[0];
    const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
    const header="id,template_id,file_name,at,rows,valid,rejected,reject_reason,checks,integrity_errors,verdict,actor,created_at";
    const line=[row.id,row.template_id,row.file_name,row.at,row.rows,row.valid,row.rejected,row.reject_reason,
      JSON.stringify(row.checks),JSON.stringify(row.integrity_errors),row.verdict,row.actor,row.created_at].map(quote).join(",");
    const sourceFile=join(dir,"import-runs.csv");
    await writeFile(sourceFile,header+"\n"+line+"\n");
    const result=migrate(["--source",sourceFile,"--target",cycle]);
    assert.equal(result.status,0,result.stderr);
    const saved=stored(cycle);
    assert.equal(saved.length,1);
    assert.deepEqual(JSON.parse(saved[0].checks),row.checks,"a comma inside the jsonb field survives CSV");
    assert.equal(saved[0].actor,"U-002");
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("the migrated log survives an online paired backup and restore",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"import-runs-backup-"));
  try{
    const {accounts,cycle}=pair(dir);
    const sourceFile=join(dir,"import-runs.json");
    await writeFile(sourceFile,JSON.stringify(rows()));
    assert.equal(migrate(["--source",sourceFile,"--target",cycle]).status,0);

    const env={...process.env,SEZAR_ACCOUNTS_DB:accounts,SEZAR_CYCLE_DB:cycle};
    const backup=join(dir,"backup"),restored=join(dir,"restored");
    for(const args of [["backup",backup],["verify",backup],["restore",backup,restored]]){
      const result=spawnSync(process.execPath,["scripts/commercial-backup.mjs",...args],{env,encoding:"utf8"});
      assert.equal(result.status,0,result.stderr+result.stdout);
    }
    assert.deepEqual(stored(join(restored,"decision-cycle.sqlite")),stored(cycle),
      "the restored pair holds the same import-run rows, ids and timestamps");
  }finally{await rm(dir,{recursive:true,force:true});}
});
