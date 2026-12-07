#!/usr/bin/env node
// ترحيل سجل تمارين الاستيراد من جدول Postgres القديم (db/migrations/001_import_runs.sql)
// إلى جدول `import_runs` داخل قاعدة القرار الحيّة (SQLite). الأداة قابلة لإعادة التشغيل:
// المفتاح هو `id`، والصف الموجود يُقارن حقلاً بحقل فلا يُكتب مرتين، وأي اختلاف يوقف
// الترحيل بدل أن يطمس السجل.
//
//   # من تصدير المالية/التقنية (JSON أو NDJSON أو CSV)
//   node scripts/import-runs-migrate.mjs --source import-runs.json \
//     --target /srv/sezar/data/decision-cycle.sqlite
//   # من قاعدة Postgres مباشرة (يتطلب حزمة pg لهذه الأداة فقط)
//   npm install --no-save pg
//   node scripts/import-runs-migrate.mjs --source-url "$LEGACY_DATABASE_URL" \
//     --target /srv/sezar/data/decision-cycle.sqlite
//   # التحقق بعد الترحيل، أو معاينة بلا كتابة
//   node scripts/import-runs-migrate.mjs --source import-runs.json --target … --verify
//   node scripts/import-runs-migrate.mjs --source import-runs.json --target … --dry-run
//
// التصدير من Postgres يفضّل صيغة JSON لأن أعمدة jsonb تفكّ إلى كائنات:
//   psql "$LEGACY_DATABASE_URL" -tA -c \
//     "select coalesce(json_agg(t), '[]'::json) from import_runs t" > import-runs.json
// أو CSV مع رؤوس الأعمدة نفسها:
//   psql "$LEGACY_DATABASE_URL" -c \
//     "\copy (select * from import_runs order by created_at) to stdout csv header" > import-runs.csv
//
// الخروج: 0 نجاح/تحقق مطابق، 1 بيانات غير صالحة أو تعارض أو تحقق فاشل، 2 استخدام/سائق.
import {createHash, randomUUID} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {isAbsolute, resolve} from "node:path";
import {DatabaseSync} from "node:sqlite";

const flags={};
const argv=process.argv.slice(2);
for(let index=0;index<argv.length;index++){
  const key=argv[index];
  if(!key.startsWith("--"))usage("arguments must be --name value pairs");
  const value=argv[index+1];
  if(value===undefined||value.startsWith("--"))flags[key.slice(2)]=true;
  else{flags[key.slice(2)]=value;index++;}
}

function usage(message){
  console.error(`FAIL ${message}\n`+
    "usage: import-runs-migrate.mjs --source <file|-> [--format json|ndjson|csv]\n"+
    "         --target <decision-cycle.sqlite> [--dry-run|--verify] [--report <file>]\n"+
    "       import-runs-migrate.mjs --source-url <postgres-url> [--table import_runs]\n"+
    "         --target <decision-cycle.sqlite> [--dry-run|--verify] [--report <file>]");
  process.exit(2);
}

const target=flags.target;
if(!target||target===true)usage("--target is required");
if(flags["dry-run"]&&flags.verify)usage("choose either --dry-run or --verify");
const targetPath=resolve(String(target));

const table=flags.table?String(flags.table):"import_runs";
if(!/^[a-z_][a-z0-9_]*$/.test(table))usage("--table must be a plain table name");

// ---------- مصدر البيانات ----------

function parseCsv(text){
  const rows=[];let row=[];let cell="";let quoted=false;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(quoted){
      if(char==="\""){if(text[i+1]==="\""){cell+="\"";i++;}else quoted=false;}
      else cell+=char;
    }else if(char==="\""){quoted=true;}
    else if(char===","){row.push(cell);cell="";}
    else if(char==="\n"){row.push(cell.replace(/\r$/,""));rows.push(row);row=[];cell="";}
    else cell+=char;
  }
  if(quoted)throw new Error("unterminated quoted CSV field");
  if(cell.length||row.length){row.push(cell.replace(/\r$/,""));rows.push(row);}
  const header=(rows.shift()||[]).map(name=>name.trim());
  if(!header.length)throw new Error("the CSV export has no header row");
  return rows.filter(line=>line.some(value=>value.trim()!==""))
    .map(line=>Object.fromEntries(header.map((name,index)=>[name,line[index]??""])));
}

function parseSourceText(text,format){
  if(format==="csv")return parseCsv(text);
  if(format==="ndjson")return text.split("\n").map(line=>line.trim()).filter(Boolean).map((line,index)=>{
    try{return JSON.parse(line);}catch{throw new Error(`line ${index+1} is not valid JSON`);}
  });
  const value=JSON.parse(text);
  if(Array.isArray(value))return value;
  // يقبل أيضًا ناتج psql بصيغة {"import_runs": [...]} أو صفوفًا مغلّفة.
  for(const key of ["rows","import_runs","importRuns"])if(Array.isArray(value[key]))return value[key];
  throw new Error("the JSON export must be an array of import_runs rows");
}

function formatOf(name){
  if(flags.format)return String(flags.format);
  if(/\.csv$/i.test(name))return "csv";
  if(/\.(ndjson|jsonl)$/i.test(name))return "ndjson";
  return "json";
}

async function readPostgres(url){
  let pg;
  try{pg=await import("pg");}catch{
    usage("reading Postgres directly needs the pg driver for this tool only: npm install --no-save pg "+
      "(or export JSON/CSV with psql and use --source)");
  }
  const Client=pg.default?.Client??pg.Client;
  const client=new Client({connectionString:url});
  await client.connect();
  try{
    const result=await client.query(`SELECT id,template_id,file_name,at,rows,valid,rejected,
      reject_reason,checks,integrity_errors,verdict,actor,created_at FROM ${table}`);
    return result.rows;
  }finally{await client.end();}
}

let sourceRows;
try{
  if(flags["source-url"]){
    if(flags["source"])usage("use either --source or --source-url, not both");
    sourceRows=await readPostgres(String(flags["source-url"]));
  }else{
    const source=flags.source;
    if(!source||source===true)usage("--source or --source-url is required");
    const name=String(source);
    const text=name==="-"?
      await new Response(process.stdin).text():
      readFileSync(isAbsolute(name)?name:resolve(name),"utf8");
    sourceRows=parseSourceText(text,formatOf(name==="-"?"stdin.json":name));
  }
}catch(error){
  console.error("FAIL "+error.message);
  process.exit(1);
}
if(!Array.isArray(sourceRows))usage("the source did not produce rows");

// ---------- عقد الصف ----------
// نفس حدود importRunInput في src/lib/dcb/import-runs.ts، حتى لا يدخل السجل الحيّ
// صفٌّ لا يقبله التطبيق نفسه.

const limits={templateId:60,fileName:200,at:60,rejectReason:300,actor:200};
function text(value,max,field,errors){
  const string=typeof value==="string"?value.trim():"";
  if(!string){errors.push(`${field} is empty`);return "";}
  if(string.length>max){errors.push(`${field} exceeds ${max} characters`);return string.slice(0,max);}
  return string;
}
function count(value,field,errors,optional=false){
  if((value===undefined||value===null||value==="")&&optional)return 0;
  const number=typeof value==="number"?value:Number(value);
  if(!Number.isInteger(number)||number<0||number>1_000_000){
    errors.push(`${field} must be an integer from 0 to 1000000`);return 0;
  }
  return number;
}
function jsonColumn(value,field,errors){
  if(typeof value==="string"){try{return JSON.parse(value);}catch{errors.push(`${field} is not valid JSON`);return [];}}
  return value;
}
function normalizeTimestamp(value,field,errors){
  const raw=value instanceof Date?value.toISOString():typeof value==="string"?value.trim():"";
  if(!raw){errors.push(`${field} is empty`);return "";}
  // Postgres timestamptz يُصدَّر نصًا مثل "2026-11-30 12:00:00+00".
  const spaced=raw.replace(/^(\d{4}-\d{2}-\d{2}) /,"$1T")
    .replace(/([+-]\d{2})$/,"$1:00")
    .replace(/\+00:00$/,"Z");
  const date=new Date(spaced);
  if(Number.isNaN(date.getTime())){errors.push(`${field} is not a timestamp: ${raw}`);return raw;}
  return date.toISOString();
}
function canonicalCheck(entry,index,errors){
  if(!entry||typeof entry!=="object"||Array.isArray(entry)){errors.push(`checks[${index}] is not an object`);return null;}
  const label=typeof entry.label==="string"?entry.label:"";
  const fileValue=entry.fileValue===undefined||entry.fileValue===null?"":String(entry.fileValue);
  if(!label||label.length>120)errors.push(`checks[${index}].label is missing or longer than 120 characters`);
  if(fileValue.length>160)errors.push(`checks[${index}].fileValue is longer than 160 characters`);
  if(!["ok","fail","warn"].includes(entry.status))errors.push(`checks[${index}].status must be ok, fail or warn`);
  const out={label,fileValue,status:entry.status};
  if(entry.systemValue!==undefined&&entry.systemValue!==null){
    if(String(entry.systemValue).length>160)errors.push(`checks[${index}].systemValue is longer than 160 characters`);
    out.systemValue=String(entry.systemValue);
  }
  if(entry.diffPct!==undefined&&entry.diffPct!==null&&entry.diffPct!==""){
    const number=Number(entry.diffPct);
    if(!Number.isFinite(number))errors.push(`checks[${index}].diffPct is not a finite number`);
    else out.diffPct=number;
  }
  if(entry.note!==undefined&&entry.note!==null&&entry.note!==""){
    if(String(entry.note).length>240)errors.push(`checks[${index}].note is longer than 240 characters`);
    out.note=String(entry.note);
  }
  return out;
}
function canonicalIntegrity(entry,index,errors){
  if(!entry||typeof entry!=="object"||Array.isArray(entry)){errors.push(`integrityErrors[${index}] is not an object`);return null;}
  const id=typeof entry.id==="string"?entry.id:"";
  const rule=typeof entry.rule==="string"?entry.rule:"";
  const sample=typeof entry.sample==="string"?entry.sample:"";
  if(!id||id.length>120)errors.push(`integrityErrors[${index}].id is missing or longer than 120 characters`);
  if(!rule||rule.length>120)errors.push(`integrityErrors[${index}].rule is missing or longer than 120 characters`);
  if(sample.length>250)errors.push(`integrityErrors[${index}].sample is longer than 250 characters`);
  return {id,rule,sample,count:count(entry.count,`integrityErrors[${index}].count`,errors)};
}

const verdicts=["accepted","rejected","held"];

function normalizeRow(raw,index){
  const errors=[];
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return {errors:[`row ${index+1} is not an object`]};
  const value=(...names)=>{for(const name of names)if(raw[name]!==undefined)return raw[name];return undefined;};
  const id=text(value("id"),120,`row ${index+1} id`,errors);
  const checks=jsonColumn(value("checks"),`row ${index+1} checks`,errors);
  const integrity=jsonColumn(value("integrity_errors","integrityErrors"),`row ${index+1} integrityErrors`,errors);
  if(!Array.isArray(checks))errors.push(`row ${index+1} checks must be an array`);
  if(!Array.isArray(integrity))errors.push(`row ${index+1} integrityErrors must be an array`);
  const checkList=Array.isArray(checks)?checks.map((entry,at)=>canonicalCheck(entry,at,errors)):[];
  const integrityList=Array.isArray(integrity)?integrity.map((entry,at)=>canonicalIntegrity(entry,at,errors)):[];
  if(checkList.length>40)errors.push(`row ${index+1} has more than 40 checks`);
  if(integrityList.length>40)errors.push(`row ${index+1} has more than 40 integrity errors`);
  const verdict=value("verdict");
  if(!verdicts.includes(verdict))errors.push(`row ${index+1} verdict must be accepted, rejected or held`);
  const row={
    id,
    templateId:text(value("template_id","templateId"),limits.templateId,`row ${index+1} templateId`,errors),
    fileName:text(value("file_name","fileName"),limits.fileName,`row ${index+1} fileName`,errors),
    at:text(value("at"),limits.at,`row ${index+1} at`,errors),
    rows:count(value("rows"),`row ${index+1} rows`,errors),
    valid:count(value("valid"),`row ${index+1} valid`,errors),
    rejected:count(value("rejected"),`row ${index+1} rejected`,errors),
    rejectReason:(typeof value("reject_reason","rejectReason")==="string"?String(value("reject_reason","rejectReason")).slice(0,301):""),
    checks:checkList.filter(Boolean),
    integrityErrors:integrityList.filter(Boolean),
    verdict,
    actor:text(value("actor"),limits.actor,`row ${index+1} actor`,errors),
    createdAt:normalizeTimestamp(value("created_at","createdAt"),`row ${index+1} createdAt`,errors),
  };
  if(row.rejectReason.length>300)errors.push(`row ${index+1} rejectReason is longer than 300 characters`);
  return errors.length?{errors}:{row};
}

const normalized=sourceRows.map(normalizeRow);
const invalid=normalized.map((entry,index)=>({index,...entry})).filter(entry=>entry.errors);
if(invalid.length){
  console.error("FAIL the source has rows that break the import-run contract; nothing was written");
  for(const entry of invalid.slice(0,20))console.error(`  row ${entry.index+1}: ${entry.errors.join("; ")}`);
  process.exit(1);
}
const rows=normalized.map(entry=>entry.row);
const seen=new Set(),duplicateIds=[];
for(const row of rows){
  if(seen.has(row.id))duplicateIds.push(row.id);else seen.add(row.id);
}
if(duplicateIds.length){
  console.error("FAIL the source repeats ids: "+[...new Set(duplicateIds)].slice(0,10).join(", "));
  process.exit(1);
}

// ---------- الهدف ----------

function canonical(row){
  return JSON.stringify([row.id,row.templateId,row.fileName,row.at,row.rows,row.valid,row.rejected,
    row.rejectReason,row.checks,row.integrityErrors,row.verdict,row.actor,row.createdAt]);
}
function fromStored(stored){
  return {
    id:String(stored.id),templateId:String(stored.templateId),fileName:String(stored.fileName),
    at:String(stored.at),rows:Number(stored.rows),valid:Number(stored.valid),rejected:Number(stored.rejected),
    rejectReason:String(stored.rejectReason),checks:JSON.parse(String(stored.checks)),
    integrityErrors:JSON.parse(String(stored.integrityErrors)),verdict:String(stored.verdict),
    actor:String(stored.actor),createdAt:String(stored.createdAt),
  };
}
function digest(values){
  return createHash("sha256").update([...values].sort().join("\n")).digest("hex");
}
function summarise(rows){
  const times=rows.map(row=>row.createdAt).sort();
  return {
    rows:rows.length,
    digest:digest(rows.map(canonical)),
    createdAtRange:times.length?{first:times[0],last:times[times.length-1]}:null,
    verdicts:Object.fromEntries(verdicts.map(verdict=>[verdict,rows.filter(row=>row.verdict===verdict).length])),
    totalRows:rows.reduce((sum,row)=>sum+row.rows,0),
    totalValid:rows.reduce((sum,row)=>sum+row.valid,0),
    totalRejected:rows.reduce((sum,row)=>sum+row.rejected,0),
  };
}

const createTable=`CREATE TABLE IF NOT EXISTS import_runs(
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  at TEXT NOT NULL,
  rows INTEGER NOT NULL CHECK(rows >= 0),
  valid INTEGER NOT NULL CHECK(valid >= 0),
  rejected INTEGER NOT NULL CHECK(rejected >= 0),
  reject_reason TEXT NOT NULL DEFAULT '',
  checks TEXT NOT NULL DEFAULT '[]',
  integrity_errors TEXT NOT NULL DEFAULT '[]',
  verdict TEXT NOT NULL CHECK(verdict IN ('accepted','rejected','held')),
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS import_runs_created_at ON import_runs(created_at DESC);`;
const selectColumns=`id,template_id AS "templateId",file_name AS "fileName",at,rows,valid,rejected,
  reject_reason AS "rejectReason",checks,integrity_errors AS "integrityErrors",verdict,
  actor,created_at AS "createdAt"`;

const db=new DatabaseSync(targetPath);
const report={ok:false,at:new Date().toISOString(),target:targetPath,mode:flags.verify?"verify":flags["dry-run"]?"dry-run":"apply",
  source:summarise(rows)};
try{
  db.exec("PRAGMA busy_timeout=5000");
  const hasTable=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='import_runs'").get();
  if(!hasTable){
    if(flags.verify)throw new Error("the target has no import_runs table; run the migration first");
    if(!flags["dry-run"])db.exec(createTable);
  }
  const readExisting=ids=>{
    if(!hasTable||!ids.length)return [];
    const found=[];
    for(let start=0;start<ids.length;start+=400){
      const slice=ids.slice(start,start+400);
      found.push(...db.prepare(`SELECT ${selectColumns} FROM import_runs WHERE id IN (${slice.map(()=>"?").join(",")})`).all(...slice));
    }
    return found.map(fromStored);
  };

  if(flags.verify){
    const existing=readExisting(rows.map(row=>row.id));
    const byId=new Map(existing.map(row=>[row.id,row]));
    const missing=[],differing=[];
    for(const row of rows){
      const stored=byId.get(row.id);
      if(!stored)missing.push(row.id);
      else if(canonical(stored)!==canonical(row))differing.push(row.id);
    }
    const targetTotal=Number(db.prepare("SELECT count(*) AS n FROM import_runs").get().n);
    const extra=targetTotal-existing.length;
    report.verify={missing:missing.slice(0,20),missingCount:missing.length,
      differing:differing.slice(0,20),differingCount:differing.length,
      targetExtraRows:extra,targetRows:targetTotal};
    report.ok=!missing.length&&!differing.length;
    if(!report.ok){
      console.error("FAIL the migrated log does not match the source");
      if(missing.length)console.error(`  missing ids: ${missing.slice(0,10).join(", ")}`);
      if(differing.length)console.error(`  differing ids: ${differing.slice(0,10).join(", ")}`);
    }else console.log(`PASS verified ${rows.length} import-run row(s)`+
      (extra>0?`; ${extra} newer row(s) in the target were left untouched`:""));
  }else{
    const existing=readExisting(rows.map(row=>row.id));
    const byId=new Map(existing.map(row=>[row.id,row]));
    const pending=[];
    report.conflicts=[];
    let identical=0;
    for(const row of rows){
      const stored=byId.get(row.id);
      if(!stored){pending.push(row);continue;}
      if(canonical(stored)===canonical(row)){identical++;continue;}
      const fields=["templateId","fileName","at","rows","valid","rejected","rejectReason","checks",
        "integrityErrors","verdict","actor","createdAt"].filter(field=>JSON.stringify(stored[field])!==JSON.stringify(row[field]));
      report.conflicts.push({id:row.id,fields});
    }
    const before=hasTable?Number(db.prepare("SELECT count(*) AS n FROM import_runs").get().n):0;
    if(report.conflicts.length){
      console.error("FAIL the target already holds different content for these ids; nothing was written");
      for(const conflict of report.conflicts.slice(0,10))console.error(`  ${conflict.id}: ${conflict.fields.join(", ")}`);
    }else if(flags["dry-run"]){
      report.pending=pending.length;report.identical=identical;report.targetRowsBefore=before;
      report.ok=true;
      console.log(`DRY-RUN would insert ${pending.length} row(s); ${identical} already identical; ${before} row(s) in the target`);
    }else{
      db.exec("BEGIN IMMEDIATE");
      try{
        const insert=db.prepare(`INSERT INTO import_runs
          (id,template_id,file_name,at,rows,valid,rejected,reject_reason,checks,integrity_errors,verdict,actor,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(id) DO NOTHING`);
        let inserted=0;
        for(const row of pending){
          const result=insert.run(row.id,row.templateId,row.fileName,row.at,row.rows,row.valid,row.rejected,
            row.rejectReason,JSON.stringify(row.checks),JSON.stringify(row.integrityErrors),row.verdict,row.actor,row.createdAt);
          inserted+=Number(result.changes);
        }
        db.exec("COMMIT");
        report.inserted=inserted;report.identical=identical;report.pending=pending.length;
        report.targetRowsBefore=before;report.targetRowsAfter=before+inserted;
        report.ok=true;
        console.log(`PASS migrated ${inserted} row(s); ${identical} already identical; ${before} -> ${before+inserted} row(s)`);
      }catch(error){db.exec("ROLLBACK");throw error;}
    }
  }
}catch(error){
  console.error("FAIL "+error.message);
  report.error=error.message;
}finally{db.close();}

if(flags.report)writeFileSync(resolve(String(flags.report)),JSON.stringify(report,null,2)+"\n",{mode:0o600});
if(!report.ok)process.exitCode=1;
