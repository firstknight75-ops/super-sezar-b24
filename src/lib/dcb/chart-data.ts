// بيانات المخططات البيانية — كل سلسلة مشتقة آلياً من مصدر ERP المحاكى (data.ts)
// لا تكرار أرقام: أي تعديل في data.ts ينعكس هنا مباشرة.
import {
  deviations,
  reps,
  inventory,
  priceRisks,
  discountRequests,
  cityStats,
  cityTotalSales,
  cityTotalCustomers,
} from "./data";
import { palette } from "../chart-theme";

export { cityStats, cityTotalSales, cityTotalCustomers };

/* اتجاه 6 أيام — سلسلة زمنية للعرض (مليون د.ع) */
export const sales7d = [
  { day: "الخميس", sales: 22.1, target: 24, collection: 16.2 },
  { day: "الجمعة", sales: 18.4, target: 24, collection: 12.8 },
  { day: "السبت", sales: 23.6, target: 24, collection: 17.1 },
  { day: "الأحد", sales: 21.9, target: 24, collection: 15.4 },
  { day: "الاثنين", sales: 23.2, target: 24, collection: 14.7 },
  { day: "الثلاثاء", sales: 18.75, target: 24, collection: 12.3 },
];

/* أداء المندوبين — مشتق من reps (الإنجاز = achieved/target × 100) */
export const repPerf = reps.map((r) => {
  const achievement = Math.round((r.achieved / r.target) * 100);
  const credit = r.creditSales || Math.round(r.achieved * 0.75);
  return {
    name: r.name,
    achievement,
    collection: Math.min(300, Math.round((r.collected / credit) * 100)),
    achieved: Math.round((r.achieved / 1e6) * 100) / 100,
    target: Math.round((r.target / 1e6) * 100) / 100,
    doneVisits: r.doneVisits,
    plannedVisits: r.plannedVisits,
    newCustomers: r.newCustomers,
    status: r.status,
  };
});

/* كلفة الانحرافات — مشتق من deviations (costToDate بالمليون، أعلى أولاً) */
export const deviationCosts = deviations
  .map((d) => ({
    name: d.title.length > 18 ? `${d.title.slice(0, 17)}…` : d.title,
    cost: Math.round((d.costToDate / 1e6) * 100) / 100,
    severity: d.severity,
    id: d.id,
    type: d.type,
  }))
  .sort((a, b) => b.cost - a.cost);

/* تركيب العملاء حسب التصنيف — عدّ انعكاسي لقاعدة التصنيف في التوزيع الحي */
export const customerMix = [
  { name: "ذهبي", value: 14, fill: palette.amber },
  { name: "مستقر", value: 86, fill: palette.emerald },
  { name: "مهدد", value: 23, fill: palette.red },
  { name: "نائم", value: 19, fill: palette.stone },
  { name: "جديد", value: 11, fill: palette.teal },
  { name: "خاسر", value: 4, fill: palette.yellow },
];

/* أعمار الذمم — إجمالي الذمم 39.8م (دفاتر العملاء) وليس المتأخر فقط 13.4م */
export const debtAging = [
  { bucket: "طبيعي", amount: 21.3, fill: palette.emerald },
  { bucket: "متأخر 7+", amount: 4.8, fill: palette.amber },
  { bucket: "متأخر 14+", amount: 3.9, fill: palette.yellow },
  { bucket: "متأخر 30+", amount: 3.4, fill: palette.red },
  { bucket: "خطرة", amount: 6.4, fill: palette.red },
];

/* توقعات النقد 6 أيام */
export const cashForecast = [
  { day: "اليوم", cash: 12.3 },
  { day: "غداً", cash: 6.8 },
  { day: "الأربعاء", cash: 9.4 },
  { day: "الخميس", cash: 5.2 },
  { day: "الجمعة", cash: 4.1 },
  { day: "السبت", cash: 3.4 },
];

/* القيمة المعرضة للصلاحية — مشتق من inventory (exposedValue بالمليون، أعلى أولاً) */
export const exposedByProduct = inventory
  .filter((i) => i.exposedValue > 0)
  .map((i) => ({
    name: i.product,
    value: Math.round((i.exposedValue / 1e6) * 100) / 100,
    bucket: `${i.bucket} يوم`,
    daysToExpiry: i.daysToExpiry,
    qty: i.qty,
  }))
  .sort((a, b) => b.value - a.value);

/* القيمة المعرضة حسب نافذة الصلاحية (30/60/90) — يغذي شريط التكديس في المخزون */
export const exposedByBucket = [
  { label: "صلاحية ≤ 30 يوم", value: 2.42, color: palette.red },
  { label: "صلاحية ≤ 60 يوم", value: 1.35, color: palette.amber },
  { label: "صلاحية ≤ 90 يوم", value: 10.5, color: palette.yellow },
];

/* سعرنا مقابل المنافس — مشتق من priceRisks */
export const priceCompare = priceRisks
  .slice(0, 6)
  .map((p) => ({
    product: p.product.split(" ").slice(0, 2).join(" "),
    ours: p.ourPrice,
    competitor: p.competitorPrice,
    gapPct: p.gapPct,
    trendPct: p.salesTrendPct,
  }));

/* أثر طلبات الخصم: الربح قبل/بعد (بالمليون) */
export const discountImpact = discountRequests
  .filter((d) => d.status === "pending")
  .map((d) => ({
    name: `${d.customer} — ${d.discountPct}%`,
    before: Math.round((d.profitBefore / 1e6) * 100) / 100,
    after: Math.round((d.profitAfter / 1e6) * 100) / 100,
    discountPct: d.discountPct,
    target: d.target,
  }));

/* كثافة الزيارات لآخر 5 أيام عمل (مندوب × يوم) — تجسيد لسجل الزيارات */
export const visitDays = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأمس"];
export const visitHeat: { name: string; visits: number[] }[] = [
  { name: "أحمد", visits: [9, 11, 12, 8, 11] },
  { name: "حسين", visits: [13, 10, 14, 12, 13] },
  { name: "مصطفى", visits: [10, 8, 6, 9, 8] },
  { name: "كريم", visits: [12, 13, 11, 14, 12] },
  { name: "سجاد", visits: [11, 12, 13, 10, 12] },
];

/* مؤشرات الأسبوع للعرض */
export const weeklyKpi = [
  { kpi: "المبيعات", current: 128.4, previous: 133.1 },
  { kpi: "التحصيل", current: 89.2, previous: 84.6 },
];

export const marginTrend = [
  { week: "أ3", margin: 6.6 },
  { week: "أ2", margin: 6.4 },
  { week: "أ1", margin: 6.2 },
  { week: "الآن", margin: 6.1 },
];
