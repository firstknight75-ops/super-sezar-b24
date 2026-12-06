import type { DatabaseSync } from "node:sqlite";
import type { OverdueNotice, Role } from "./domain";

/** تنبيه عند تجاوز الموعد بيوم، وتصعيد أول بعد ٣ أيام، وتصعيد نهائي بعد ٧ أيام. */
export const overdueEscalationDays = { notice: 1, first: 3, final: 7 } as const;
export const overdueLevelLabels: Record<1 | 2 | 3, string> = { 1: "تنبيه", 2: "تصعيد أول", 3: "تصعيد نهائي" };

export function overdueLevel(daysLate: number): 1 | 2 | 3 {
  if (daysLate >= overdueEscalationDays.final) return 3;
  if (daysLate >= overdueEscalationDays.first) return 2;
  return 1;
}

type LateTask = { caseId: string; seq: number; role: Role; owner: string; action: string; due: string };

function daysBetween(from: string, to: string) {
  return Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 86400000));
}

/**
 * Each overdue task keeps exactly one notification row: the unique key
 * (case_id, task_seq) is the duplicate guard, so re-reading the state or
 * retrying the sweep never appends another notice. Escalations are written to
 * the immutable decision log with a deterministic event id, so a replay of the
 * same level cannot log twice either.
 */
export function sweepOverdue(d: DatabaseSync, today: string, at = new Date().toISOString()) {
  const late = d.prepare(`SELECT t.case_id AS caseId, t.seq, t.role, t.owner, t.action, t.due
    FROM case_tasks t JOIN cases c ON c.id = t.case_id
    WHERE c.stage IN ('assigned','impact') AND t.proof IS NULL AND t.completedAt IS NULL AND t.due < ?
    ORDER BY t.case_id, t.seq`).all(today) as unknown as LateTask[];
  const insert = d.prepare(`INSERT INTO task_notifications
    (id, case_id, task_seq, role, owner, action, due, days_late, level, created_at, escalated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(case_id, task_seq) DO NOTHING`);
  const find = d.prepare("SELECT level FROM task_notifications WHERE case_id = ? AND task_seq = ?");
  const refresh = d.prepare(`UPDATE task_notifications SET role = ?, owner = ?, action = ?, due = ?, days_late = ?, resolved_at = NULL
    WHERE case_id = ? AND task_seq = ?`);
  const raise = d.prepare(`UPDATE task_notifications SET level = ?, days_late = ?, escalated_at = ?, resolved_at = NULL
    WHERE case_id = ? AND task_seq = ?`);
  let created = 0, escalated = 0;
  for (const task of late) {
    const daysLate = daysBetween(task.due, today);
    const level = overdueLevel(daysLate);
    const prior = find.get(task.caseId, task.seq);
    if (!prior) {
      const result = insert.run(`task-overdue:${task.caseId}:${task.seq}`, task.caseId, task.seq, task.role,
        task.owner, task.action, task.due, daysLate, level, at, level > 1 ? at : null);
      if (!result.changes) continue;
      created++;
      if (level > 1) { logEscalation(d, task, level, daysLate, at); escalated++; }
    } else {
      refresh.run(task.role, task.owner, task.action, task.due, daysLate, task.caseId, task.seq);
      if (level > Number(prior.level)) {
        raise.run(level, daysLate, at, task.caseId, task.seq);
        logEscalation(d, task, level, daysLate, at);
        escalated++;
      }
    }
  }
  // A task that received its proof, or whose case left execution, stops being overdue.
  d.prepare(`UPDATE task_notifications SET resolved_at = ?
    WHERE resolved_at IS NULL AND NOT EXISTS (
      SELECT 1 FROM case_tasks t JOIN cases c ON c.id = t.case_id
      WHERE t.case_id = task_notifications.case_id AND t.seq = task_notifications.task_seq
        AND c.stage IN ('assigned','impact') AND t.proof IS NULL AND t.completedAt IS NULL AND t.due < ?
    )`).run(at, today);
  return { created, escalated };
}

function logEscalation(d: DatabaseSync, task: LateTask, level: 1 | 2 | 3, daysLate: number, at: string) {
  d.prepare(`INSERT INTO decision_log(case_id, seq, action, actor, at, note, actor_id, payload_hash, event_id)
    SELECT ?, COALESCE(MAX(seq), 0) + 1, ?, ?, ?, ?, NULL, NULL, ? FROM decision_log WHERE case_id = ?
    ON CONFLICT(event_id) DO NOTHING`).run(task.caseId, "تصعيد مهمة متأخرة", "النظام", at,
    `${overdueLevelLabels[level]}: ${task.owner} · ${task.action} — الموعد ${task.due}، متأخرة ${daysLate} يومًا.`,
    `task-overdue:${task.caseId}:${task.seq}:${level}`, task.caseId);
}

export function overdueNotices(d: DatabaseSync): OverdueNotice[] {
  return (d.prepare(`SELECT n.id, n.case_id AS caseId, n.task_seq AS taskSeq, n.role, n.owner, n.action, n.due,
      n.days_late AS daysLate, n.level, n.created_at AS createdAt, n.escalated_at AS escalatedAt, c.title
    FROM task_notifications n JOIN cases c ON c.id = n.case_id
    WHERE n.resolved_at IS NULL
    ORDER BY n.level DESC, n.due, n.created_at`).all() as unknown as Record<string, unknown>[]).map(row => ({
      id: String(row.id), caseId: String(row.caseId), taskSeq: Number(row.taskSeq), role: row.role as Role,
      owner: String(row.owner), action: String(row.action), due: String(row.due),
      daysLate: Number(row.daysLate), level: Number(row.level) as 1 | 2 | 3,
      createdAt: String(row.createdAt), escalatedAt: row.escalatedAt ? String(row.escalatedAt) : undefined,
      title: String(row.title),
    }));
}
