"use client";
// الشاشة 17: قواعد الانحرافات — محرك التصنيف: كل قاعدة ظاهرة، عتبة قابلة للضبط، وإعادة تصنيف حية
import { useMemo, useState } from "react";
import { deviations, fmt } from "@/lib/dcb/data";
import { useDcb } from "@/lib/dcb/store";
import { conditionText, daysUntil, effectLabel, effectText, evaluateAll, kindMeta, metricMeta, tempStatus, todayISO, typeScopeLabel } from "@/lib/dcb/rules";
import { Card, ScreenHeader, sevDot, sevText } from "@/components/dcb/bits";
import { ChartCard, StackedBar } from "@/components/dcb/charts";
import type { DeviationMetric, DeviationRule, DeviationType, Severity, TempRule, TempRuleEffect, TempRuleKind } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ArrowDownUp, CalendarClock, CalendarDays, Eye, Gauge, Lock, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const sevChip: Record<Severity, string> = {
  red: "border-red-300 bg-red-50 text-red-700",
  yellow: "border-amber-300 bg-amber-50 text-amber-900",
  green: "border-emerald-300 bg-emerald-50 text-emerald-700",
};

const severityOptions: { v: Severity; l: string }[] = [
  { v: "red", l: "أحمر — يحترق" },
  { v: "yellow", l: "أصفر — مراقبة" },
  { v: "green", l: "أخضر — قائمة فقط" },
];

const typeOptions: { v: DeviationRule["appliesTo"]; l: string }[] = (
  ["any", "sales", "collection", "visit", "coverage", "margin", "expiry", "returns"] as const
).map((v) => ({ v, l: typeScopeLabel[v] }));

const fmtDate = (s: string) => s.split("-").reverse().join("/");

const effectOptions: { v: TempRuleEffect; l: string }[] = [
  { v: "suspend_rules", l: "تعليق قواعد دائمة محددة" },
  { v: "downgrade_red", l: "تهدير الأحمر إلى أصفر خلال المدة" },
  { v: "freeze_escalation", l: "تجميد التصعيد الآلي للمالك" },
];

const kindOptions: { v: TempRuleKind; l: string }[] = [
  { v: "occasion", l: "مناسبة" },
  { v: "emergency", l: "طوارئ" },
  { v: "justification", l: "تبرير" },
];

export function RulesScreen() {
  const { rules, addRule, toggleRule, updateRule, removeRule, resetRules, tempRules, addTempRule, toggleTempRule, endTempRuleNow, removeTempRule } = useDcb();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editThreshold, setEditThreshold] = useState("");

  // إعادة التصنيف الحية — تُحسب من القواعد المفعّلة والاستثناءات النشطة الآن
  const evaluated = useMemo(() => evaluateAll(deviations, rules, tempRules), [rules, tempRules]);
  const changed = evaluated.filter(({ d, ev }) => ev.severity !== d.severity);
  const activeCount = rules.filter((r) => r.enabled).length;

  // نموذج إضافة قاعدة
  const [fName, setFName] = useState("");
  const [fMetric, setFMetric] = useState<DeviationMetric>("loss_iqd");
  const [fCmp, setFCmp] = useState<DeviationRule["comparator"]>(">");
  const [fThreshold, setFThreshold] = useState("");
  const [fSeverity, setFSeverity] = useState<Severity>("yellow");
  const [fScope, setFScope] = useState<DeviationRule["appliesTo"]>("any");
  const [fEsc, setFEsc] = useState("");

  const addNew = () => {
    const th = Number(fThreshold);
    if (!fName.trim()) return toast.error("اكتب اسم القاعدة");
    if (fThreshold === "" || Number.isNaN(th)) return toast.error("اكتب عتبة رقمية صحيحة");
    const esc = fEsc === "" ? undefined : Number(fEsc);
    addRule({
      id: `RULE-${100 + rules.length}`,
      name: fName.trim(),
      metric: fMetric,
      comparator: fCmp,
      threshold: th,
      severity: fSeverity,
      appliesTo: fScope,
      escalationDays: esc,
      source: "قاعدة يدوية — مدير التطبيق",
      enabled: true,
    });
    setShowForm(false);
    setFName("");
    setFThreshold("");
    setFEsc("");
  };

  const saveThreshold = (r: DeviationRule) => {
    const th = Number(editThreshold);
    if (editThreshold === "" || Number.isNaN(th)) return toast.error("عتبة رقمية غير صحيحة");
    updateRule(r.id, { threshold: th }, r.name);
    setEditingId(null);
  };

  // نموذج إضافة استثناء مؤقت — مناسبة / طوارئ / تبرير
  const [showTempForm, setShowTempForm] = useState(false);
  const [tName, setTName] = useState("");
  const [tKind, setTKind] = useState<TempRuleKind>("emergency");
  const [tReason, setTReason] = useState("");
  const [tEffect, setTEffect] = useState<TempRuleEffect>("freeze_escalation");
  const [tScope, setTScope] = useState<DeviationRule["appliesTo"]>("any");
  const [tStart, setTStart] = useState("");
  const [tEnd, setTEnd] = useState("");
  const [tRuleIds, setTRuleIds] = useState<string[]>([]);

  const addNewTemp = () => {
    if (!tName.trim()) return toast.error("اكتب اسم الاستثناء");
    if (!tReason.trim()) return toast.error("التبرير أساس الاستثناء — اكتب ماذا حدث ولماذا خارج السيطرة");
    if (!tStart || !tEnd) return toast.error("حدّد تاريخ البداية والنهاية — الاستثناء بلا مدة لا يُقبل");
    if (tEnd < tStart) return toast.error("تاريخ النهاية يجب أن يكون بعد تاريخ البداية");
    if (tEffect === "suspend_rules" && tRuleIds.length === 0)
      return toast.error("اختر قاعدة واحدة على الأقل لتعليقها خلال المدة");
    const t: TempRule = {
      id: `TEMP-${100 + tempRules.length}`,
      name: tName.trim(),
      kind: tKind,
      reason: tReason.trim(),
      startDate: tStart,
      endDate: tEnd,
      effect: tEffect,
      ruleIds: tEffect === "suspend_rules" ? tRuleIds : undefined,
      scope: tScope,
      createdBy: "مدير التطبيق",
      createdAt: todayISO(),
      enabled: true,
    };
    addTempRule(t);
    setShowTempForm(false);
    setTName("");
    setTReason("");
    setTStart("");
    setTEnd("");
    setTRuleIds([]);
  };

  const today = todayISO();
  const stActive = tempRules.filter((t) => t.enabled && tempStatus(t, today) === "active").length;
  const stUpcoming = tempRules.filter((t) => t.enabled && tempStatus(t, today) === "upcoming").length;
  const stEnded = tempRules.filter((t) => !t.enabled || tempStatus(t, today) === "expired").length;

  return (
    <div>
      <ScreenHeader
        title="قواعد الانحرافات — محرك التصنيف"
        purpose="كل تصنيف أحمر أو أصفر يخرج من قاعدة ظاهرة بعتبة قابلة للضبط — لا رقم مدفون في الكود. غيّر قاعدة والانحرافات تُعاد تصفيتها فوراً."
        count={`${activeCount} مفعّلة من ${rules.length}`}
      />

      {/* ملخص المحرك */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-center">
          <div className="text-xl font-extrabold tabular-nums text-red-700">
            {rules.filter((r) => r.enabled && r.severity === "red").length}
          </div>
          <div className="text-[11px] text-red-600">قواعد حمراء مفعّلة</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-center">
          <div className="text-xl font-extrabold tabular-nums text-amber-700">
            {rules.filter((r) => r.enabled && r.severity === "yellow").length}
          </div>
          <div className="text-[11px] text-amber-700">قواعد صفراء مفعّلة</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-center">
          <div className="text-xl font-extrabold tabular-nums text-emerald-700">{changed.length}</div>
          <div className="text-[11px] text-emerald-700">انحرافات غيّر تصنيفها الآن</div>
        </div>
      </div>

      <ChartCard title="تركيب المحرك — حالة القواعد والاستثناءات الآن" hint="مشتق آلياً من إعداداتك الحية">
        <StackedBar
          slices={[
            { label: "قواعد مفعّلة", value: activeCount, color: "#2b7a50" },
            { label: "قواعد موقوفة", value: rules.length - activeCount, color: "#6f7a89" },
            {
              label: "استثناءات نشطة",
              value: tempRules.filter((t) => t.enabled && tempStatus(t) === "active").length,
              color: "#7c5cd6",
            },
            {
              label: "استثناءات قادمة",
              value: tempRules.filter((t) => t.enabled && tempStatus(t) === "upcoming").length,
              color: "#1e5a7a",
            },
          ].filter((s) => s.value > 0)}
        />
      </ChartCard>

      <div className="mb-2 flex gap-2">
        <Button
          size="sm"
          className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={() => setShowForm((v) => !v)}
        >
          <Plus className="me-1 h-4 w-4" /> قاعدة جديدة
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 border-stone-300 text-stone-600"
          onClick={resetRules}
        >
          <RotateCcw className="me-1 h-3.5 w-3.5" /> إعادة للافتراضية
        </Button>
      </div>

      {/* نموذج إضافة قاعدة */}
      {showForm && (
        <Card className="mb-3 border-emerald-300 bg-emerald-50/40">
          <div className="text-[12px] font-bold text-stone-700">قاعدة جديدة — املأ الشرط والتصنيف الناتج:</div>
          <div className="mt-2 space-y-2">
            <input
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="اسم القاعدة (مثال: فجوة زيارات نهاية الأسبوع)"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[12px] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] text-stone-400">القياس</span>
                <select
                  value={fMetric}
                  onChange={(e) => setFMetric(e.target.value as DeviationMetric)}
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                >
                  {(Object.keys(metricMeta) as DeviationMetric[]).map((m) => (
                    <option key={m} value={m}>{metricMeta[m].label}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-400">المقارنة</span>
                <select
                  value={fCmp}
                  onChange={(e) => setFCmp(e.target.value as DeviationRule["comparator"])}
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                >
                  <option value=">">أكبر من</option>
                  <option value=">=">يساوي أو أكبر من</option>
                  <option value="<">أصغر من</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-400">العتبة ({metricMeta[fMetric].unit === "iqd" ? "د.ع" : metricMeta[fMetric].unit === "pct" ? "%" : metricMeta[fMetric].unit === "days" ? "يوم" : metricMeta[fMetric].unit === "count" ? "عدد" : "نعم/لا"})</span>
                <input
                  value={fThreshold}
                  onChange={(e) => setFThreshold(e.target.value)}
                  inputMode="numeric"
                  placeholder={fMetric === "loss_iqd" ? "2000000" : fMetric === "drop_pct" ? "20" : "30"}
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] tabular-nums focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-400">التصنيف الناتج</span>
                <select
                  value={fSeverity}
                  onChange={(e) => setFSeverity(e.target.value as Severity)}
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                >
                  {severityOptions.map((o) => (
                    <option key={o.v} value={o.v}>{o.l}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-400">ينطبق على</span>
                <select
                  value={fScope}
                  onChange={(e) => setFScope(e.target.value as DeviationRule["appliesTo"])}
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                >
                  {typeOptions.map((o) => (
                    <option key={o.v} value={o.v}>{o.l}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-400">تصعيد آلي بعد (أيام — اختياري)</span>
                <input
                  value={fEsc}
                  onChange={(e) => setFEsc(e.target.value)}
                  inputMode="numeric"
                  placeholder="3"
                  className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] tabular-nums focus:outline-none"
                />
              </label>
            </div>
            <div className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] text-stone-600">
              المعاينة: {fMetric && fThreshold !== "" && !Number.isNaN(Number(fThreshold))
                ? conditionText({ id: "", name: "", metric: fMetric, comparator: fCmp, threshold: Number(fThreshold), severity: fSeverity, appliesTo: fScope, source: "", enabled: true })
                : "أكمل الشرط لرؤية نص القاعدة"}
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="h-8 flex-1 bg-emerald-600 text-white hover:bg-emerald-700" onClick={addNew}>
                أضف القاعدة
              </Button>
              <Button size="sm" variant="outline" className="h-8 border-stone-300 text-stone-600" onClick={() => setShowForm(false)}>
                إلغاء
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* قائمة القواعد */}
      <div className="space-y-2">
        {rules.map((r) => (
          <Card key={r.id} severity={r.enabled ? r.severity : undefined} className={cn("p-3", !r.enabled && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", r.enabled ? sevDot[r.severity] : "bg-stone-300")} />
              <span className="text-[13px] font-bold text-stone-800">{r.name}</span>
              {r.locked && (
                <Badge variant="outline" className="border-stone-300 text-[10px] text-stone-500">
                  <Lock className="me-0.5 inline h-3 w-3" /> ذهبية — لا تُحذف
                </Badge>
              )}
              {!r.enabled && <Badge variant="outline" className="border-stone-300 text-[10px] text-stone-400">موقوفة</Badge>}
              <span className="ms-auto text-[10px] text-stone-400">{r.id}</span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
              <span className={cn("font-semibold tabular-nums", sevText[r.severity])}>
                {conditionText(r)}
              </span>
              <span className="text-stone-400">← يصنّف: {r.severity === "red" ? "أحمر" : r.severity === "yellow" ? "أصفر" : "أخضر"}</span>
              <span className="text-stone-400">النطاق: {typeScopeLabel[r.appliesTo]}</span>
              {r.escalationDays && (
                <span className="text-red-500">تصعيد آلي بعد {r.escalationDays} أيام بلا تحسن</span>
              )}
            </div>

            <div className="mt-1 text-[11px] text-stone-400">
              المصدر: {r.source}
              {r.note && <span> — {r.note}</span>}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                onClick={() => toggleRule(r.id, r.name)}
                aria-pressed={r.enabled}
                className={cn(
                  "flex h-7 items-center gap-1 rounded-full border px-3 text-[11px] font-bold transition-colors",
                  r.enabled
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-stone-300 bg-stone-50 text-stone-500"
                )}
              >
                <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", r.enabled ? "bg-emerald-500" : "bg-stone-400")} />
                {r.enabled ? "مفعّلة — اضغط للإيقاف" : "موقوفة — اضغط للتفعيل"}
              </button>
              <button
                onClick={() => {
                  setEditingId(editingId === r.id ? null : r.id);
                  setEditThreshold(String(r.threshold));
                }}
                className="h-7 rounded-full border border-stone-300 px-3 text-[11px] font-bold text-stone-600 hover:text-stone-800"
              >
                <Gauge className="me-0.5 inline h-3 w-3" /> تعديل العتبة
              </button>
              {!r.locked && (
                <button
                  onClick={() => removeRule(r.id, r.name)}
                  className="h-7 rounded-full border border-red-200 px-3 text-[11px] font-bold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="me-0.5 inline h-3 w-3" /> حذف
                </button>
              )}
            </div>

            {editingId === r.id && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
                <span className="text-[11px] text-stone-500">العتبة الجديدة:</span>
                <input
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  inputMode="numeric"
                  className="w-32 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[12px] tabular-nums focus:outline-none"
                />
                <Button size="sm" className="h-7 bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => saveThreshold(r)}>
                  حفظ وإعادة التصنيف
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-stone-500" onClick={() => setEditingId(null)}>
                  إلغاء
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* القواعد المؤقتة والاستثناءات — مناسبات وطوارئ وتبريرات لها مدة وتاريخ */}
      <div className="mt-5">
        <div className="mb-1 flex items-center gap-2 text-[13px] font-bold text-stone-700">
          <CalendarClock className="h-4 w-4 text-violet-600" />
          القواعد المؤقتة والاستثناءات — مناسبات وطوارئ وتبريرات
        </div>
        <p className="mb-2 text-[11.5px] leading-5 text-stone-500">
          استثناء له مدة معينة وتاريخ بداية ونهاية محددين — يعمل خلال المدة وينطفئ آلياً بعد تاريخ النهاية. التبرير الموثّق أساس كل استثناء — بلا سبب خارج السيطرة لا استثناء.
        </p>

        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-2.5 text-center">
            <div className="text-xl font-extrabold tabular-nums text-violet-700">{stActive}</div>
            <div className="text-[11px] text-violet-600">نشطة الآن — ضمن مدتها</div>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-center">
            <div className="text-xl font-extrabold tabular-nums text-sky-700">{stUpcoming}</div>
            <div className="text-[11px] text-sky-600">قادمة — لم يبدأ تاريخها</div>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-center">
            <div className="text-xl font-extrabold tabular-nums text-stone-500">{stEnded}</div>
            <div className="text-[11px] text-stone-500">منتهية أو موقوفة — لا أثر</div>
          </div>
        </div>

        <div className="mb-2">
          <Button
            size="sm"
            className="h-8 bg-violet-600 text-white hover:bg-violet-700"
            onClick={() => setShowTempForm((v) => !v)}
          >
            <Plus className="me-1 h-4 w-4" /> استثناء جديد
          </Button>
        </div>

        {showTempForm && (
          <Card className="mb-3 border-violet-300 bg-violet-50/40">
            <div className="text-[12px] font-bold text-stone-700">استثناء جديد — النوع والتبرير والمدة والأثر:</div>
            <div className="mt-2 space-y-2">
              <input
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="اسم الاستثناء (مثال: عيد الفطر — توقف سوق متوقع)"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[12px] focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                {kindOptions.map((o) => (
                  <button
                    key={o.v}
                    onClick={() => setTKind(o.v)}
                    aria-pressed={tKind === o.v}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors",
                      tKind === o.v ? kindMeta[o.v].cls : "border-stone-300 bg-white text-stone-500"
                    )}
                  >
                    <span aria-hidden="true" className={cn("me-1 inline-block h-2 w-2 rounded-full align-middle", kindMeta[o.v].dot)} />
                    {o.l}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] text-stone-400">{kindMeta[tKind].hint}</p>
              <textarea
                value={tReason}
                onChange={(e) => setTReason(e.target.value)}
                rows={2}
                placeholder="التبرير الموثّق — ماذا حدث ولماذا خارج السيطرة، وما الدليل الذي يثبته"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[12px] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] text-stone-400">الأثر خلال المدة</span>
                  <select
                    value={tEffect}
                    onChange={(e) => setTEffect(e.target.value as TempRuleEffect)}
                    className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                  >
                    {effectOptions.map((o) => (
                      <option key={o.v} value={o.v}>{o.l}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-stone-400">ينطبق على أنواع الانحرافات</span>
                  <select
                    value={tScope}
                    onChange={(e) => setTScope(e.target.value as DeviationRule["appliesTo"])}
                    className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] focus:outline-none"
                  >
                    {typeOptions.map((o) => (
                      <option key={o.v} value={o.v}>{o.l}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-stone-400">تاريخ البداية</span>
                  <input
                    type="date"
                    value={tStart}
                    onChange={(e) => setTStart(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] tabular-nums focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-stone-400">تاريخ النهاية — ينتفئ آلياً بعده</span>
                  <input
                    type="date"
                    value={tEnd}
                    onChange={(e) => setTEnd(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[12px] tabular-nums focus:outline-none"
                  />
                </label>
              </div>
              {tEffect === "suspend_rules" && (
                <div className="rounded-lg border border-stone-200 bg-white p-2">
                  <div className="text-[10px] text-stone-400">القواعد الدائمة المعلّقة خلال المدة (اختر واحدة على الأقل):</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {rules.map((r) => {
                      const on = tRuleIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          onClick={() =>
                            setTRuleIds(on ? tRuleIds.filter((x) => x !== r.id) : [...tRuleIds, r.id])
                          }
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                            on ? "border-violet-400 bg-violet-50 text-violet-700" : "border-stone-300 text-stone-500"
                          )}
                        >
                          {on ? "✓" : "+"} {r.id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" className="h-8 flex-1 bg-violet-600 text-white hover:bg-violet-700" onClick={addNewTemp}>
                  أضف الاستثناء
                </Button>
                <Button size="sm" variant="outline" className="h-8 border-stone-300 text-stone-600" onClick={() => setShowTempForm(false)}>
                  إلغاء
                </Button>
              </div>
            </div>
          </Card>
        )}

        <div className="space-y-2">
          {tempRules.map((t) => {
            const st = tempStatus(t, today);
            const left = daysUntil(t.endDate, today);
            const startsIn = daysUntil(t.startDate, today);
            return (
              <Card key={t.id} className={cn("p-3", st === "expired" && "opacity-60")}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={cn("text-[10px]", kindMeta[t.kind].cls)}>
                    <span aria-hidden="true" className={cn("me-1 inline-block h-2 w-2 rounded-full", kindMeta[t.kind].dot)} />
                    {kindMeta[t.kind].label}
                  </Badge>
                  <span className="text-[13px] font-bold text-stone-800">{t.name}</span>
                  {st === "active" && t.enabled && (
                    <Badge variant="outline" className="border-emerald-400 text-[10px] text-emerald-700">
                      نشطة الآن — {left === 0 ? "تنتهي اليوم" : `متبقي ${left} يوم`}
                    </Badge>
                  )}
                  {st === "upcoming" && t.enabled && (
                    <Badge variant="outline" className="border-sky-400 text-[10px] text-sky-700">
                      تبدأ بعد {startsIn === 0 ? "الليلة" : `${startsIn} يوم`}
                    </Badge>
                  )}
                  {st === "expired" && (
                    <Badge variant="outline" className="border-stone-300 text-[10px] text-stone-400">
                      منتهية — انطفأت آلياً
                    </Badge>
                  )}
                  {!t.enabled && (
                    <Badge variant="outline" className="border-stone-300 text-[10px] text-stone-400">موقوفة يدوياً</Badge>
                  )}
                  <span className="ms-auto text-[10px] text-stone-400">{t.id}</span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                  <span className="font-semibold text-stone-600">
                    <CalendarDays className="me-0.5 inline h-3.5 w-3.5 text-stone-400" />
                    من {fmtDate(t.startDate)} إلى {fmtDate(t.endDate)}
                  </span>
                  <span className="text-violet-700">الأثر: {effectLabel[t.effect]}</span>
                  <span className="text-stone-400">النطاق: {typeScopeLabel[t.scope]}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-stone-500">
                  {effectText(t)}
                </div>

                <div className="mt-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-stone-400">التبرير الموثّق: </span>
                  <span className="text-[11.5px] leading-5 text-stone-600">{t.reason}</span>
                </div>

                <div className="mt-1 text-[10.5px] text-stone-400">
                  سجّله {t.createdBy} بتاريخ {fmtDate(t.createdAt)}
                  {t.note && <span> — {t.note}</span>}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => toggleTempRule(t.id, t.name)}
                    aria-pressed={t.enabled}
                    className={cn(
                      "flex h-7 items-center gap-1 rounded-full border px-3 text-[11px] font-bold transition-colors",
                      t.enabled
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-stone-300 bg-stone-50 text-stone-500"
                    )}
                  >
                    <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", t.enabled ? "bg-emerald-500" : "bg-stone-400")} />
                    {t.enabled ? "مفعّل — اضغط للإيقاف" : "موقوف — اضغط للتفعيل"}
                  </button>
                  {t.enabled && st !== "expired" && (
                    <button
                      onClick={() => endTempRuleNow(t.id, t.name)}
                      className="flex h-7 items-center gap-1 rounded-full border border-orange-300 px-3 text-[11px] font-bold text-orange-600 hover:bg-orange-50"
                    >
                      <X className="h-3 w-3" /> إنهاء الآن — يعود التصنيف فوراً
                    </button>
                  )}
                  <button
                    onClick={() => removeTempRule(t.id, t.name)}
                    className="h-7 rounded-full border border-red-200 px-3 text-[11px] font-bold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="me-0.5 inline h-3 w-3" /> حذف
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* إعادة التصنيف الحية — برهان أن القواعد هي التي تحسب */}
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-stone-700">
          <ArrowDownUp className="h-4 w-4 text-emerald-600" />
          إعادة التصنيف الحية — الانحرافات الحالية وفق قواعدك الآن
        </div>
        <div className="space-y-1.5">
          {evaluated.map(({ d, ev }) => {
            const isChanged = ev.severity !== d.severity;
            return (
              <div
                key={d.id}
                className={cn(
                  "rounded-lg border bg-white px-3 py-2",
                  isChanged ? "border-emerald-300 bg-emerald-50/40" : "border-stone-200"
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", ev.severity === d.severity ? sevDot[d.severity] : sevDot[ev.severity])} />
                  <span className="text-[12px] font-bold text-stone-700">{d.title}</span>
                  <span className="ms-auto flex items-center gap-1 text-[10px] text-stone-400">
                    <Eye aria-hidden="true" className="h-3 w-3" /> التصنيف الأصلي:
                    <span className={cn("h-1.5 w-1.5 rounded-full", sevDot[d.severity])} />
                    {d.severity === "red" ? "أحمر" : d.severity === "yellow" ? "أصفر" : "أخضر"}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                  <span className={cn("font-semibold", sevText[ev.severity])}>
                    حساب المحرك الآن: {ev.severity === "red" ? "أحمر" : ev.severity === "yellow" ? "أصفر" : "أخضر"}
                  </span>
                  {ev.topRule && (
                    <span className="text-stone-500">
                      بالقاعدة: {ev.topRule.name} — «{conditionText(ev.topRule)}»
                    </span>
                  )}
                  {ev.shouldEscalate && (
                    <Badge variant="outline" className="border-red-400 text-[10px] text-red-700">
                      مؤهل للتصعيد الآلي للمالك
                    </Badge>
                  )}
                  {ev.exceptions?.map((ex) => (
                    <Badge key={ex.id} variant="outline" className={cn("text-[10px]", kindMeta[ex.kind].cls)}>
                      تحت استثناء: {ex.name} — {ex.effect === "suspend_rules" ? "قاعدة معلّقة" : ex.effect === "downgrade_red" ? "أحمر مُهدّر" : "تصعيد مجمّد"}
                    </Badge>
                  ))}
                  {isChanged && (
                    <Badge variant="outline" className="border-emerald-400 text-[10px] text-emerald-700">
                      تغيّر بتعديلك
                    </Badge>
                  )}
                  <span className="text-stone-400">خسارة: {fmt(d.costToDate)} د.ع • يوم {d.daysOpen}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3 text-[11.5px] leading-6 text-stone-500">
        <b className="text-emerald-700">كيف يحسب المحرك: </b>
        لكل انحراف يُقارن قياسه (الخسارة، التراجع، أيام الدين، الصلاحية، الهامش…) بكل قاعدة مفعّلة في نطاقها. القيمة الأشد تفوز:
        أحمر تفوق أصفر تفوق أخضر. أي انحراف أحمر تبقى أيامه المفتوحة ≥ أيام التصعيد يُصعَّد آلياً للمالك بلا قرار وسيط.
        القواعد الذهبية الثلاث (خسارة &gt; 2م • تراجع &gt; 20% • عميل ذهبي مهدد) مثبتة — لا تُحذف، وتعدل عتبتها بحسم المالك.
        <b className="text-violet-700"> والاستثناءات المؤقتة</b> (مناسبة، طوارئ، تبرير) تعمل خلال مدتها المحددة فقط:
        تعليق قواعد محددة أو تهدير الأحمر إلى أصفر أو تجميد التصعيد — ثم تنطفئ آلياً بعد تاريخ نهايتها ويعود التصنيف الدائم فوراً.
      </div>

      {/* قرار الختام — الشاشة لا تنتهي بلا قرار */}
      <ScreenHeader title="قرار الختام" hint="الشاشة لا تنتهي بلا قرار" />
      <Card severity="green">
        <p className="text-[13px] leading-6 text-stone-700">
          المحرك الآن: {activeCount} قاعدة مفعّلة من {rules.length}، و{changed.length} انحرافاً غيّر تصنيفه بتعديلاتك، و{" "}
          {tempRules.filter((t) => t.enabled && tempStatus(t) === "active").length} استثناءً نشطاً. ماذا تفعل بإعداداتك؟
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
            onClick={() => toast.success("ثبّت إعدادات المحرك الحالية — أصبحت مرجع التصنيف اليومي ووُثّقت باسمك في السجل")}
          >
            ثبّت إعدادات المحرك الحالية
          </Button>
          <Button
            variant="outline"
            className="h-9 flex-1 border-stone-300"
            onClick={() => {
              resetRules();
              toast.info("أعدت القواعد الدائمة للافتراضية — الاستثناءات المؤقتة بقيت كما هي حتى تواريخ انتهائها");
            }}
          >
            أعد القواعد للافتراضية
          </Button>
        </div>
      </Card>
    </div>
  );
}
