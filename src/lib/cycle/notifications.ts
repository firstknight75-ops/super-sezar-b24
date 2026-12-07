import {randomUUID} from "node:crypto";
import {db} from "./repository";
import {roles, type Case, type Task} from "./domain";

// إشعارات المهام المتأخرة تُحفظ في القاعدة، وتُوجَّه للمكلّف ثم لصاحب التصعيد.
// المفتاح الفريد (dedupe_key) يجعل إعادة الفحص أو تشغيله بالتزامن بلا تكرار،
// وإعادة الإسناد تُغيّر المفتاح فيصل الإشعار للمكلّف الجديد وتُغلق القديمة.
export type NoticeRecipient = {
  id:string; role:string; name:string; username:string;
  tasks:boolean; approvals:boolean; cities:string[];
};
export type Notice = {
  id:string; kind:"task-overdue"|"task-overdue-escalation";
  caseId:string; taskRole:string; due:string; recipientId:string;
  title:string; body:string; createdAt:string; readAt?:string;
};
export const escalationAfterDays=2;

const inScope=(recipient:NoticeRecipient,record:Case)=>!recipient.cities.length||recipient.cities.includes(record.city);

function assigneeFor(task:Task,record:Case,recipients:NoticeRecipient[]) {
  const eligible=recipients.filter(r=>r.tasks&&inScope(r,record));
  return (task.ownerId?eligible.find(r=>r.id===task.ownerId):undefined)
    ??eligible.find(r=>r.username===task.owner||r.name===task.owner)
    ??eligible.find(r=>r.role===task.role);
}
function lateDays(due:string,today:string){
  return Math.max(0,Math.floor((Date.parse(today)-Date.parse(due))/86400000));
}

export function scanOverdueTasks(cases:Case[],today:string,recipients:NoticeRecipient[]) {
  const d=db();
  const at=new Date().toISOString();
  const active=new Set<string>();
  const insert=d.prepare(`INSERT OR IGNORE INTO task_notifications
    (id,dedupe_key,kind,case_id,task_role,due,recipient_id,title,body,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  d.exec("BEGIN IMMEDIATE");
  try {
    for(const record of cases.filter(c=>c.stage==="assigned"||c.stage==="impact"))
      for(const task of record.tasks) {
        if(task.completedAt||task.proof||task.due>=today) continue;
        const late=lateDays(task.due,today);
        const assignee=assigneeFor(task,record,recipients);
        if(assignee) {
          const key=`task-overdue:${record.id}:${task.role}:${task.due}:${assignee.id}`;
          active.add(key);
          insert.run(randomUUID(),key,"task-overdue",record.id,task.role,task.due,assignee.id,
            `مهمتك متأخرة: ${task.action}`,
            `${record.title} · ${record.city} · ${roles[task.role].label} · الاستحقاق ${task.due} · تأخرت ${late} يومًا.`,
            at);
        }
        if(late<escalationAfterDays) continue;
        for(const owner of recipients.filter(r=>r.role==="gm"&&r.approvals&&inScope(r,record))) {
          const key=`task-overdue-escalation:${record.id}:${task.role}:${task.due}:${owner.id}`;
          active.add(key);
          insert.run(randomUUID(),key,"task-overdue-escalation",record.id,task.role,task.due,owner.id,
            `تصعيد: مهمة متأخرة في ${record.title}`,
            `${roles[task.role].label} · ${task.owner} · الاستحقاق ${task.due} · تأخرت ${late} يومًا بلا دليل تنفيذ.`,
            at);
        }
      }
    // ما لم يعد قائمًا (اكتملت المهمة أو أُعيد إسنادها أو أُغلقت القضية) يُغلق ولا يُعاد.
    const resolve=d.prepare("UPDATE task_notifications SET resolved_at=? WHERE dedupe_key=? AND resolved_at IS NULL");
    for(const row of d.prepare("SELECT dedupe_key FROM task_notifications WHERE resolved_at IS NULL").all())
      if(!active.has(String(row.dedupe_key))) resolve.run(at,String(row.dedupe_key));
    d.exec("COMMIT");
  } catch(error) {
    try{d.exec("ROLLBACK");}catch{}
    throw error;
  }
}

type Row = Record<string, unknown>;
const map=(row:Row):Notice=>({
  id:String(row.id),kind:row.kind as Notice["kind"],caseId:String(row.case_id),
  taskRole:String(row.task_role),due:String(row.due),recipientId:String(row.recipient_id),
  title:String(row.title),body:String(row.body),createdAt:String(row.created_at),
  readAt:row.read_at===null||row.read_at===undefined?undefined:String(row.read_at),
});

export function notificationsFor(userId:string) {
  return db().prepare(`SELECT * FROM task_notifications
    WHERE recipient_id=? AND resolved_at IS NULL
    ORDER BY created_at DESC, rowid DESC LIMIT 50`).all(userId).map(row=>map(row as Row));
}
