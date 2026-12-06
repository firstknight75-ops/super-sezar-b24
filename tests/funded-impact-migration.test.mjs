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
    assert.deepEqual(await response.json(),{ready:true});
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
  }finally{d.close();}
  await rm(folder,{recursive:true,force:true});
});
