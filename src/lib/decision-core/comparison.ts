export const alternativeNames: Record<string,string> = {
  stay:"الاستمرار", transfer:"تحويل مخزون", offer:"عرض تجاري",
};
export const comparisonGroups: {title:string;fields:readonly (readonly [string,string,number])[]}[] = [
  {title:"الفترة وخط الأساس", fields:[
    ["horizon_days","أفق المقارنة (يوم)",28],["baseline_units","المبيعات المتوقعة دون تدخل (وحدة)",840],
    ["price","سعر البيع الصافي للوحدة (د.ع)",45000],["unit_cost","الكلفة المتغيرة للوحدة (د.ع)",31000],
    ["recipient_stock","الرصيد المؤهل لدى المستقبِل (وحدة)",1100],["budget","سقف كلفة التدخل (د.ع)",1500000],
  ]},
  {title:"قيود التحويل وفاقد المانح", fields:[
    ["donor_stock","رصيد المانح المؤهل للفترة (وحدة)",900],["donor_demand","طلب المانح في الفترة (وحدة)",980],
    ["donor_margin","هامش المانح لكل وحدة (د.ع)",5000],["transfer_limit","سقف التحويل بعد الحجز (وحدة)",300],
    ["transfer_capacity","سعة الرحلة والاستقبال (وحدة)",300],["arrival_days","اليوم المتوقع للوصول",3],
    ["transfer_fixed","كلفة الرحلة (د.ع)",1500000],["transfer_unit_cost","كلفة نقل الوحدة (د.ع)",0],
    ["transfer_demand","البيع الممكن مع التحويل خلال الفترة، متضمناً الأساس (وحدة)",1068],
  ]},
  {title:"العرض التجاري", fields:[
    ["offer_demand","الطلب المتوقع مع العرض (وحدة)",1008],["discount_pct","الخصم على المبيعات في العرض (%)",10],
    ["offer_gifts","إجمالي وحدات الهدايا",0],["activation","كلفة التفعيل (د.ع)",1000000],
  ]},
] as const;
export const comparisonReferences = [
  ["product","الصنف","عصير"],["donor","الفرع المانح","بغداد"],["receiver","الفرع المستقبِل","البصرة"],
  ["donor_source","مصدر رصيد المانح وطلبه وهامشه","فرضية توضيحية للمانح"],
  ["transport_source","مصدر كلفة النقل","فرضية توضيحية للنقل"],
] as const;
export const comparisonExample = Object.fromEntries([
  ...comparisonGroups.flatMap(group=>group.fields.map(([key,,value])=>[key,value])),
  ...comparisonReferences.map(([key,,value])=>[key,value]),
]);
