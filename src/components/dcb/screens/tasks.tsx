"use client";
// الشاشة 11: مركز المهام والقرار — كل توصية مهمة باسم وموعد، ولا إغلاق بلا أثر
import { tasks, decisionStats, sharedDecisions } from "@/lib/dcb/data";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import { GaugeRing, ImpactClosedBars, ChartCard } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import type { Role, Task as TaskT } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Check, X } from "lucide-react";

const stMeta: Record<TaskT["status"], { t: string; c: string }> = {
  pending: { t: "بانتظار التنفيذ", c: "border-stone-400 text-stone-600" },
  in_progress: { t: "قيد التنفيذ", c: "border-amber-400 text-amber-700" },
  awaiting_impact: { t: "نُفذ — بانتظار تحقق الأثر", c: "border-teal-400 text-teal-700" },
  done: { t: "أُغلقت (تحقق الأثر)", c: "border-emerald-300 text-emerald-700" },
  overdue: { t: "متأخرة", c: "border-red-400 text-red-700" },
};

export function TasksScreen({ role }: { role: Role }) {
  const { tasksState, completeTask, verifyImpact } = useDcb();
  const mine = tasks.filter((t) => t.role === role);
  const others = tasks.filter((t) => t.role !== role);

  return (
    <div>
      <ScreenHeader
        title="مركز المهام والقرار"
        purpose={
          role === "gm"
            ? "قراراتك فقط: من اقترح، من وافق، متى نُفذ، ما النتيجة. سجل القرار الكامل — لا شيء يضيع."
            : "كل توصية → مهمة باسم وموعد → متابعة تنفيذ → إغلاق فقط عند تحقق الأثر."
        }
      />

      {/* جدول القرار المشترك — التجاري يقترح • المالي يتحقق • المالك يحسم • لا إغلاق بلا أثر */}
      <ScreenHeader
        title="مركز القرار المشترك — نقطة التقاء واحدة"
        hint="المهمة لا تُغلق إلا عندما يتحقق الأثر"
      />
      <div className="space-y-2">
        {sharedDecisions.map((d) => (
          <SharedDecisionRow key={d.id} d={d} isGm={role === "gm"} />
        ))}
      </div>

      <div className="mb-3 rounded-xl border border-stone-200 bg-white p-3 text-[12px] tabular-nums">
        <span className="text-stone-500">نسبة تنفيذ الفريق — {decisionStats.monthLabel}: </span>
        <b className={decisionStats.teamExecutionRate >= 75 ? "text-emerald-600" : "text-amber-700"}>{decisionStats.teamExecutionRate}%</b>
        <span className="text-stone-400"> — أُغلقت بتحقق أثر: {decisionStats.closedWithImpact} | أُغلقت بلا أثر: {decisionStats.closedWithoutImpact} (المعيار: صفر)</span>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <ChartCard title="تنفيذ الفريق" hint={`نسبة المهام المنفذة في موعدها — ${decisionStats.monthLabel}`}>
          <div className="grid grid-cols-2 gap-2">
            <GaugeRing
              value={decisionStats.teamExecutionRate}
              label="نسبة تنفيذ الفريق"
              color={decisionStats.teamExecutionRate >= 75 ? "#2b7a50" : "#9a6a08"}
            />
            <GaugeRing
              value={decisionStats.closedWithImpact}
              target={decisionStats.closedWithImpact + decisionStats.closedWithoutImpact}
              label="أُغلقت بتأثيث مثبت"
              color="#1e5a7a"
              suffix=""
            />
          </div>
        </ChartCard>
        <ChartCard title="جودة الإغلاق" hint="المعيار: صفر إغلاق بلا تأثيث">
          <ImpactClosedBars withImpact={decisionStats.closedWithImpact} withoutImpact={decisionStats.closedWithoutImpact} />
          <p className="mt-2 text-[11px] leading-5 text-stone-400">
            كل مهمة مغلقة بلا تأثيث تعني قراراً على الورق فقط — لا تُحتسب في الأداء.
          </p>
        </ChartCard>
        <ChartCard title="جدول القرار المشترك — من يقرر ماذا" hint="التجاري يقترح • المالي يتحقق • المالك يحسم">
          <ImpactClosedBars
            withImpact={sharedDecisions.filter((d) => d.ownerDecision === "approved").length}
            withoutImpact={sharedDecisions.filter((d) => d.ownerDecision === "pending").length}
          />
          <p className="mt-2 text-[11px] text-stone-400">أخضر: قرارات محسومة ومعلقة تنتظر حسم المالك.</p>
        </ChartCard>
      </div>

      <ScreenHeader title="مهامك وقراراتك" />
      {mine.length === 0 && <Card className="text-center text-emerald-700">لا مهام معلقة عليك.</Card>}
      {mine.map((t) => {
        const ov = tasksState[t.id];
        const status = ov?.status ?? t.status;
        return (
          <TaskCard
            key={t.id}
            t={t}
            status={status}
            impactVerified={ov?.impactVerified}
            onDone={() => completeTask(t.id, t.title)}
            onVerify={() => verifyImpact(t.id, t.title)}
          />
        );
      })}

      <ScreenHeader title="مهام الفريق (للمتابعة)" hint="لا تتصرف فيها — مسؤول لكل مهمة" />
      {others.slice(0, 5).map((t) => {
        const ov = tasksState[t.id];
        const status = ov?.status ?? t.status;
        return <TaskCard key={t.id} t={t} status={status} impactVerified={ov?.impactVerified} compact />;
      })}
    </div>
  );
}

function TaskCard({
  t,
  status,
  impactVerified,
  onDone,
  onVerify,
  compact,
}: {
  t: TaskT;
  status: string;
  impactVerified?: boolean;
  onDone?: () => void;
  onVerify?: () => void;
  compact?: boolean;
}) {
  const m = stMeta[status as TaskT["status"]] ?? stMeta.pending;
  return (
    <Card className={`mb-2 ${status === "overdue" ? "border-red-400" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px] text-stone-800">{t.title}</b>
        <Badge variant="outline" className={`text-[10px] ${m.c}`}>{m.t}</Badge>
        <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-500">المسؤول: {t.assignee}</Badge>
        <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-500">الموعد: {t.dueLabel}</Badge>
      </div>
      {!compact && (
        <>
          <p className="mt-1 text-[12px] text-stone-500">الإجراء: {t.action}{t.customer ? ` — ${t.customer}` : ""}{t.product ? ` — ${t.product}` : ""}</p>
          <p className="mt-0.5 text-[12px] text-emerald-700">النتيجة المتوقعة: {t.expectedResult}</p>
          {t.decisionTrail && (
            <p className="mt-1 text-[11px] text-stone-400">
              سجل القرار: اقترح {t.decisionTrail.proposedBy} | وافق {t.decisionTrail.approvedBy}
              {t.decisionTrail.executedAt ? ` | نُفذ ${t.decisionTrail.executedAt}` : ""}
              {t.decisionTrail.result ? ` | النتيجة: ${t.decisionTrail.result}` : ""}
            </p>
          )}
          {status !== "done" && status !== "awaiting_impact" && onDone && (
            <Button size="sm" className="mt-2 h-7 bg-emerald-700 hover:bg-emerald-600" onClick={onDone}>
              نُفذ الإجراء
            </Button>
          )}
          {status === "awaiting_impact" && !impactVerified && onVerify && (
            <Button size="sm" variant="outline" className="mt-2 h-7 border-teal-300 text-teal-700" onClick={onVerify}>
              الأثر تحقق — أغلق المهمة
            </Button>
          )}
          {status === "overdue" && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2 h-7 border-red-300 text-red-700"
              onClick={() => toast.error("تصعيد: أُعيد إسناد المهمة مع تذكير — التصعيد الثالث يصل للمالك")}
            >
              صعّد التأخر
            </Button>
          )}
        </>
      )}
      {compact && (
        <p className="mt-1 text-[11px] text-stone-400">
          {t.assignee} — {t.dueLabel}: {t.expectedResult}
        </p>
      )}
    </Card>
  );
}

/** سطر القرار المشترك: مقترح → رأي مالي → حسم المالك → الأثر + % التقدم — المالك يحسم المعلق */
function SharedDecisionRow({ d, isGm }: { d: (typeof sharedDecisions)[number]; isGm: boolean }) {
  const override = useDcb((s) => s.approvalsState[d.id]);
  const decide = useDcb((s) => s.decide);
  const decision: "approved" | "rejected" | "pending" = override
    ? override.decision === "approved"
      ? "approved"
      : "rejected"
    : d.ownerDecision;
  const badge =
    decision === "approved"
      ? { t: "اعتُمد", c: "border-emerald-300 text-emerald-700" }
      : decision === "rejected"
        ? { t: "مرفوض", c: "border-red-300 text-red-700" }
        : { t: "بانتظارك", c: "border-amber-400 text-amber-700" };
  const progressColor = decision === "rejected" ? "#b32d2d" : decision === "approved" ? "#1f7a4d" : "#c98d17";

  return (
    <Card className={`py-3 ${decision === "pending" ? "border-amber-300" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-[13px] leading-5 text-stone-800">{d.title}</b>
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className={`text-[10px] ${d.proposer === "commercial" ? "border-emerald-300 text-emerald-700" : "border-teal-300 text-teal-700"}`}>
            {d.proposerLabel}
          </Badge>
          <Badge variant="outline" className={`text-[10px] ${badge.c}`}>{badge.t}</Badge>
        </div>
      </div>
      <p className="mt-1 text-[12px] leading-5 text-stone-600">
        <b className="text-stone-500">رأي المالي: </b>
        {d.finOpinion}
      </p>
      <p className="mt-0.5 text-[12px] leading-5 text-stone-600">
        <b className="text-stone-500">الأثر بعد التنفيذ: </b>
        <span className={decision === "rejected" ? "text-red-700" : "text-emerald-700"}>{d.impact}</span>
      </p>
      <div className="mt-2">
        <div className="h-2 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, d.progress))}%`, background: progressColor }} />
        </div>
        <p className="mt-1 text-[10.5px] text-stone-400">{d.progress}% من الأثر المتحقق {d.progress >= 100 ? "— مكتمل" : ""}</p>
      </div>
      {isGm && decision === "pending" && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-700" onClick={() => decide(d.id, "approved", d.title)}>
            <Check className="mr-1 h-3.5 w-3.5" /> احسم: اعتمد
          </Button>
          <Button size="sm" variant="outline" className="h-7 border-red-300 text-red-700 hover:bg-red-50" onClick={() => decide(d.id, "rejected", d.title)}>
            <X className="mr-1 h-3.5 w-3.5" /> احسم: ارفض
          </Button>
        </div>
      )}
    </Card>
  );
}
