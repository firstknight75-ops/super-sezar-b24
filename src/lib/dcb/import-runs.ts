// سجل تمارين الاستيراد — يقرأ ويكتب في Prisma Postgres من كود الخادم فقط.
// الاتصال من process.env.DATABASE_URL، والقيم تمر كمعاملات استعلام ($1) لا كنص مدمج.
import {randomUUID} from "node:crypto";
import {Pool} from "pg";
import {z} from "zod";
import type {ImportRun} from "./types";

const check=z.object({
  label:z.string().max(120),
  fileValue:z.string().max(160),
  systemValue:z.string().max(160).optional(),
  diffPct:z.number().finite().optional(),
  status:z.enum(["ok","fail","warn"]),
  note:z.string().max(240).optional(),
});
const integrityError=z.object({
  id:z.string().max(120),
  rule:z.string().max(120),
  sample:z.string().max(250),
  count:z.number().int().min(0).max(1e6),
});

/** حقول نتيجة الاستيراد التي تُحفظ — نفس عقد ImportRun دون إضافة أو حذف. */
export const importRunInput:z.ZodType<ImportRun>=z.object({
  templateId:z.string().trim().min(1).max(60),
  fileName:z.string().trim().min(1).max(200),
  at:z.string().trim().min(1).max(60),
  rows:z.number().int().min(0).max(1e6),
  valid:z.number().int().min(0).max(1e6),
  rejected:z.number().int().min(0).max(1e6),
  rejectReason:z.string().max(300),
  checks:z.array(check).max(40),
  integrityErrors:z.array(integrityError).max(40),
  verdict:z.enum(["accepted","rejected","held"]),
});

export type ImportRunRecord=ImportRun&{id:string;actor:string;createdAt:string};

const columns=`id,template_id AS "templateId",file_name AS "fileName",at,rows,valid,rejected,
  reject_reason AS "rejectReason",checks,integrity_errors AS "integrityErrors",verdict,
  actor,created_at AS "createdAt"`;

const shared=globalThis as unknown as {sezarImportRunsPool?:Pool};
function pool(){
  const connectionString=process.env.DATABASE_URL;
  if(!connectionString)throw new Error("DATABASE_URL is not configured.");
  shared.sezarImportRunsPool??=new Pool({connectionString,max:4});
  return shared.sezarImportRunsPool;
}

export async function listImportRuns(limit=10){
  const {rows}=await pool().query<ImportRunRecord>(
    `SELECT ${columns} FROM import_runs ORDER BY created_at DESC LIMIT $1`,[limit]);
  return rows;
}

export async function createImportRun(input:ImportRun,actor:string){
  const {rows}=await pool().query<ImportRunRecord>(
    `INSERT INTO import_runs
      (id,template_id,file_name,at,rows,valid,rejected,reject_reason,checks,integrity_errors,verdict,actor)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING ${columns}`,
    [randomUUID(),input.templateId,input.fileName,input.at,input.rows,input.valid,input.rejected,
      input.rejectReason,JSON.stringify(input.checks),JSON.stringify(input.integrityErrors),input.verdict,actor]);
  return rows[0];
}
