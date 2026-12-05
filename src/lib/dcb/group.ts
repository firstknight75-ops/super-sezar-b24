// الملف الموحد للعميل عبر الأقسام — حساب الحالة الموحدة وقاعدة التجميد المشترك وكاشف دوران الديون
// مبدأ حاكم: ERP هو مصدر الحقيقة الموحد (ملف العميل الواحد MC) — DCB لا ينسخ البيانات، يعرض الانحراف والقرار فقط.
import type { Division, DivisionId, DivisionStanding, GroupCustomer, Severity } from "./types";

export const divisions: Division[] = [
  { id: "meat", name: "اللحوم والمجمدات", codePrefix: "LH" },
  { id: "dry", name: "الجافة والمعلبات", codePrefix: "JA" },
  { id: "chilled", name: "المواد المبردة", codePrefix: "MB" },
  { id: "nonfood", name: "غير الغذائية", codePrefix: "GH" },
];

export const divisionName = (id: DivisionId) => divisions.find((d) => d.id === id)?.name ?? id;

export interface GroupTotals {
  totalDebt: number;
  limitUsePct: number;
  worstLate: number; // أسوأ تأخر عند أي قسم
  lateDivision: DivisionId | null; // القسم المتأخر عنه
  freezeDue: boolean; // تحقق شرط التجميد الموحد
  rotations90: number; // دورات الديون المكتشفة (90 يوماً)
  severity: Severity;
  isFrozen: boolean; // مُجمَّد آلياً عبر كل الأقسام
}

/**
 * القاعدة الموحدة (محرك، فوق صلاحية أي قسم):
 * تأخر > 30 يوماً عند أي قسم أو تجاوز سقف المجموعة = تجميد آجل العميل في كل الأقسام آلياً.
 * الفك فقط بسداد القسم المتأخر عنه — لا يُقبل سداد قسم آخر بدلاً منه.
 */
export const FREEZE_LATE_DAYS = 30;

export function groupTotals(gc: GroupCustomer): GroupTotals {
  const totalDebt = gc.standings.reduce((s, x) => s + x.debt, 0);
  const limitUsePct = gc.groupLimit > 0 ? (totalDebt / gc.groupLimit) * 100 : 0;
  const worst = gc.standings.reduce<DivisionStanding | null>(
    (w, x) => (x.daysLate > (w?.daysLate ?? 0) ? x : w),
    null
  );
  const worstLate = worst?.daysLate ?? 0;
  const freezeDue = worstLate > FREEZE_LATE_DAYS || limitUsePct > 100;
  const rotations90 = gc.rotations.length;

  let severity: Severity = "green";
  if (freezeDue || rotations90 >= 2) severity = "red";
  else if (worstLate > 14 || limitUsePct > 85 || rotations90 === 1) severity = "yellow";

  return {
    totalDebt,
    limitUsePct,
    worstLate,
    lateDivision: worst && worstLate > 0 ? worst.divisionId : null,
    freezeDue,
    rotations90,
    severity,
    isFrozen: freezeDue,
  };
}

/** عميل يلعب الدوران: دفع حديث لقسم بينما متأخر عند قسم آخر */
export function isRotating(gc: GroupCustomer, t: GroupTotals): boolean {
  return t.rotations90 >= 1 && t.lateDivision !== null;
}

/** العملاء الموحدون مرتبين: الأحمر أولاً ثم بالخطر ثم بالدين */
export function rankGroup(list: GroupCustomer[]): { gc: GroupCustomer; t: GroupTotals }[] {
  const order = { red: 0, yellow: 1, green: 2 } as const;
  return list
    .map((gc) => ({ gc, t: groupTotals(gc) }))
    .sort(
      (a, b) =>
        order[a.t.severity] - order[b.t.severity] ||
        b.gc.riskIndex - a.gc.riskIndex ||
        b.t.totalDebt - a.t.totalDebt
    );
}

/** قيمة الآجل المحجوب: الديون عند الأقسام التي تحقق لها قاعدة التجميد */
export function blockedCreditValue(list: GroupCustomer[]): number {
  return rankGroup(list)
    .filter(({ t }) => t.isFrozen)
    .reduce((s, { t }) => s + t.totalDebt, 0);
}

/** بذرة العملاء الموحدين — حالات حقيقية من الأنظمة الأربعة مربوطة بالرقم الموحد */
export const groupCustomers: GroupCustomer[] = [
  {
    id: "MC-0047",
    unifiedId: "MC-0047",
    name: "ماركت الرافدين",
    region: "بغداد — الكرادة",
    groupLimit: 8000000,
    riskIndex: 94,
    riskReason:
      "متأخر 34 يوماً عند المبردة، ودفع 1,200,000 للجافة الأسبوع الماضي بدلاً من المبردة — نمط دوران واضح",
    proposal: "تجميد الآجل في الأقسام الأربعة آلياً + خطة سداد أسبوعين للمبردة فقط + تخفيض السقف الموحد 40%",
    rotations: [
      {
        at: "قبل 7 أيام",
        paidTo: "dry",
        paidAmount: 1200000,
        meanwhileLateAt: "chilled",
        note: "دفع للجافة (دينها صفر) بينما تأخر المبردة بلغ 34 يوماً",
      },
    ],
    standings: [
      { divisionId: "chilled", code: "MB-1204", debt: 6400000, daysLate: 34, lastPaymentDaysAgo: null },
      { divisionId: "dry", code: "JA-0871", debt: 0, daysLate: 0, lastPaymentDaysAgo: 7 },
      { divisionId: "meat", code: "LH-0643", debt: 850000, daysLate: 3, lastPaymentDaysAgo: 21 },
    ],
  },
  {
    id: "MC-0109",
    unifiedId: "MC-0109",
    name: "ماركت السلام",
    region: "بغداد — زيونة",
    groupLimit: 4500000,
    riskIndex: 88,
    riskReason: "دوران مكرر: مرتان خلال 90 يوماً — يسدد قسم ويفتح تأخراً جديداً عند قسم آخر",
    proposal: "سياسة نقد فقط في كل الأقسام لمدة 90 يوماً + شيك ضمان لعودة الآجل",
    rotations: [
      {
        at: "قبل 12 يوماً",
        paidTo: "meat",
        paidAmount: 900000,
        meanwhileLateAt: "chilled",
        note: "سدد اللحوم بينما بدأ التأخر عند المبردة",
      },
      {
        at: "قبل 38 يوماً",
        paidTo: "chilled",
        paidAmount: 700000,
        meanwhileLateAt: "dry",
        note: "سدد المبردة بينما بدأ التأخر عند الجافة",
      },
    ],
    standings: [
      { divisionId: "chilled", code: "MB-0332", debt: 2100000, daysLate: 41, lastPaymentDaysAgo: 12 },
      { divisionId: "dry", code: "JA-0225", debt: 1800000, daysLate: 5, lastPaymentDaysAgo: null },
      { divisionId: "meat", code: "LH-0198", debt: 0, daysLate: 0, lastPaymentDaysAgo: 12 },
    ],
  },
  {
    id: "MC-0231",
    unifiedId: "MC-0231",
    name: "محل العزيزية المركزي",
    region: "بغداد — العزيزية",
    groupLimit: 5000000,
    riskIndex: 91,
    riskReason: "متأخر عن قسمين معاً — الأقسام الأخرى كانت ما تزال تورده آجلاً قبل ربط الملف الموحد",
    proposal: "التجميد يظل مفروضاً — لا فك إلا بسداد المبردة واللحوم معاً + مراجعة السقف الموحد",
    rotations: [],
    standings: [
      { divisionId: "meat", code: "LH-0455", debt: 2400000, daysLate: 52, lastPaymentDaysAgo: null },
      { divisionId: "chilled", code: "MB-0890", debt: 1800000, daysLate: 47, lastPaymentDaysAgo: null },
      { divisionId: "nonfood", code: "GH-0121", debt: 0, daysLate: 0, lastPaymentDaysAgo: 30 },
    ],
  },
  {
    id: "MC-0318",
    unifiedId: "MC-0318",
    name: "سوبرماركت الأمل",
    region: "البصرة — العشار",
    groupLimit: 3000000,
    riskIndex: 61,
    riskReason: "تأخر 12 يوماً عند الجافة — الاستخدام 68% من السقف الموحد",
    proposal: "تنبيه مبكر: توريد الآجل يستمر لكن بمتابعة تحصيل هذا الأسبوع قبل بلوغ عتبة 30 يوماً",
    rotations: [],
    standings: [
      { divisionId: "dry", code: "JA-1560", debt: 1650000, daysLate: 12, lastPaymentDaysAgo: 18 },
      { divisionId: "nonfood", code: "GH-0470", debt: 390000, daysLate: 0, lastPaymentDaysAgo: 9 },
    ],
  },
  {
    id: "MC-0442",
    unifiedId: "MC-0442",
    name: "بقالة النور",
    region: "بغداد — الجادرية",
    groupLimit: 1200000,
    riskIndex: 55,
    riskReason: "تأخر 22 يوماً ومرتجعات متكررة — يتحرك نحو عتبة التجميد خلال أيام",
    proposal: "تحصيل عاجل قبل بلوغ 30 يوماً + مراجعة أصناف الطلب (نفس نمط المرتجعات المكتشف)",
    rotations: [],
    standings: [{ divisionId: "dry", code: "JA-1712", debt: 640000, daysLate: 22, lastPaymentDaysAgo: null }],
  },
  {
    id: "MC-0570",
    unifiedId: "MC-0570",
    name: "هايبر زاوية الرسالة",
    region: "بغداد — الرسالة",
    groupLimit: 6000000,
    riskIndex: 22,
    riskReason: "منتظم في كل الأقسام — سداد ضمن المدة ولا دوران",
    proposal: "لا إجراء — مرشح لرفع السقف الموحد 20% حسب سلوك السداد",
    rotations: [],
    standings: [
      { divisionId: "chilled", code: "MB-1611", debt: 700000, daysLate: 0, lastPaymentDaysAgo: 4 },
      { divisionId: "dry", code: "JA-1442", debt: 450000, daysLate: 0, lastPaymentDaysAgo: 6 },
      { divisionId: "meat", code: "LH-1188", debt: 0, daysLate: 0, lastPaymentDaysAgo: 3 },
    ],
  },
];
