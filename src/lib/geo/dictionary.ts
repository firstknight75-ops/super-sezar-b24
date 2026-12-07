// قاموس المؤشرات: التسمية والوحدة والمصدر والتحديث والصيغة والمقام المعلن.
// تُعرض هذه القاموس في صفحة «خريطة الشركة» وفي docs/COMPANY_MAP_AR.md.
export interface MetricDef {
  key: string;
  label: string;
  unit: string;
  source: string;
  updated: string;
  formula: string;
  denominator?: string;
}

export const DATA_UPDATED = "2025-12-03 · آخر ترحيل شهري (بيانات عرض اصطناعية)";

export const METRICS: MetricDef[] = [
  { key: "netSales", label: "صافي المبيعات", unit: "د.ع", source: "فواتير المبيعات والمرتجعات — ERP (ترحيل شهري)", updated: DATA_UPDATED, formula: "إجمالي الفواتير − المرتجعات" },
  { key: "returns", label: "المرتجعات", unit: "د.ع", source: "إشعارات المرتجع — ERP", updated: DATA_UPDATED, formula: "مجموع قيمة المرتجعات", denominator: "صافي المبيعات" },
  { key: "target", label: "الهدف", unit: "د.ع", source: "خطة المبيعات الشهرية — الميزانية", updated: DATA_UPDATED, formula: "هدف الفرع × القناة × الفئة" },
  { key: "achievementPct", label: "نسبة تحقيق الهدف", unit: "%", source: "محسوب", updated: DATA_UPDATED, formula: "صافي المبيعات ÷ الهدف × ١٠٠" },
  { key: "contribution", label: "صافي المساهمة", unit: "د.ع", source: "فواتير المبيعات + كلفة البضاعة — ERP", updated: DATA_UPDATED, formula: "صافي المبيعات − كلفة البضاعة المبيعة" },
  { key: "marginPct", label: "هامش المساهمة", unit: "%", source: "محسوب", updated: DATA_UPDATED, formula: "صافي المساهمة ÷ صافي المبيعات × ١٠٠" },
  { key: "creditSales", label: "المبيعات الآجلة", unit: "د.ع", source: "قيود الفواتير — ERP", updated: DATA_UPDATED, formula: "الفواتير غير المسددة عند الترحيل" },
  { key: "collected", label: "المحصّل", unit: "د.ع", source: "سندات القبض — ERP/الخزينة", updated: DATA_UPDATED, formula: "المبالغ المقبوضة خلال الفترة" },
  { key: "collectionPct", label: "نسبة التحصيل", unit: "%", source: "محسوب", updated: DATA_UPDATED, formula: "المحصّل ÷ المبيعات الآجلة × ١٠٠", denominator: "المبيعات الآجلة" },
  { key: "debt", label: "رصيد الذمم", unit: "د.ع", source: "كشف حساب العملاء — ERP", updated: DATA_UPDATED, formula: "مجموع الأرصدة المدينة لنقاط البيع في النطاق" },
  { key: "overdue", label: "المتأخر", unit: "د.ع", source: "كشف أعمار الديون — ERP", updated: DATA_UPDATED, formula: "الذمم المتجاوزة تاريخ الاستحقاق", denominator: "رصيد الذمم" },
  { key: "overduePct", label: "نسبة التأخر", unit: "%", source: "محسوب", updated: DATA_UPDATED, formula: "المتأخر ÷ رصيد الذمم × ١٠٠" },
  { key: "posTotal", label: "إجمالي نقاط البيع", unit: "نقطة", source: "سجل العملاء ونقاط البيع — ERP", updated: DATA_UPDATED, formula: "عدد النقاط المسجّلة مرة واحدة لكل نقطة" },
  { key: "posActive", label: "نقاط البيع النشطة", unit: "نقطة", source: "سجل العملاء + فواتير آخر ٩٠ يوماً", updated: DATA_UPDATED, formula: "النقاط التي لها فاتورة خلال ٩٠ يوماً" },
  { key: "posVisited", label: "نقاط بيع مزارة", unit: "نقطة", source: "سجل الزيارات — تطبيق المندوبين", updated: DATA_UPDATED, formula: "النقاط المزارة خلال فترة الفلتر" },
  { key: "coveragePct", label: "نسبة التغطية", unit: "%", source: "محسوب", updated: DATA_UPDATED, formula: "النقاط المزارة ÷ إجمالي النقاط المسجّلة × ١٠٠", denominator: "كل النقاط المسجّلة في النطاق، المزارة وغير المزارة" },
  { key: "activeReps", label: "المندوبون الفعّالون", unit: "مندوب", source: "سجل المندوبين — الموارد البشرية + الحضور", updated: DATA_UPDATED, formula: "عدد المندوبين الفعّالين مرة واحدة لكل مندوب" },
  { key: "visitsDonePct", label: "إنجاز الزيارات", unit: "%", source: "خطة الزيارات مقابل الزيارات المسجّلة", updated: DATA_UPDATED, formula: "الزيارات المنفذة ÷ المخططة × ١٠٠" },
  { key: "onTimePct", label: "التسليم في الموعد", unit: "%", source: "إشعارات التسليم — العمليات", updated: DATA_UPDATED, formula: "التسليمات في الموعد ÷ إجمالي التسليمات × ١٠٠" },
  { key: "stockValue", label: "قيمة المخزون", unit: "د.ع", source: "أرصدة المخازن — ERP", updated: DATA_UPDATED, formula: "الكمية × كلفة الوحدة لكل مخزن" },
  { key: "nearExpiryValue", label: "مخزون قريب الانتهاء", unit: "د.ع", source: "دفعات المخزون — ERP", updated: DATA_UPDATED, formula: "قيمة الدفعات التي تنتهي خلال ٩٠ يوماً" },
  { key: "gapMillion", label: "فجوة المساهمة", unit: "مليون د.ع", source: "سجل دورة القرار — القضايا المفتوحة", updated: DATA_UPDATED, formula: "الفجوة المسجلة × هامش المساهمة لكل قضية", denominator: "القضايا المفتوحة فقط" },
  { key: "openIssues", label: "قضايا مفتوحة", unit: "قضية", source: "سجل دورة القرار", updated: DATA_UPDATED, formula: "عدّ القضايا غير المغلقة في النطاق" },
];

export const metricDef = (key: string) => METRICS.find((metric) => metric.key === key);

export const LAYER_METRICS: Record<string, string> = {
  sales: "netSales",
  coverage: "coveragePct",
  reps: "activeReps",
  warehouses: "stockValue",
  credit: "overduePct",
  competition: "observedCount",
  issues: "gapMillion",
};
