import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { startTestServer } from "./account-fixtures.mjs";

test("legacy funded impact rows gain share=1 and basis='legacy', and the database rejects invalid attribution",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-impact-migration-"));
  const cycle=join(folder,"cycle.sqlite");
  const legacy=new DatabaseSync(cycle);
  try{
    legacy.exec(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO metadata VALUES('mode','live');
      CREATE TABLE cases(id TEXT PRIMARY KEY, version INTEGER NOT NULL);
      CREATE TABLE case_tasks(case_id TEXT NOT NULL);
      CREATE TABLE scenario_inputs(case_id TEXT NOT NULL, operation TEXT NOT NULL, PRIMARY KEY(case_id,operation));
      CREATE TABLE scenario_runs(
        id TEXT PRIMARY KEY, case_id TEXT NOT NULL, case_version INTEGER NOT NULL, operation TEXT NOT NULL,
        actor TEXT NOT NULL, created TEXT NOT NULL, snapshot TEXT NOT NULL
      );
      CREATE TABLE source_evidence(reference TEXT PRIMARY KEY);
      CREATE TABLE funded_case_impact(
        case_id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
        work_id TEXT NOT NULL, kr_id TEXT NOT NULL, funding_id TEXT NOT NULL,
        impact REAL NOT NULL, end_day TEXT NOT NULL,
        rationale TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL
      );
      INSERT INTO funded_case_impact VALUES
        ('C-OLD','REF-OLD','W-OLD','K-OLD','F-OLD',400,'2026-01-01','قديم','u','2026-01-01');
    `);
  }finally{legacy.close();}

  const server=await startTestServer(folder,cycle,false,{});
  try{
    const response=await fetch(server.base+"/api/health");
    const health=await response.json();
    assert.equal(health.ready,true);
    assert.equal(health.database,true);
    assert.equal(health.administrator,true);
  }finally{await server.close();}

  const d=new DatabaseSync(cycle);
  try{
    assert.deepEqual({...d.prepare("SELECT share,basis FROM funded_case_impact WHERE case_id='C-OLD'").get()},
      {share:1,basis:"legacy"});
    const insert="INSERT INTO funded_case_impact(case_id,reference,work_id,kr_id,funding_id,impact,end_day,share,basis,rationale,actor,at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)";
    const row=(caseId,share,basis)=>[caseId,"REF-"+caseId,"W","K","F",10,"2026-01-02",share,basis,"سبب موثق","u","t"];
    assert.throws(()=>d.prepare(insert).run(...row("C-BIG",2,"shared")),/share/);
    assert.throws(()=>d.prepare(insert).run(...row("C-UNKNOWN",1,"unknown")),/basis/);
    assert.throws(()=>d.prepare(insert).run(...row("C-LEGACY",1,"legacy")),/basis/);
    assert.throws(()=>d.prepare(insert).run(...row("C-DIRECT",0.5,"direct")),/نسبة 1/);

    // The versioned ledger copies the legacy attribution and enforces the 100% cap.
    assert.deepEqual({...d.prepare("SELECT work_id AS workId,share,basis,version FROM funded_impact_share WHERE case_id='C-OLD'").get()},
      {workId:"W-OLD",share:1,basis:"legacy",version:1});
    const ledger=(id,work,share,version)=>d.prepare(`INSERT INTO funded_impact_share
      (id,case_id,work_id,kr_id,funding_id,reference,impact,end_day,share,basis,rationale,actor,at,version)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,"C-SHARE",work,"K","F","REF-"+work,10,"2026-01-02",share,"shared","سبب موثق","u","t",version);
    ledger("S1","W-A",0.6,1);
    ledger("S2","W-B",0.4,1);
    assert.throws(()=>ledger("S3","W-C",0.1,1),/100٪/);
    assert.throws(()=>ledger("S4","W-A",0.8,2),/100٪/);
    ledger("S5","W-A",0.55,2);
    assert.equal(d.prepare("SELECT COUNT(*) n FROM funded_impact_share WHERE case_id='C-SHARE'").get().n,3);
    const latestTotal=d.prepare(`SELECT SUM(s.share) total FROM funded_impact_share s WHERE s.case_id='C-SHARE'
      AND s.version=(SELECT MAX(t.version) FROM funded_impact_share t WHERE t.case_id=s.case_id AND t.work_id=s.work_id)`).get().total;
    assert.ok(Math.abs(latestTotal-0.95)<1e-9);
  }finally{d.close();}
  await rm(folder,{recursive:true,force:true});
});
