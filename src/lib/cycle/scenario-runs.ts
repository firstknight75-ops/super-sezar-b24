import {randomUUID} from "node:crypto";
import {db} from "./repository";
import {respond} from "@/lib/access/server";
import type {AppUser} from "@/lib/dcb/types";
import type {Case} from "./domain";
import {inputFingerprint,type RunProvenance,type ScenarioSource} from "./scenario-provenance";

export type ScenarioEngine = (request:Request)=>Promise<Response>;

type ScenarioContext = {
  record:Case;
  actor:AppUser;
  source:ScenarioSource;
  input?:unknown;
  decorate?:(reply:Record<string,unknown>)=>Record<string,unknown>;
};

export async function runScenario(request:Request, engine:ScenarioEngine, context?:ScenarioContext) {
  if(!context)return engine(request);
  const copy=context.input===undefined ? request.clone() : undefined;
  const response=await engine(request);
  if(!response.ok||response.headers.get("content-type")?.includes("ndjson")){
    void copy?.body?.cancel();
    return response;
  }
  const supplied=copy ? await copy.json() : undefined;
  if(supplied?.input_mode==="example")return response;
  const input=context.input ?? supplied?.input;
  const reply=await response.json();
  const result=reply.result;
  const usable=!!result&&(["OPTIMAL","OK","FEASIBLE_SEARCH","PERISHABLE_DATED","PERISHABLE_UNDATED"].includes(result.status)||
    result.verification?.feasible===true);
  const output=context.decorate ? context.decorate(reply) : reply;
  const requestId=response.headers.get("X-Request-ID")??randomUUID();
  const headers={"X-Request-ID":requestId};
  if(!usable)return respond(output,200,headers);

  const {record,actor,source}=context;
  const id=randomUUID(), at=new Date().toISOString();
  const provenance:RunProvenance={
    ...source,requestId,runId:id,actorId:actor.id,accountRole:actor.role,
    permission:"core",engine:reply.engine,contract:"scenario-json/v1",
    inputFingerprint:inputFingerprint(input),recordedAt:at,caseVersion:record.version,
    rule:record.detections?.find(event=>event.id===record.detectionId)?.rule,
  };
  db().prepare("INSERT INTO scenario_runs VALUES(?,?,?,?,?,?,?)").run(id,record.id,record.version,String(reply.operation),
    actor.id,at,JSON.stringify({input,result,engine:reply.engine,reference:reply.data_reference,provenance,projection:output.projection}));
  return respond({...output,run_id:id,provenance},200,headers);
}
