#!/usr/bin/env node
// Scheduled overdue sweep with a durable run record.
//
//   node scripts/overdue-sweep.mjs            # one sweep; exits 1 on failure
//   node scripts/overdue-sweep.mjs --status   # monitoring read; exits 1 if the
//                                             # last run failed or the last
//                                             # success is older than the limit
//
// The deployment timer runs this every 15 minutes. The status file keeps the
// last success, the consecutive failure count and the last runs, so an operator
// can prove the scheduler is alive without opening the application.
import {mkdir, readFile, rename, writeFile} from "node:fs/promises";
import {dirname} from "node:path";

const url=process.env.SEZAR_OVERDUE_URL??"http://127.0.0.1:3000/api/overdue";
const token=process.env.SEZAR_OVERDUE_TOKEN??"";
const statusPath=process.env.SEZAR_OVERDUE_STATUS??"runtime/overdue-sweep.json";
const maxAgeMinutes=Number(process.env.SEZAR_OVERDUE_MAX_AGE_MINUTES??45);
const historyLimit=20;

class SweepFailure extends Error {
  constructor(message,extra={}){super(message);this.extra=extra;}
}

function parseStatus(text){
  try{
    const value=JSON.parse(text);
    return value&&typeof value==="object"?value:{};
  }catch{return {};}
}

async function readStatus(){
  try{return parseStatus(await readFile(statusPath,"utf8"));}
  catch(error){
    if(error?.code==="ENOENT")return {};
    throw error;
  }
}

async function writeStatus(status){
  await mkdir(dirname(statusPath),{recursive:true,mode:0o700});
  const temporary=`${statusPath}.${process.pid}.tmp`;
  await writeFile(temporary,JSON.stringify(status,null,2)+"\n",{mode:0o600});
  await rename(temporary,statusPath);
}

function agoMinutes(timestamp){
  const value=Date.parse(String(timestamp??""));
  return Number.isFinite(value)?(Date.now()-value)/60000:Number.POSITIVE_INFINITY;
}

async function status(){
  const last=await readStatus();
  const output={
    statusPath,
    ok:last.ok===true,
    lastRunAt:last.at??null,
    lastSuccessAt:last.lastSuccessAt??null,
    consecutiveFailures:Number(last.consecutiveFailures??0),
    lastError:last.error??null,
    stale:agoMinutes(last.lastSuccessAt)>maxAgeMinutes,
    maxAgeMinutes,
    history:Array.isArray(last.runs)?last.runs:[],
  };
  console.log(JSON.stringify(output,null,2));
  if(!output.ok||output.stale)process.exitCode=1;
}

async function sweep(){
  const prior=await readStatus();
  const at=new Date().toISOString();
  let ok=false,httpStatus=null,created=null,escalated=null,error=null;
  try{
    if(!token)throw new SweepFailure("SEZAR_OVERDUE_TOKEN is empty");
    const response=await fetch(url,{
      headers:{Authorization:"Bearer "+token,Accept:"application/json"},
      signal:AbortSignal.timeout(20000),
    });
    httpStatus=response.status;
    const body=await response.json().catch(()=>null);
    if(!response.ok)throw new SweepFailure((body&&body.error)||`HTTP ${response.status}`,{httpStatus});
    if(!body||body.swept!==true)throw new SweepFailure("the sweep did not confirm completion",{httpStatus});
    ok=true;
    created=Number.isFinite(body.created)?body.created:null;
    escalated=Number.isFinite(body.escalated)?body.escalated:null;
  }catch(err){
    error=err instanceof SweepFailure?err.message:String(err?.message??err);
    if(err?.extra?.httpStatus)httpStatus=err.extra.httpStatus;
  }
  const runs=[...(Array.isArray(prior.runs)?prior.runs:[]),
    {at,ok,...(httpStatus===null?{}:{httpStatus}),...(created===null?{}:{created}),...(escalated===null?{}:{escalated}),...(error?{error}:{})},
  ].slice(-historyLimit);
  const statusValue={
    at,ok,httpStatus,created,escalated,error,
    lastSuccessAt:ok?at:(prior.lastSuccessAt??null),
    consecutiveFailures:ok?0:Number(prior.consecutiveFailures??0)+1,
    runs,
  };
  await writeStatus(statusValue);
  console.log(JSON.stringify({at,ok,httpStatus,created,escalated,error,
    lastSuccessAt:statusValue.lastSuccessAt,consecutiveFailures:statusValue.consecutiveFailures}));
  if(!ok)process.exitCode=1;
}

const argument=process.argv[2];
if(argument==="--status")await status();
else if(argument===undefined)await sweep();
else{
  console.error("Usage: node scripts/overdue-sweep.mjs [--status]");
  process.exitCode=2;
}
