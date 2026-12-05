// محرك قواعد الانحرافات — كل تصنيف يخرج من قاعدة ظاهرة وقابلة للضبط، لا رقم مدفون في الكود.
// القاعدة الذهبية: القيمة الأشد تفوز (أحمر > أصفر > أخضر) وأحمر + أيام بلا تحسن = تصعيد آلي.
import type {
  Deviation,
  DeviationMetric,
  DeviationRule,
  Severity,
  TempRule,
  TempRuleEffect,
  TempRuleKind,
  TempRuleStatus,
} from "./types";

export const metricMeta: Record<DeviationMetric, { label: string; unit: "iqd" | "pct" | "days" | "count" | "flag" }> = {
  loss_iqd: { label: "الخسارة التراكمية", unit: "iqd" },
  drop_pct: { label: "تراجع المبيعات", unit: "pct" },
  days_open: { label: "أيام بلا تحسن", unit: "days" },
  margin_pct: { label: "الهامش الفعلي", unit: "pct" },
  expiry_days: { label: "الأيام حتى انتهاء الصلاحية", unit: "days" },
  returns_count: { label: "مرتجعات العميل (30 يوماً)", unit: "count" },
  debt_days: { label: "تأخر الدين", unit: "days" },
  coverage_gap: { label: "محلات بلا زيارة", unit: "count" },
  credit_use_pct: { label: "استخدام سقف الائتمان", unit: "pct" },
  gold_risk: { label: "عميل ذهبي مهدد", unit: "flag" },
};

export const typeScopeLabel: Record<string, string> = {
  any: "كل الأنواع",
  sales: "المبيعات",
  collection: "التحصيل",
  visit: "الزيارات",
  coverage: "التغطية",
  margin: "الهامش",
  expiry: "الصلاحية",
  returns: "المرتجعات",
};

/** تنسيق قيمة القياس بحسب وحدته */
export function fmtMetric(m: DeviationMetric, v: number): string {
  const unit = metricMeta[m].unit;
  if (unit === "iqd") return `${v.toLocaleString("ar-IQ")} د.ع`;
  if (unit === "pct") return `${v}%`;
  if (unit === "flag") return v >= 1 ? "نعم" : "لا";
  return `${v}`;
}

/** نص الشرط كما يُعرض للمستخدم: «الخسارة التراكمية أكبر من 2,000,000 د.ع» */
export function conditionText(r: DeviationRule): string {
  const cmp = r.comparator === ">" ? "أكبر من" : r.comparator === ">=" ? "يساوي أو أكبر من" : "أصغر من";
  return `${metricMeta[r.metric].label} ${cmp} ${fmtMetric(r.metric, r.threshold)}`;
}

const severityRank: Record<Severity, number> = { green: 1, yellow: 2, red: 3 };

function matches(value: number | undefined, r: DeviationRule): boolean {
  if (value === undefined) return false;
  if (r.comparator === ">") return value > r.threshold;
  if (r.comparator === ">=") return value >= r.threshold;
  return value < r.threshold;
}

/* ===== القواعد المؤقتة: مناسبات وطوارئ وتبريرات لها مدة وتاريخ محدد ===== */

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const kindMeta: Record<TempRuleKind, { label: string; cls: string; dot: string; hint: string }> = {
  occasion: {
    label: "مناسبة",
    cls: "border-violet-300 bg-violet-50 text-violet-700",
    dot: "bg-violet-500",
    hint: "مناسبة موسمية أو عيد — متوقعة ومبرّرة مسبقاً",
  },
  emergency: {
    label: "طوارئ",
    cls: "border-orange-300 bg-orange-50 text-orange-700",
    dot: "bg-orange-500",
    hint: "حادث مفاجئ خارج السيطرة — طريق مغلق، أزمة، عامل قوة قاهرة",
  },
  justification: {
    label: "تبرير",
    cls: "border-sky-300 bg-sky-50 text-sky-700",
    dot: "bg-sky-500",
    hint: "تبرير موثّق لحالة معينة — ظرف خارجي يستثني الانحراف من العقاب",
  },
};

export const effectLabel: Record<TempRuleEffect, string> = {
  suspend_rules: "تعليق قواعد دائمة محددة",
  downgrade_red: "تهدير الأحمر إلى أصفر",
  freeze_escalation: "تجميد التصعيد الآلي للمالك",
};

/** حالة الاستثناء الآن مقارنة بتاريخ اليوم */
export function tempStatus(t: TempRule, today: string = todayISO()): TempRuleStatus {
  if (today < t.startDate) return "upcoming";
  if (today > t.endDate) return "expired";
  return "active";
}

export function daysUntil(date: string, today: string = todayISO()): number {
  return Math.round((new Date(date).getTime() - new Date(today).getTime()) / 86400000);
}

export function effectText(t: TempRule): string {
  if (t.effect === "suspend_rules")
    return `تعليق القواعد المستهدفة: ${(t.ruleIds ?? []).join("، ") || "—"}`;
  if (t.effect === "downgrade_red") return "التصنيف الأحمر يهبط مؤقتاً إلى أصفر خلال المدة";
  return "التصعيد الآلي للمالك مجمّد خلال المدة — الانحراف يُتابع بلا تصعيد";
}

export interface EvalResult {
  severity: Severity; // التصنيف الحي الناتج من القواعد المفعّلة
  matched: DeviationRule[]; // كل القواعد التي تحققت على هذا الانحراف
  topRule: DeviationRule | null; // أشد قاعدة تحققت — تُعرض على البطاقة
  shouldEscalate: boolean; // أحمر + أيام بلا تحسن = مؤهل للتصعيد الآلي
  exceptions?: TempRule[]; // الاستثناءات المؤقتة النشطة التي غيّرت الحساب
}

/** حساب تصنيف انحراف واحد وفق مجموعة القواعد الحالية والاستثناءات النشطة */
export function evaluateDeviation(d: Deviation, rules: DeviationRule[], tempRules: TempRule[] = []): EvalResult {
  const today = todayISO();

  // الاستثناءات المؤقتة النشطة في نطاق هذا الانحراف — تعمل خلال مدتها فقط
  const activeEx = tempRules.filter(
    (t) =>
      t.enabled &&
      tempStatus(t, today) === "active" &&
      (t.scope === "any" || t.scope === d.type)
  );

  const m: Partial<Record<DeviationMetric, number>> = { ...(d.metrics ?? {}) };
  // اشتقاق آلي من الحقول الأساسية عند غياب القياس الصريح
  if (m.loss_iqd === undefined) m.loss_iqd = d.costToDate;
  if (m.days_open === undefined) m.days_open = d.daysOpen;

  // قواعد معلّقة بقرار استثناء نشط لا تدخل الحساب خلال مدته
  const suspendedIds = new Set(
    activeEx.filter((e) => e.effect === "suspend_rules").flatMap((e) => e.ruleIds ?? [])
  );
  const effectiveRules = rules.filter((r) => !suspendedIds.has(r.id));

  const matched = effectiveRules.filter(
    (r) =>
      r.enabled &&
      (r.appliesTo === "any" || r.appliesTo === d.type) &&
      matches(m[r.metric], r)
  );

  let severity: Severity = "green";
  for (const r of matched)
    if (severityRank[r.severity] > severityRank[severity]) severity = r.severity;

  // استثناء تبرير نشط: الأحمر يهبط مؤقتاً إلى أصفر — لا عقاب خلال المدة
  if (activeEx.some((e) => e.effect === "downgrade_red") && severity === "red") severity = "yellow";

  const redRule = matched.find((r) => r.severity === "red");
  const hasFreeze = activeEx.some((e) => e.effect === "freeze_escalation");
  const shouldEscalate =
    !!redRule &&
    severity === "red" &&
    !hasFreeze &&
    d.daysOpen >= (redRule.escalationDays ?? 3) &&
    d.status !== "closed";

  const topRule =
    [...matched].sort((a, b) => severityRank[b.severity] - severityRank[a.severity])[0] ?? null;

  return { severity, matched, topRule, shouldEscalate, exceptions: activeEx.length ? activeEx : undefined };
}


/** حساب كل الانحرافات دفعة واحدة — يعاد الحساب فور تغيّر أي قاعدة أو استثناء */
export function evaluateAll(deviations: Deviation[], rules: DeviationRule[], tempRules: TempRule[] = []) {
  return deviations.map((d) => ({ d, ev: evaluateDeviation(d, rules, tempRules) }));
}

/** الاستثناءات المؤقتة الافتراضية — تواريخ محسوبة نسبةً لليوم لتعمل دائماً كعرض حي */
const dOff = (offset: number) => {
  const t = new Date();
  t.setDate(t.getDate() + offset);
  return t.toISOString().slice(0, 10);
};

export const defaultTempRules: TempRule[] = [
  {
    id: "TEMP-001",
    name: "طريق السلطاني مغلق بأمر أمني",
    kind: "emergency",
    reason: "إغلاق مؤقت للطريق الرئيسي بأمر أمني مفاجئ — التسليم والتحصيل متأخر في المنطقة الوسطى. سبب خارج السيطرة بالكامل وموثّق بأمر الجهة الأمنية.",
    startDate: dOff(-2),
    endDate: dOff(5),
    effect: "freeze_escalation",
    scope: "collection",
    createdBy: "المالك",
    createdAt: dOff(-2),
    enabled: true,
    note: "بعد إعادة فتح الطريق يبدأ العد من جديد — لا تُمدّد إلا بحسم المالك",
  },
  {
    id: "TEMP-002",
    name: "تأخر صرف مشاريع حكومية — عميل ذهبي",
    kind: "justification",
    reason: "ماركت الرافدين يعمل بسيولة منخفضة بسبب تأخر الدفعات الحكومية له — ظرف خارج السيطرة. وُثّق اتفاق تسديد جديد بمقررات شهرية موقّعة.",
    startDate: dOff(-9),
    endDate: dOff(21),
    effect: "downgrade_red",
    scope: "collection",
    createdBy: "المالك",
    createdAt: dOff(-9),
    enabled: true,
  },
  {
    id: "TEMP-003",
    name: "رمضان — تغيّر ساعات التوزيع والزيارات",
    kind: "occasion",
    reason: "في رمضان تنخفض زيارات النهار بالتصميم وتتغير ساعات التوزيع — فجوة التغطية لا تُحسب عيباً خلال الشهر الكريم.",
    startDate: dOff(65),
    endDate: dOff(95),
    effect: "suspend_rules",
    ruleIds: ["RULE-010"],
    scope: "coverage",
    createdBy: "المالك",
    createdAt: dOff(-1),
    enabled: true,
  },
];

/** القواعد الافتراضية — الثلاث الذهبية مثبتة (لا تُحذف) والبقية قابلة للتعديل والحذف */
export const defaultDeviationRules: DeviationRule[] = [
  {
    id: "RULE-001",
    name: "القاعدة الذهبية 1: خسارة تتجاوز مليونين",
    metric: "loss_iqd",
    comparator: ">",
    threshold: 2000000,
    severity: "red",
    appliesTo: "any",
    escalationDays: 3,
    source: "ERP — الفواتير والمرتجعات",
    enabled: true,
    locked: true,
    note: "قاعدة ذهبية مثبتة — تعديل العتبة بحسم المالك فقط",
  },
  {
    id: "RULE-002",
    name: "القاعدة الذهبية 2: تراجع مبيعات عميق",
    metric: "drop_pct",
    comparator: ">",
    threshold: 20,
    severity: "red",
    appliesTo: "sales",
    escalationDays: 3,
    source: "ERP — مبيعات الفترة مقابل الفترة المماثلة",
    enabled: true,
    locked: true,
    note: "قاعدة ذهبية مثبتة — تعديل العتبة بحسم المالك فقط",
  },
  {
    id: "RULE-003",
    name: "القاعدة الذهبية 3: عميل ذهبي مهدد",
    metric: "gold_risk",
    comparator: ">=",
    threshold: 1,
    severity: "red",
    appliesTo: "any",
    escalationDays: 3,
    source: "ERP — سلوك الطلب والتحصيل",
    enabled: true,
    locked: true,
    note: "قاعدة ذهبية مثبتة — لا عتبة رقمية لها",
  },
  {
    id: "RULE-004",
    name: "الحزام الأصفر: خسارة متوسطة",
    metric: "loss_iqd",
    comparator: ">=",
    threshold: 500000,
    severity: "yellow",
    appliesTo: "any",
    source: "ERP — الفواتير والمرتجعات",
    enabled: true,
    note: "تظهر أصفر فقط إن لم تتحقق معها قاعدة حمراء",
  },
  {
    id: "RULE-005",
    name: "الحزام الأصفر: تراجع مبيعات معتدل",
    metric: "drop_pct",
    comparator: ">=",
    threshold: 10,
    severity: "yellow",
    appliesTo: "sales",
    source: "ERP — مبيعات الفترة مقابل الفترة المماثلة",
    enabled: true,
    note: "النطاق 10–20% — ما فوق 20% يلتقطه RULE-002",
  },
  {
    id: "RULE-006",
    name: "دين متأخر يتجاوز الشهر",
    metric: "debt_days",
    comparator: ">",
    threshold: 30,
    severity: "red",
    appliesTo: "collection",
    escalationDays: 3,
    source: "ERP — أعمار الديون",
    enabled: true,
  },
  {
    id: "RULE-007",
    name: "صلاحية تقترب من الخطورة",
    metric: "expiry_days",
    comparator: "<",
    threshold: 30,
    severity: "red",
    appliesTo: "expiry",
    escalationDays: 2,
    source: "نظام المخزون — تواريخ انتهاء الدفعات",
    enabled: true,
  },
  {
    id: "RULE-008",
    name: "هامش تحت الحد الأدنى",
    metric: "margin_pct",
    comparator: "<",
    threshold: 5,
    severity: "red",
    appliesTo: "margin",
    escalationDays: 3,
    source: "ERP — هامش الفواتير الفعلي",
    enabled: true,
    note: "الحد 5% قاعدة محرك ثابتة فوق أي صلاحية",
  },
  {
    id: "RULE-009",
    name: "مرتجعات متكررة من عميل",
    metric: "returns_count",
    comparator: ">=",
    threshold: 3,
    severity: "yellow",
    appliesTo: "returns",
    source: "ERP — سجل المرتجعات",
    enabled: true,
  },
  {
    id: "RULE-010",
    name: "فجوة تغطية السوق",
    metric: "coverage_gap",
    comparator: ">=",
    threshold: 10,
    severity: "yellow",
    appliesTo: "coverage",
    source: "نظام المندوبين — خطة الزيارات مقابل الفعلي",
    enabled: true,
  },
  {
    id: "RULE-011",
    name: "ضغط على سقف الائتمان",
    metric: "credit_use_pct",
    comparator: ">",
    threshold: 90,
    severity: "yellow",
    appliesTo: "collection",
    source: "ERP — السقف مقابل الرصيد المستخدم",
    enabled: true,
  },
];
