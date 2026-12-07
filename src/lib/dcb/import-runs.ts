// سجل تمارين الاستيراد — جزء من سجل التشغيل الحيّ في قاعدة القرار (SQLite)،
// فيُنسخ ويُستعاد مع القضايا والأدلة، ولا يعتمد على خدمة Postgres خارجية.
// القراءة متاحة في demo وlive؛ الكتابة في live فقط (تُمنع في المسار قبل هذا الملف).
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {db} from "@/lib/cycle/repository";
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

type StoredRun=Omit<ImportRunRecord,"checks"|"integrityErrors"> & {checks:string;integrityErrors:string};

function decode(row:StoredRun):ImportRunRecord {
  return {...row,checks:JSON.parse(row.checks),integrityErrors:JSON.parse(row.integrityErrors)};
}

export function listImportRuns(limit=10){
  const rows=db().prepare(`SELECT ${columns} FROM import_runs ORDER BY created_at DESC, id DESC LIMIT ?`)
    .all(limit) as unknown as StoredRun[];
  return rows.map(decode);
}

export function createImportRun(input:ImportRun,actor:string){
  const id=randomUUID();
  const createdAt=new Date().toISOString();
  db().prepare(`INSERT INTO import_runs
    (id,template_id,file_name,at,rows,valid,rejected,reject_reason,checks,integrity_errors,verdict,actor,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id,input.templateId,input.fileName,input.at,input.rows,input.valid,input.rejected,
      input.rejectReason,JSON.stringify(input.checks),JSON.stringify(input.integrityErrors),
      input.verdict,actor,createdAt);
  return {id,...input,actor,createdAt};
}
