import type {PermissionKey} from "../dcb/types";
export const destinations:Record<string,[string,PermissionKey[]]>={
  me:["المطلوب مني",[]],"command-room":["غرفة القيادة",["pulse","dashboard"]],cases:["القضايا",["tasks","deviations","approvals","collection","inventory","pricing"]],
  raid:["سجل الحوكمة",[]],
  strategy:["الأهداف والمؤشرات الاستراتيجية",["pulse","dashboard"]],
  "company-map":["خريطة الشركة",["pulse","dashboard"]],
  "plan-kpis":["الميزانية وأهداف المبيعات",["pulse","dashboard"]],
  inventory:["المخزون والتحويلات",["inventory"]],collection:["التحصيل والائتمان",["collection"]],
  deviations:["مركز الانحرافات",["deviations","inventory","collection"]],ask:["اسأل سيزار",["ask"]],
  "field-execution":["متابعة التنفيذ",["tasks"]],offers:["العروض التجارية",["pricing"]],"mind-lab":["مختبر القرارات",["core"]],
  memory:["ذاكرة القرارات",["weekly"]],"weekly-report":["التقرير الأسبوعي",["weekly"]],settings:["إدارة الحسابات",["users_admin"]], "data-center":["مركز استيراد البيانات",["sources_admin"]],rules:["قواعد الاكتشاف",["rules_admin"]]
};
