// DCB — طبقة القرار. الأنواع المشتركة.
export type Role = "gm" | "commercial" | "finance" | "sales" | "admin";

export type Severity = "red" | "yellow" | "green";

export type DeviationType =
  | "sales"
  | "collection"
  | "visit"
  | "coverage"
  | "margin"
  | "expiry"
  | "returns";

export type DeviationStatus = "open" | "in_progress" | "closed" | "escalated";

export interface Solution {
  label: string;
  cost: number; // د.ع
  expectedProfit: number; // د.ع (مبيعات متوقعة أو استرداد)
  etaDays: number; // متى تظهر النتيجة
  isAlternate?: boolean;
}

/** القياسات التي تحسب عليها قواعد الانحرافات */
export type DeviationMetric =
  | "loss_iqd" // الخسارة التراكمية د.ع
  | "drop_pct" // تراجع المبيعات %
  | "days_open" // أيام بلا تحسن
  | "margin_pct" // الهامش الفعلي %
  | "expiry_days" // الأيام حتى انتهاء الصلاحية
  | "returns_count" // مرتجعات العميل خلال 30 يوماً
  | "debt_days" // تأخر الدين بالأيام
  | "coverage_gap" // محلات بلا زيارة
  | "credit_use_pct" // استخدام سقف الائتمان %
  | "gold_risk"; // عميل ذهبي مهدد (0/1)

/** قاعدة حساب انحراف: شرط ظاهر قابل للضبط يصنف الانحراف تلقائياً */
export interface DeviationRule {
  id: string;
  name: string;
  metric: DeviationMetric;
  comparator: ">" | ">=" | "<";
  threshold: number;
  severity: Severity; // التصنيف الناتج عند تحقق الشرط
  appliesTo: DeviationType | "any";
  escalationDays?: number; // أحمر + N أيام بلا تحسن = تصعيد آلي للمالك
  source: string; // المغذي المصدري الذي يقيسه
  enabled: boolean;
  locked?: boolean; // قاعدة ذهبية — لا تُحذف، تُعدل عتبتها فقط
  note?: string;
}

export interface Deviation {
  id: string;
  type: DeviationType;
  title: string;
  description: string; // ماذا، أين، متى، كم — في سطرين
  metrics?: Partial<Record<DeviationMetric, number>>; // قياسات محسوبة من المغذيات
  severity: Severity;
  costToDate: number;
  costIfContinues: number; // كلفة أسبوع كامل إن استمر
  daysOpen: number;
  status: DeviationStatus;
  rootCause: string; // مثبت بالربط الآلي
  rootCauseProof: string;
  solutions: Solution[];
  log: { at: string; who: string; what: string }[];
  impactCheck: string; // شرط الإغلاق
  affectsFinance?: boolean;
}

/* ===== الشركات المتخصصة تحت الشركة الأم — الملف الموحد للعميل ===== */

/** الأقسام/الشركات التابعة — كل قسم يعمل منفصلاً وبكود نقاط بيع خاص */
export type DivisionId = "meat" | "dry" | "chilled" | "nonfood";

export interface Division {
  id: DivisionId;
  name: string;
  codePrefix: string; // بادئة كود العميل عند هذا القسم
}

/** وضع العميل عند قسم واحد — الكود مختلف عن كل قسم لكن الملف موحد */
export interface DivisionStanding {
  divisionId: DivisionId;
  code: string; // كود العميل عند هذا القسم
  debt: number;
  daysLate: number;
  lastPaymentDaysAgo: number | null; // آخر دفع لهذا القسم — null = لم يدفع منذ فترة طويلة
}

/** لعبة الطرابيش: يدفع لقسم بينما يبدأ التأخر عند قسم آخر */
export interface RotationEvent {
  at: string;
  paidTo: DivisionId;
  paidAmount: number;
  meanwhileLateAt: DivisionId;
  note: string;
}

/** الملف الموحد للعميل عبر كل الأقسام — الأساس الذي يمنع دوران الديون */
export interface GroupCustomer {
  id: string;
  unifiedId: string; // الرقم الموحد (MC-xxxx) الذي يربط أكواد الأقسام
  name: string;
  region: string;
  standings: DivisionStanding[];
  groupLimit: number; // سقف المجموعة الموحد — ليس سقفاً منفصلاً لكل قسم
  rotations: RotationEvent[];
  riskIndex: number; // 0-100
  riskReason: string;
  proposal: string; // المقترح المحسوب من المحرك
}

/* ===== القواعد المؤقتة والاستثناءات — مناسبات وطوارئ وتبريرات لها مدة وتاريخ ===== */

export type TempRuleKind =
  | "occasion" // مناسبة موسمية أو عيد — متوقعة ومبررة مسبقاً
  | "emergency" // حادث طارئ مفاجئ خارج السيطرة (طريق مغلق، أزمة)
  | "justification"; // تبرير موثّق لحالة معينة (عميل ذهبي بظرف خارجي)

export type TempRuleEffect =
  | "suspend_rules" // تعليق قواعد دائمة محددة خلال المدة
  | "downgrade_red" // تهدير الأحمر إلى أصفر خلال المدة
  | "freeze_escalation"; // تجميد التصعيد الآلي للمالك خلال المدة

export type TempRuleStatus = "upcoming" | "active" | "expired";

/** استثناء له مدة معينة وتاريخ محدد — يعمل خلال المدة وينطفئ آلياً بعد تاريخ النهاية */
export interface TempRule {
  id: string;
  name: string;
  kind: TempRuleKind;
  reason: string; // التبرير الموثّق — ماذا حدث ولماذا خارج السيطرة
  startDate: string; // yyyy-mm-dd
  endDate: string; // yyyy-mm-dd
  effect: TempRuleEffect;
  ruleIds?: string[]; // عند التعليق: معرّفات القواعد الدائمة المستهدفة
  scope: DeviationType | "any";
  createdBy: string;
  createdAt: string;
  enabled: boolean;
  note?: string;
}

export interface ApprovalCard {
  id: string;
  title: string;
  severity: Severity;
  line1: string; // وصف الحالة
  lossToDate: number;
  lossIfWeek: number;
  solution: string;
  cost: number;
  expectedProfit: number;
  resultEta: string;
  owner: string;
  deadlineHoursLeft: number; // موعد نهائي للقرار
  autoPolicy: "approve" | "reject";
  powerbiRef: string;
  needsRole: Role[]; // من يراه في سلتاه
}

export interface EscalatedAlert {
  id: string;
  title: string;
  whatHappened: string;
  lossSoFar: number;
  currentOwner: string;
  actionLog: string[];
  neededFromGm: string;
  neededFromRole: Partial<Record<Role, string>>;
  isFinancial?: boolean; // يظهر للمالي فقط
}

export interface Rep {
  id: string;
  name: string;
  region: string;
  target: number;
  achieved: number;
  plannedVisits: number;
  doneVisits: number;
  collectionTarget: number;
  collected: number;
  newCustomers: number;
  status: Severity;
  below70At2pm: boolean;
  fakeVisitFlag?: string;
  priorityPlan: {
    order: number;
    customer: string;
    reason: string;
    action: string;
    script?: string; // «ماذا تقول له» — نص البيع الجاهز للمندوب
  }[];
  comparison: {
    needsTraining?: boolean;
    needsMotivation?: boolean;
    needsWatch?: boolean;
  };
  creditSales: number;
}

export type CustomerCategory =
  | "gold"
  | "stable"
  | "atrisk"
  | "sleeping"
  | "new"
  | "loser";

export interface Customer {
  id: string;
  name: string;
  region: string;
  category: CustomerCategory;
  categoryRule: string;
  lastOrderDays: number;
  lastVisitDays: number;
  lastCollectionDays: number;
  monthlySales: number;
  debt: number;
  debtDays: number;
  returns: number;
  netProfit: number;
  riskIndex: number; // 0-100
  riskReason: string;
  rescuePlan?: string;
  margin: number; // %
  repeatReturns?: number;
  creditSales: number;
  collected: number;
}

export interface PriceRisk {
  id: string;
  product: string;
  region: string;
  ourPrice: number;
  competitorPrice: number;
  gapPct: number; // فروق مئوية (موجب = نحن أغلى)
  salesTrendPct: number;
  verdict: string;
}

export interface DiscountRequest {
  id: string;
  from: string; // مندوب
  customer: string;
  product: string;
  discountPct: number;
  cost: number;
  profitBefore: number;
  profitAfter: number;
  durationDays: number;
  target: "commercial" | "finance" | "gm";
  status: "pending" | "approved" | "rejected" | "forwarded";
  policyNote?: string;
}

export interface PromotionRecord {
  id: string;
  name: string;
  status: "active" | "ended";
  spent: number;
  earned: number;
  verdict: string;
  decision: "renew" | "stop" | "monitoring";
  successChance?: number; // احتمال النجاح %
  learning?: string; // تعلم العروض: نجح مع من، فشل مع من
}

export interface InventoryItem {
  id: string;
  product: string;
  qty: number;
  daysToExpiry: number;
  daysOfStock: number;
  exposedValue: number; // قيمة معرضة بالدينار
  bucket: 30 | 60 | 90;
  action?: {
    label: string;
    recoverNow: number; // نسترد X
    loseLater: number; // نخسر Y إن أتلفنا
    target: "commercial" | "finance";
  };
  transferSuggestion?: string;
  blockedForSlowCustomers?: boolean;
}

export interface DebtRecord {
  id: string;
  customer: string;
  amount: number;
  bucket: "normal" | "d7" | "d14" | "d30" | "risky";
  daysLate: number;
  isTop10?: boolean;
  autoAction: string;
  limitUsedPct?: number; // نسبة استخدام سقف الائتمان
  limitLeft?: number; // المتبقي من السقف د.ع
}

export interface BouncedCheck {
  id: string;
  customer: string;
  value: number;
  at: string;
  autoAction: string;
}

export interface Task {
  id: string;
  title: string;
  assignee: string;
  role: Role;
  action: string;
  customer?: string;
  product?: string;
  dueLabel: string;
  expectedResult: string;
  status: "pending" | "in_progress" | "done" | "overdue" | "awaiting_impact";
  createdAt: string;
  sourceDeviationId?: string;
  impactVerified?: boolean;
  decisionTrail?: {
    proposedBy: string;
    approvedBy: string;
    executedAt?: string;
    result?: string;
  };
}

export interface AskAnswer {
  id: string;
  q: string;
  askedBy: Role;
  answerLine: string;
  proof: [string, string, string];
  recommendation: string;
  taskId?: string;
}

export interface WeeklyReport {
  whatHappened: { sales: string; collection: string; profitability: string };
  why: string[];
  whatWeDid: { action: string; impact: string }[];
  needFromYou: string | null; // قرار واحد أو صفر
}

export interface Pulse {
  salesToday: number;
  salesTarget: number;
  collectionToday: number;
  collectionDue: number;
  openRedDeviations: number;
  redCost: number;
  lateTasks: number;
  lateTaskOwner: string;
  expectedCashWeek: number;
  sentence: string;
  allClear: boolean;
}

/* ===== الإدارة: المستخدمون والصلاحيات ومصادر البيانات والموثوقية ===== */

/** مفاتيح الصلاحيات — كل مفتاح = شاشة أو نطاق في التطبيق */
export type PermissionKey =
  | "pulse"
  | "approvals"
  | "alerts"
  | "dashboard"
  | "deviations"
  | "reps"
  | "customers"
  | "pricing"
  | "inventory"
  | "collection"
  | "tasks"
  | "ask"
  | "weekly"
  | "reliability"
  | "group"
  | "core"
  | "rules_admin"
  | "users_admin"
  | "accounts_create"
  | "accounts_status"
  | "accounts_password"
  | "accounts_delete"
  | "accounts_permissions"
  | "accounts_visibility"
  | "sources_admin";

export interface AppUser {
  hiddenPages?:string[];
  preferences?:{language:import("@/lib/access/preferences").Language;reduceMotion:boolean};
  licenseFeatures?:string[];
  cities?:string[];
  id: string;
  name: string;
  username: string;
  role: Role;
  active: boolean;
  lastLogin: string;
  permissions: PermissionKey[];
  isCore?: boolean; // حساب أساسي لا يُحذف (المالك والمديرون)
  createdAt: string;
}

export type SourceMethod = "shared_folder" | "upload" | "erp_api" | "powerbi";

export interface DataSource {
  id: string;
  name: string;
  method: SourceMethod;
  status: "connected" | "partial" | "disconnected";
  lastSync: string;
  frequency: string;
  feeds: string; // ماذا يغذّي في التطبيق
  detail: string;
}

export interface SharedFolderFile {
  name: string;
  template: string; // القالب المتوقع
  status: "ok" | "warning" | "error";
  lastFile: string;
  note: string;
}

export interface UploadTemplate {
  id: string;
  name: string;
  fileHint: string;
  columns: string[];
  rule: string; // قاعدة الرفض الآلي
  demoResult: { rows: number; valid: number; rejected: number; rejectReason: string };
}

export interface ReliabilityFeed {
  id: string;
  name: string;
  source: string; // من أين تأتي اليوم
  coverage: number; // نسبة التغطية %
  weight: number; // وزنها في المتوسط العام
  status: "ok" | "partial";
  gap: string; // ما الذي ينقص الآن
  need: string; // ماذا يستلزم لرفع النسبة
  gain: number; // كم ترفع النسبة العامة لو استُكملت
  affects: string; // أي قرارات تتأثر بضعفها
}

/* ===== صادر البيانات: متطلبات الاستيراد وآلية التحقق ===== */

/** مجموعة بيانات مطلوبة من نظام مصدر (مثال: الفواتير من ERP) */
export interface ImportRequirement {
  id: string;
  system: string; // نظام المبيعات / ERP — نظام المخزون — نظام المندوبين — ملفات يدوية
  icon: "sales" | "inventory" | "reps" | "manual";
  group: string; // الفواتير / المرتجعات / التحصيل...
  fields: string[]; // الحقول الإلزامية
  frequency: string; // كل ساعة / يومي / أسبوعي
  note?: string;
}

/** خطأ تكاملي يمنع دخول البيانات حتى التصحيح */
export interface IntegrityError {
  id: string;
  rule: string; // عميل بلا مندوب / منتج بلا سعر / فاتورة بلا عميل
  sample: string; // مثال من الملف
  count: number;
}

/** نتيجة فحص ملف مستورد (تقرير تحكم) */
export interface ControlCheck {
  label: string; // التاريخ / عدد الأسطر / مجموع القيم / مطابقة نظام المبيعات
  fileValue: string;
  systemValue?: string;
  diffPct?: number;
  status: "ok" | "fail" | "warn";
  note?: string;
}

export type ImportVerdict = "accepted" | "rejected" | "held";

/* ===== ميزات النموذج الأولي المقاسة: القرار المشترك، الميزانية، التدفق، الفلاتر ===== */

/** سطر في جدول القرار المشترك: التجاري يقترح • المالي يتحقق • المالك يحسم */
export interface SharedDecision {
  id: string;
  title: string;
  proposer: "commercial" | "finance";
  proposerLabel: string;
  finOpinion: string;
  ownerDecision: "approved" | "rejected" | "pending";
  impact: string; // الأثر بعد التنفيذ
  progress: number; // % من الأثر المتحقق
}

/** صف ميزانية مقابل فعلي لمدينة — مع الهامش المخطط والفعلي */
export interface BudgetRow {
  city: string;
  budget: number;
  actual: number;
  marginPlan: number; // %
  marginNow: number; // %
}

/** أسبوع في توقع التدفق 30 يوماً */
export interface CashflowWeek {
  label: string;
  inflow: number;
  outflow: number;
  deficit?: boolean; // أسبوع فيه عجز متوقع
}

/** سجل تعلم العروض: أين نجح العرض وأين فشل */
export interface OfferLesson {
  lesson: string;
  tone: "green" | "red";
}

export interface ImportRun {
  templateId: string;
  fileName: string;
  at: string;
  rows: number;
  valid: number;
  rejected: number;
  rejectReason: string;
  checks: ControlCheck[];
  integrityErrors: IntegrityError[];
  verdict: ImportVerdict;
}
