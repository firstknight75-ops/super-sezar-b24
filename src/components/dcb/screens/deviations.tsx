"use client";
// الشاشة 5: الانحرافات — مركز عمل التجاري (وربحية وتحصيل للمالي، ملخص للمالك)
import { useMemo, useState } from "react";
import { deviations, fmt } from "@/lib/dcb/data";
import { deviationCosts } from "@/lib/dcb/chart-data";
import { conditionText, evaluateAll } from "@/lib/dcb/rules";
import { Card, DecisionRow, MoreInPowerBI, ScreenHeader, SolutionMoney, sevDot, sevText, TaskButton } from "@/components/dcb/bits";
import { DeviationCostChart, ChartCard, StackedBar, GaugeRing } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import type { EvalResult } from "@/lib/dcb/rules";
import type { Deviation, Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ShieldCheck, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const typeLabel: Record<Deviation["type"], string> = {
  sales: "مبيعات",
  collection: "تحصيل",
  visit: "زيارة",
  coverage: "تغطية",
  margin: "هامش",
  expiry: "صلاحية",
  returns: "مرتجعات",
};

const statusLabel: Record<Deviation["status"], { t: string; c: string }> = {
  open: { t: "مفتوح", c: "bg-red-50 text-red-700 border-red-300" },
  in_progress: { t: "قيد التنفيذ", c: "bg-amber-50 text-amber-700 border-amber-300" },
  closed: { t: "مغلق (تحقق الأثر)", c: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  escalated: { t: "مصعَّد للمالك", c: "bg-red-100 text-red-800 border-red-400" },
};

export function DeviationsScreen({ role }: { role: Role }) {
  const [typeFilter, setTypeFilter] = useState<"all" | "sales" | "collection">("all");
  const { tasksState, completeTask, verifyImpact, decide, rules, tempRules } = useDcb();

  // التصنيف الحي — يُحسب من قواعد الانحرافات المفعّلة والاستثناءات المؤقتة النشطة (شاشة 17)
  const evaluated = useMemo(() => evaluateAll(deviations, rules, tempRules), [rules, tempRules]);

  // المالك: ملخص فقط. المالي: ربحية وتحصيل فقط. التجاري: كامل.
  const list = evaluated.filter(({ d }) => {
    if (role === "finance") return d.affectsFinance;
    if (typeFilter === "sales") return d.type === "sales";
    if (typeFilter === "collection") return d.type === "collection";
    return true;
  });

  // الأحمر أولاً ثم بالكلفة — الترتيب نفسه يخرج من المحرك
  const sorted = [...list].sort((a, b) => {
    const rank = { red: 0, yellow: 1, green: 2 } as const;
    return rank[a.ev.severity] - rank[b.ev.severity] || b.d.costToDate - a.d.costToDate;
  });
  const top = role === "gm" ? sorted.slice(0, 3) : sorted;
  const rest = list.length - top.length;
  const liveRules = rules.filter((r) => r.enabled);

  return (
    <div>
      <ScreenHeader
        title={role === "finance" ? "الانحرافات — الربحية والتحصيل (نسختك)" : "الانحرافات"}
        purpose={
          role === "gm"
            ? "ملخص أهم الانحرافات بالكلفة — الكامل عند التجاري وPowerBI."
            : role === "finance"
              ? "ما يلمس النقد والهامش والصلاحية — بقيمه المالية."
              : "بطاقة لكل انحراف بحالة حية: السبب مثبت بالربط الآلي، الحل بأرقامه الثلاثة، والإغلاق بتحقق الأثر فقط."
        }
      />

      {role === "commercial" && (
        <div className="mb-2 flex gap-2">
          {([
            ["all", "الكل"],
            ["sales", "مبيعات"],
            ["collection", "تحصيل"],
          ] as const).map(([k, l]) => (
            <Button
              key={k}
              size="sm"
              variant={typeFilter === k ? "default" : "outline"}
              className={typeFilter === k ? "h-7 bg-stone-800 text-white" : "h-7 border-stone-300 text-stone-600"}
              onClick={() => setTypeFilter(k)}
            >
              {l}
            </Button>
          ))}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title="كلفة الانحرافات الحالية — حتى الآن" hint="مليون د.ع — الأحمر تجاوز عتبة الخطورة">
          <DeviationCostChart data={deviationCosts} />
        </ChartCard>
        <ChartCard title="تركيب الانحرافات — عدد ونوع" hint="التصنيف الحي بعد تطبيق الاستثناءات المؤقتة">
          <StackedBar
            slices={[
              {
                label: "أحمر (فاق العتبة)",
                value: evaluated.filter(({ ev }) => ev.severity === "red").length,
                color: "#b0213a",
              },
              {
                label: "أصفر (تحت المراقبة)",
                value: evaluated.filter(({ ev }) => ev.severity === "yellow").length,
                color: "#d4a53a",
              },
              {
                label: "أخضر (ضمن السيطرة)",
                value: evaluated.filter(({ ev }) => ev.severity === "green").length,
                color: "#2b7a50",
              },
            ]}
            height={18}
          />
        </ChartCard>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <ChartCard title="الكلفة حسب النوع" hint="مليون د.ع مجمعة حسب نوع الانحراف">
          <StackedBar
            slices={Object.entries(
              evaluated.reduce<Record<string, number>>((acc, { d }) => {
                acc[typeLabel[d.type]] = (acc[typeLabel[d.type]] ?? 0) + d.costToDate / 1e6;
                return acc;
              }, {})
            )
              .sort((a, b) => b[1] - a[1])
              .map(([label, v], i) => ({
                label,
                value: Math.round(v * 100) / 100,
                color: ["#b0213a", "#9a6a08", "#1e5a7a", "#2b7a50", "#a8832a", "#6f7a89", "#4f4a86"][i % 7],
              }))}
            height={18}
          />
        </ChartCard>
        <ChartCard title="الكلفة المتوقعة إن استمرت أسبوعاً" hint="مليون د.ع — مقارنة الكلفة الحالية بالمتوقعة">
          <StackedBar
            slices={[
              {
                label: "كلفة حتى الآن",
                value: Math.round((evaluated.reduce((s, { d }) => s + d.costToDate, 0) / 1e6) * 100) / 100,
                color: "#b0213a",
              },
              {
                label: "أسبوع إضافي إن استمرت",
                value: Math.round((evaluated.reduce((s, { d }) => s + d.costIfContinues, 0) / 1e6) * 100) / 100,
                color: "#e3b9a3",
              },
            ]}
            height={18}
          />
        </ChartCard>
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3 lg:grid-cols-1">
          <GaugeRing
            value={evaluated.filter(({ ev }) => ev.severity === "green").length}
            target={evaluated.length}
            label="انحرافات ضمن السيطرة"
            color="#2b7a50"
            suffix=""
          />
          <GaugeRing
            value={evaluated.filter(({ ev, d }) => ev.shouldEscalate && d.status !== "closed").length}
            target={Math.max(1, evaluated.length)}
            label="مصعَّدة آلياً للمالك"
            color="#b0213a"
            suffix=""
          />
        </div>
      </div>

      {top.map(({ d, ev }) => (
        <DeviationCard
          key={d.id}
          d={d}
          ev={ev}
          role={role}
          taskStatus={tasksState[d.id]?.status}
          onApply={(solLabel) => {
            decide(`DV-${d.id}`, "approved", `حل ${d.title}: ${solLabel}`);
            completeTask(d.id, d.title);
          }}
          onComplete={() => completeTask(d.id, d.title)}
          onVerify={() => verifyImpact(d.id, d.title)}
        />
      ))}

      {rest > 0 && <MoreInPowerBI n={rest} />}

      {role !== "finance" && (
        <Card className="mt-3 border-stone-300">
          <div className="flex items-center gap-2 text-[12px] font-bold text-stone-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> قواعد التصنيف المفعّلة الآن ({liveRules.length}) — محسوبة حياً
          </div>
          <ul className="mt-1 space-y-0.5 text-[12px] leading-6 text-stone-500">
            {liveRules.slice(0, 5).map((r) => (
              <li key={r.id} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${sevDot[r.severity]}`} />
                <span>
                  {r.name}: <b className={sevText[r.severity]}>{conditionText(r)}</b>
                  {r.escalationDays ? ` — تصعيد بعد ${r.escalationDays} أيام` : ""}
                </span>
              </li>
            ))}
          </ul>
          {liveRules.length > 5 && (
            <p className="mt-1 text-[11px] text-stone-400">+{liveRules.length - 5} قواعد أخرى — الإدارة الكاملة في شاشة 17 «قواعد الانحرافات».</p>
          )}
          <p className="mt-1 text-[11px] leading-5 text-stone-400">كل تغيير في القواعد يُعيد تصنيف هذه القائمة فوراً — لا يوجد رقم تصنيف مدفون في الكود.</p>
        </Card>
      )}
    </div>
  );
}

function DeviationCard({
  d,
  ev,
  role,
  taskStatus,
  onApply,
  onComplete,
  onVerify,
}: {
  d: Deviation;
  ev: EvalResult;
  role: Role;
  taskStatus?: string;
  onApply: (sol: string) => void;
  onComplete: () => void;
  onVerify: () => void;
}) {
  const st = statusLabel[d.status];
  const main = d.solutions[0];
  const alts = d.solutions.slice(1);
  return (
    <Card severity={ev.severity} className="mb-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${sevDot[ev.severity]}`} />
        <h3 className="text-[14px] font-bold text-stone-800">{d.title}</h3>
        <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-500">{typeLabel[d.type]}</Badge>
        <Badge variant="outline" className={`text-[10px] ${st.c}`}>{st.t}</Badge>
        {ev.severity !== d.severity && (
          <Badge variant="outline" className="text-[10px] border-emerald-400 text-emerald-700">
            أعاد المحرك تصنيفها: {ev.severity === "red" ? "أحمر" : ev.severity === "yellow" ? "أصفر" : "أخضر"}
          </Badge>
        )}
        {ev.exceptions?.map((ex) => (
          <Badge
            key={ex.id}
            variant="outline"
            className={cn(
              "text-[10px]",
              ex.kind === "emergency"
                ? "border-orange-300 bg-orange-50 text-orange-700"
                : ex.kind === "justification"
                  ? "border-sky-300 bg-sky-50 text-sky-700"
                  : "border-violet-300 bg-violet-50 text-violet-700"
            )}
          >
            استثناء مؤقت: {ex.name} — ينطفئ آلياً بعد نهاية مدته
          </Badge>
        ))}
        <span className="text-[11px] text-stone-400">اليوم {d.daysOpen}</span>
      </div>

      {ev.topRule && (
        <p className="mt-1 text-[11px] leading-5 text-stone-500">
          مُصنّف آلياً بالقاعدة: <b className="text-stone-600">{ev.topRule.name}</b> — «{conditionText(ev.topRule)}»
          {ev.shouldEscalate && <b className="text-red-600"> — تجاوز مدة التصعيد، مُصعَّد آلياً للمالك</b>}
        </p>
      )}

      <p className="mt-1 text-[12px] leading-6 text-stone-500">{d.description}</p>

      <div className="mt-1 text-[13px] tabular-nums">
        <span className="text-stone-500">الكلفة حتى الآن: </span>
        <b className="text-red-700">{fmt(d.costToDate)}</b>
        <span className="text-stone-400"> د.ع — إن استمر أسبوعاً: </span>
        <b className="text-red-600">{fmt(d.costIfContinues)}</b>
        <span className="text-stone-400"> د.ع</span>
      </div>

      <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
        <div className="text-[11px] font-bold text-stone-600">السبب الجذري (مثبت بالربط الآلي، لا تخمين):</div>
        <p className="text-[12px] leading-6 text-stone-600">{d.rootCause}</p>
        <p className="text-[11px] leading-5 text-stone-400">الدليل: {d.rootCauseProof}</p>
      </div>

      <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
        <div className="text-[11px] font-bold text-emerald-700">الحل الأول (الأرخص والأسرع):</div>
        <p className="text-[13px] font-semibold text-stone-800">{main.label}</p>
        <SolutionMoney cost={main.cost} profit={main.expectedProfit} etaDays={main.etaDays} />
        {role !== "gm" && !taskStatus && (
          <DecisionRow
            onApprove={() => onApply(main.label)}
            onReject={() => toast.error(`ارفض — المحرك سيرفع الحل البديل خلال الساعة`)}
          />
        )}
        {role !== "gm" && taskStatus === "awaiting_impact" && (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[12px]">
            <span className="text-amber-700 font-semibold">نُفذ الإجراء — لا يُغلق حتى تحقق الأثر</span>
            {role === "commercial" && (
              <Button size="sm" variant="outline" className="h-7 border-emerald-300 text-emerald-700" onClick={onVerify}>
                تحقق الأثر وأغلق
              </Button>
            )}
          </div>
        )}
        {alts.length > 0 && (
          <Collapsible className="mt-2">
            <CollapsibleTrigger className="text-[11px] text-stone-500 hover:text-stone-700 flex items-center gap-1">
              <ChevronDown className="h-3.5 w-3.5" /> حلول بديلة محسوبة ({alts.length})
            </CollapsibleTrigger>
            <CollapsibleContent>
              {alts.map((a) => (
                <div key={a.label} className="mt-1 rounded-lg border border-stone-200 bg-stone-50 p-2">
                  <p className="text-[12px] text-stone-700">{a.label}</p>
                  <SolutionMoney cost={a.cost} profit={a.expectedProfit} etaDays={a.etaDays} />
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>

      <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
        <div className="text-[11px] font-bold text-stone-600">السجل — من نفذ ماذا ومتى:</div>
        <ul className="mt-1 space-y-0.5">
          {d.log.map((l, i) => (
            <li key={i} className="text-[12px] leading-5 text-stone-500">
              {l.at} — <b className="text-stone-600">{l.who}</b>: {l.what}
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-2 text-[11px] leading-5 text-stone-400">شرط الإغلاق: {d.impactCheck} — لا يُغلق بتنفيذ الإجراء.</p>
    </Card>
  );
}
