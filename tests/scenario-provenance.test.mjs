import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {DatabaseSync,backup} from "node:sqlite";
import {startTestServer,login} from "./account-fixtures.mjs";

test("scenario source revisions preserve the old result and approval captures its exact provenance",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"scenario-provenance-"));
  const file=join(dir,"cycle.sqlite");
  const server=await startTestServer(dir,file,false);
  try {
    const admin=await login(server,"marwa.admin"), gm=await login(server,"ceasar");
    const call=async(path,cookie,payload,status=200)=>{
      const headers={Cookie:cookie,"Content-Type":"application/json"};
      const response=await fetch(server.base+"/api/"+path,payload===undefined?{headers}:
        {method:"POST",headers,body:JSON.stringify(payload)});
      const result=await response.json();
      assert.equal(response.status,status,result.error);
      return result;
    };
    const input={price:100,base_units:200,elasticity:-2,unit_cost:60,floor_margin:.15,max_move:.10};
    const observation={topic:"sales",subject:"TEST-1",city:"البصرة",zone:"المركز",product:"TEST",
      source:"synthetic/daily",title:"TEST",baseline:100,actual:50,targetIQD:10000,actualIQD:5000,
      previousIQD:6000,margin:.20,plan:"TEST",alternative:"ALT",budget:100,expected:300,owner:"sales.lead"};
    await call("observations",admin,{...observation,date:"2025-02-01"});
    await call("observations",admin,{...observation,date:"2025-02-01",city:"بغداد"},409);
    const {caseId}=await call("observations",admin,{...observation,date:"2025-02-02",
      scenario:{operation:"pricing",input}});
    assert.ok(caseId);
    const path="cases/"+caseId+"/scenario?operation=pricing";
    const first=await call(path,gm,{});
    assert.equal(first.provenance.origin,"registered-source");
    assert.equal(first.provenance.sourceRevision,1);
    assert.equal(first.provenance.rule.version,0);
    const manual=await call("decision-core?case="+caseId,gm,{operation:"pricing",input_mode:"manual",reference:"manual",input});
    assert.deepEqual(manual.result,first.result);
    assert.equal(manual.provenance.origin,"manual");
    assert.equal(manual.provenance.inputFingerprint,first.provenance.inputFingerprint);
    const rows=[{caseId,operation:"pricing",reference:"TEST-2",source:"synthetic/correction",input:{...input,unit_cost:65}}];
    const {token}=await call("intake",admin,{dataset:"scenarios",action:"preview",rows});
    await call("intake",admin,{dataset:"scenarios",action:"commit",rows,token});
    const current=(await call("cycle",gm)).cases.find(row=>row.id===caseId);
    const previous=current.runs.find(run=>run.id===first.run_id);
    assert.equal(previous.current,false);
    assert.equal(previous.staleReason,"source-changed");
    assert.equal(previous.sameCaseVersion,true);
    assert.equal(current.runs.find(run=>run.id===manual.run_id).current,true);
    const next=await call(path,gm,{});
    assert.equal(next.provenance.sourceRevision,2);
    const command={id:caseId,version:current.version,action:"approve",request:crypto.randomUUID(),
      runId:next.run_id,approvedBudget:100,approvedTarget:300};
    await call("cycle",gm,command);
    const {cases}=await call("cycle",gm);
    const approval=cases.find(row=>row.id===caseId).approval;
    assert.deepEqual(approval.provenance,next.provenance);
    assert.equal(approval.approvalAudit.effectiveRole,"gm");
    assert.equal(approval.approvalAudit.requestId,command.request);
    await call("cycle",gm,command);

    const separate={...observation,subject:"FORK",actual:100};
    await call("observations",admin,{...separate,date:"2025-02-01"});
    await call("observations",admin,{...separate,date:"2025-02-02",city:"بغداد"});
    const source=new DatabaseSync(file,{readOnly:true});
    const copy=join(dir,"restored.sqlite");
    try { await backup(source,copy); } finally { source.close(); }
    const restored=new DatabaseSync(copy,{readOnly:true});
    try {
      assert.equal(restored.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
      assert.equal(restored.prepare("SELECT count(*) AS n FROM scenario_runs").get().n,3);
      assert.equal(restored.prepare("SELECT run_id FROM approved_choices").get().run_id,next.run_id);
    } finally { restored.close(); }
    const summary=JSON.parse(execFileSync(process.execPath,["scripts/evaluate-decisions.mjs",copy],{encoding:"utf8"}));
    assert.deepEqual(summary.ambiguousSourceKeys,[{topic:"sales",keysWithMultipleLocations:1}]);
    assert.deepEqual(summary.approvalCounts,[
      {operation:"pricing",origin:"manual",runs:1,approved_runs:0},
      {operation:"pricing",origin:"registered-source",runs:2,approved_runs:1},
    ]);
  } finally {
    await server.close();
    await rm(dir,{recursive:true,force:true});
  }
});
