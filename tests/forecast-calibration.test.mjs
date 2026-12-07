import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";

// The evaluation reads a read-only snapshot; this fixture has the minimum tables
// it touches, one lab forecast above its measured result, one below, and two
// source scopes. It proves the error arithmetic and the source-to-case counts.
test("the evaluation reports forecast error against measured outcomes and source coverage",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"sezar-calibration-"));
  const file=join(folder,"snapshot.sqlite");
  const db=new DatabaseSync(file);
  try{
    db.exec(`
      CREATE TABLE cases(id TEXT PRIMARY KEY,topic TEXT,measureKind TEXT,budget REAL,expected REAL);
      CREATE TABLE case_measures(case_id TEXT,actual REAL,"offset" INTEGER,source TEXT);
      CREATE TABLE accepted_measure_period(reference TEXT PRIMARY KEY,start_day TEXT,end_day TEXT);
      CREATE TABLE approved_choices(case_id TEXT,version INTEGER,run_id TEXT,snapshot TEXT);
      CREATE TABLE scenario_runs(id TEXT,operation TEXT,snapshot TEXT);
      CREATE TABLE observation_location_seen(topic TEXT,subject TEXT,city TEXT,zone TEXT,first_day TEXT);
      CREATE TABLE detections(id TEXT,topic TEXT,subject TEXT,date TEXT,source TEXT,baseline REAL,actual REAL,case_id TEXT);
      CREATE TABLE intake_register(dataset TEXT,record_key TEXT,batch_id TEXT,data TEXT);
    `);
    db.exec(`
      INSERT INTO cases VALUES('C-1','stock',NULL,100,300);
      INSERT INTO cases VALUES('C-2','sales',NULL,0,200);
      INSERT INTO case_measures VALUES('C-1',500,1,'M-1');
      INSERT INTO case_measures VALUES('C-2',100,1,'M-2');
      INSERT INTO accepted_measure_period VALUES('M-1','2026-11-01','2026-11-02');
      INSERT INTO accepted_measure_period VALUES('M-2','2026-11-01','2026-11-02');
      INSERT INTO approved_choices VALUES('C-1',2,NULL,
        '{"operation":"case_lab","result":{"selected":{"expectedImpact":450,"low":400,"high":520}}}');
      INSERT INTO approved_choices VALUES('C-2',3,NULL,
        '{"operation":"case_lab","result":{"selected":{"expectedImpact":300,"low":250,"high":350}}}');
      INSERT INTO scenario_runs VALUES('R-1','pricing','{"provenance":{"origin":"manual"}}');
      INSERT INTO detections VALUES('D-1','stock','S-1','2026-11-01','SRC-1',30,5,'C-1');
      INSERT INTO detections VALUES('D-2','sales','S-2','2026-11-01','SRC-2',100,60,'C-2');
      INSERT INTO intake_register VALUES('invoices','1','B-1','{"source":"SRC-1"}');
      INSERT INTO intake_register VALUES('invoices','2','B-1','{"source":"SRC-2"}');
    `);
  }finally{db.close();}
  try{
    const report=JSON.parse(execFileSync(process.execPath,["scripts/evaluate-decisions.mjs",file],{encoding:"utf8"}));
    assert.equal(report.forecastAccuracy.linkedCases,2);
    assert.equal(report.forecastAccuracy.meanBias,-75);
    assert.equal(report.forecastAccuracy.meanAbsoluteError,125);
    assert.equal(report.forecastAccuracy.mapePct,38.89);
    assert.equal(report.forecastAccuracy.withinIntervalPct,50);
    const above=report.forecastAccuracy.rows.find(row=>row.caseId==="C-1");
    assert.equal(above.bias,50);
    assert.equal(above.withinInterval,true);
    const below=report.forecastAccuracy.rows.find(row=>row.caseId==="C-2");
    assert.equal(below.bias,-200);
    assert.equal(below.withinInterval,false);
    assert.deepEqual(report.sourceCoverage,[
      {topic:"sales",detections:1,cases:1,sources:1},
      {topic:"stock",detections:1,cases:1,sources:1},
    ]);
    assert.deepEqual(report.intakeCoverage,[{dataset:"invoices",records:2,sources:2}]);
    assert.deepEqual(report.approvalCounts,[{operation:"pricing",origin:"manual",runs:1,approved_runs:0}]);
  }finally{
    await rm(folder,{recursive:true,force:true});
  }
});
