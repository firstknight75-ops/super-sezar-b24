"use client";
import Link from "next/link";
// الهيكل: اختيار المستخدم + خريطة الشاشات الـ19 حسب المصفوفة + التنقل (جوال أولاً — قائمة جانبية على الحاسوب)
import { useEffect, useState } from "react";
import { useDcb } from "@/lib/dcb/store";
import { endSession } from "./account-session";
import { allowed } from "@/lib/access/policy";
import { roleLabels, company } from "@/lib/dcb/data";
import type { PermissionKey, Role } from "@/lib/dcb/types";
import { PulseScreen } from "@/components/dcb/screens/pulse";
import { ApprovalsScreen, ApprovalsCompact } from "@/components/dcb/screens/approvals";
import { AlertsScreen } from "@/components/dcb/screens/alerts";
import { DashboardScreen } from "@/components/dcb/screens/dashboard";
import { DeviationsScreen } from "@/components/dcb/screens/deviations";
import { RepsScreen } from "@/components/dcb/screens/reps";
import { CustomersScreen } from "@/components/dcb/screens/customers";
import { PricingScreen } from "@/components/dcb/screens/pricing";
import { DecisionCoreScreen } from "@/components/dcb/screens/decision-core";
import type { CoreOperation } from "@/lib/decision-core/examples";
import { InventoryScreen } from "@/components/dcb/screens/inventory";
import { CollectionScreen } from "@/components/dcb/screens/collection";
import { TasksScreen } from "@/components/dcb/screens/tasks";
import { AskScreen } from "@/components/dcb/screens/ask";
import { WeeklyScreen } from "@/components/dcb/screens/weekly";
import { UsersScreen } from "@/components/dcb/screens/users";
import { SourcesScreen } from "@/components/dcb/screens/sources";
import { ReliabilityScreen } from "@/components/dcb/screens/reliability";
import { RulesScreen } from "@/components/dcb/screens/rules";
import { GroupScreen } from "@/components/dcb/screens/group";
import { toast } from "sonner";
import {
  Activity,
  BadgeCheck,
  BellRing,
  Building2,
  CreditCard,
  Database,
  FileText,
  Gauge,
  HeartPulse,
  MessageCircleQuestion,
  Package,
  Percent,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
  ClipboardCheck,
  UserRound,
  UserCog,
  Bell,
  Search,
  X,
  LogOut,
  ListFilter,
  Menu,
  Scale,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScreenFooter } from "@/components/dcb/bits";
import { scale, alertCounts } from "@/lib/dcb/data";

type ScreenId =
  | "pulse"
  | "approvals"
  | "alerts"
  | "dashboard"
  | "deviations"
  | "reps"
  | "customers"
  | "pricing"
  | "inventory"
  | "core"
  | "collection"
  | "tasks"
  | "ask"
  | "weekly"
  | "reliability"
  | "rules"
  | "group"
  | "users"
  | "sources";

type GroupId = "today" | "ops" | "intel" | "sys";
const GROUPS: { id: GroupId; label: string }[] = [
  { id: "today", label: "اليوم" },
  { id: "ops", label: "التشغيل" },
  { id: "intel", label: "التحليل والقرار" },
  { id: "sys", label: "النظام" },
];
const GROUP_OF: Record<ScreenId, GroupId> = {
  pulse: "today", approvals: "today", alerts: "today", tasks: "today",
  dashboard: "ops", deviations: "ops", customers: "ops", reps: "ops", inventory: "ops", pricing: "ops", collection: "ops", group: "ops",
  core: "intel", ask: "intel", weekly: "intel",
  reliability: "sys", rules: "sys", users: "sys", sources: "sys",
};

interface ScreenDef {
  id: ScreenId;
  n: number;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const SCREENS: ScreenDef[] = [
  { id: "pulse", n: 1, label: "نبض الشركة", icon: HeartPulse, roles: ["gm"] },
  { id: "approvals", n: 2, label: "سلة الموافقات", icon: BadgeCheck, roles: ["gm", "commercial", "finance"] },
  { id: "alerts", n: 3, label: "الإنذارات المصعّدة", icon: BellRing, roles: ["gm", "commercial", "finance"] },
  { id: "dashboard", n: 4, label: "لوحة القيادة", icon: Gauge, roles: ["commercial", "finance"] },
  { id: "deviations", n: 5, label: "الانحرافات", icon: Activity, roles: ["gm", "commercial", "finance"] },
  { id: "reps", n: 6, label: "المندوبون والزيارات", icon: Users, roles: ["commercial"] },
  { id: "customers", n: 7, label: "العملاء", icon: Store, roles: ["commercial", "finance"] },
  { id: "pricing", n: 8, label: "الأسعار والعروض", icon: Percent, roles: ["gm", "commercial", "finance"] },
  { id: "inventory", n: 9, label: "المخزون والصلاحية", icon: Package, roles: ["commercial", "finance"] },
  { id: "core", n: 19, label: "مختبر القرارات", icon: SlidersHorizontal, roles: ["gm", "commercial", "finance", "admin"] },
  { id: "collection", n: 10, label: "التحصيل والائتمان", icon: CreditCard, roles: ["gm", "commercial", "finance"] },
  { id: "tasks", n: 11, label: "مركز المهام والقرار", icon: ClipboardCheck, roles: ["gm", "commercial", "finance"] },
  { id: "ask", n: 12, label: "اسأل DCB", icon: MessageCircleQuestion, roles: ["gm", "commercial", "finance"] },
  { id: "weekly", n: 13, label: "التقرير الأسبوعي", icon: FileText, roles: ["gm", "commercial", "finance"] },
  { id: "reliability", n: 14, label: "موثوقية البيانات", icon: ShieldCheck, roles: ["gm", "commercial", "finance", "admin"] },
  { id: "rules", n: 17, label: "قواعد الانحرافات", icon: Scale, roles: ["gm", "admin"] },
  { id: "group", n: 18, label: "العميل الموحد — الأقسام", icon: Building2, roles: ["gm", "finance", "commercial"] },
  { id: "users", n: 15, label: "المستخدمون والصلاحيات", icon: UserCog, roles: ["admin"] },
  { id: "sources", n: 16, label: "مصادر البيانات والتحميل", icon: Database, roles: ["admin"] },
];

const screenPermission = { users: "users_admin", sources: "sources_admin", rules: "rules_admin" } as const;

/** تذييل الشاشات: مكونات كل صفحة + صلاحية الدور عليها — مقاس من النموذج الأولي */
const screenFooterMeta: Record<ScreenId, { items: string[]; perm: string }> = {
  pulse: {
    items: ["5 أرقام فقط", "جملة قرار واحدة بالعربية", "اتجاه 6 أيام", "قرار اليوم بضغطة"],
    perm: "المالك يرى كل شيء — لكن شاشته مصممة لدقيقة: لا تفاصيل، انحرافاً وقراراً فقط.",
  },
  approvals: {
    items: ["سلة موافقات محسوبة", "كلفة/ربح/مدة لكل بطاقة", "عد تنازلي بالسياسة الآلية"],
    perm: "كل دور يرى ما في سلطته فقط: التجاري حتى 7%، المالي 7–12%، المالك فوق 12%.",
  },
  alerts: {
    items: ["إنذارات مصعدّة فقط", "من تصرف وماذا فعل", "المطلوب منك بالتحديد"],
    perm: "الإنذار المالي يظهر للمالي والمالك — الإنذار التجاري للتجاري والمالك.",
  },
  dashboard: {
    items: ["مؤشرات 4-5", "لوحتان صباح/مساء للتجاري", "تدفق 30 يوم وميزانية للمالي", "5 مخاطر نقدية"],
    perm: "التجاري لا يرى التفاصيل النقدية — المالي لا يرى خطط الزيارات ولا نصوص البيع.",
  },
  deviations: {
    items: ["انحراف يحترق مرتب بالكلفة", "سبب مثبت بالربط الآلي", "حل بثلاثة أرقام إلزامية", "تحقق أثر قبل الإغلاق"],
    perm: "التجاري يعتمد حلوله ضمن سلطته — ما يلامس النقد أو الهامش يمر على المالي.",
  },
  reps: {
    items: ["مندوب اليوم", "ترتيب بالأرقام", "خطة زيارات: لماذا أولاً + ماذا تقول", "كاشف الزيارة الوهمية", "تغطية السوق"],
    perm: "التجاري وحده يقرر خطط الزيارات والمرافقة — المالي لا يرى نصوص البيع.",
  },
  customers: {
    items: ["تصنيف آلي بغطاء ظاهر", "قائمة إنقاذ يومية (5 كحد أقصى)", "خطر فقدان % لكل عميل", "خطة جاهزة لكل بطاقة"],
    perm: "التجاري يرى البطاقة الكاملة — المالي يرى نسخة الائتمان فقط (دين، سقف، سلوك دفع).",
  },
  pricing: {
    items: ["جدول الخطر السعري مقابل المنافس", "طلبات خصم محسوبة", "قواعد 7% / 12% وحد هامش 5%", "تقييم العروض + تعلم العروض"],
    perm: "التجاري حتى 7% • المالي 7–12% • المالك فوق 12% — لا هامش تحت 5% إلا بموافقة المالك.",
  },
  core: { items: ["حساب على الخادم", "سيناريو يدوي أو اصطناعي"], perm: "الحساب للقراءة فقط ولا يتصل ببيانات الشركة." },
  inventory: {
    items: ["صلاحية 30/60/90", "قيمة معرضة للخطر", "نقل من راكد إلى يبيع", "كلفة الإتلاف مقابل الاسترداد"],
    perm: "التجاري يقرر النقل لأجل البيع — تقييم الإتلاف والخسارة للمالي.",
  },
  collection: {
    items: ["أعمار ديون لكل عميل", "قواعد 7/14/30 آلية", "سقف ائتمان مستخدم/متبقي", "شيكات مرتجعة", "خطة تحصيل لكل مندوب"],
    perm: "المالي وحده يعتمد تغيير السقف وإعادة البيع الآجل — التجاري يرى ملخص عملائه فقط.",
  },
  tasks: {
    items: ["جدول القرار المشترك (مقترح/رأي مالي/حسم/أثر)", "مهام باسم وموعد", "لا إغلاق بلا تحقق أثر", "سجل قرار كامل"],
    perm: "الجميع يرى مركز القرار: التجاري يقترح، المالي يتحقق، والمالك يحسم الخلافات فوق 12%.",
  },
  ask: {
    items: ["سؤال بالعربية", "جواب بسطر واحد", "3 أرقام إثبات", "توصية تتحول لمهمة"],
    perm: "كل دور يسأل ضمن نطاق بياناته — الجواب لا يخترع أرقاماً: يستشهد بالمصدر.",
  },
  weekly: {
    items: ["ماذا حدث / لماذا / ماذا فعلنا", "طلب واحد أو صفر منك", "أرقام أسبوعية فقط"],
    perm: "تقرير واحد للجميع — كل دور يرى فقراته المرتبطة بصلاحياته.",
  },
  reliability: {
    items: ["نسبة موثوقية موزونة", "تغطية 8 مغذيات", "فجوة كل مغذٍ وما يستلزم لرفعها", "وسم «موثوقية منخفضة» آلياً"],
    perm: "ظاهرة للجميع — لأن قرار مبني على بيانات ضعيفة أخطر من لا قرار.",
  },
  rules: {
    items: ["قاعدة ظاهرة لكل تصنيف", "عتبة قابلة للضبط لكل قاعدة", "تصعيد آلي بالأيام", "إعادة تصنيف حية فوراً"],
    perm: "المالك ومدير التطبيق — القواعد الذهبية الثلاث لا تُحذف، وتعديل عتبتها بحسم المالك.",
  },
  group: {
    items: ["ملف موحد برقم MC يربط أكواد الأقسام", "أي دفعة لأي قسم تظهر لكل الأقسام", "تأخر > 30 يوم عند أي قسم = تجميد الآجل في كل الأقسام", "الفك بسداد القسم المتأخر عنه فقط", "كاشف دوران الديون (لعبة الطرابيش)"],
    perm: "الجميع يرى ما يخص دوره — قرار التجميد الكامل وسياسة النقد فقط للمالك، والتحصيل المشترك للمالي والتجاري معاً.",
  },
  users: {
    items: ["إنشاء حسابات بحزم صلاحيات", "منح/سحب لكل شاشة", "تعطيل/حذف/كلمة مرور", "قواعد ثابتة فوق الصلاحيات"],
    perm: "مدير التطبيق فقط — وحد هامش 5% وتدرج الخصم 7/12% قواعد محرك لا تتأثر بأي صلاحية.",
  },
  sources: {
    items: ["مجلد مشترك مراقب", "رفع بقوالب مع تحقق", "ERP و PowerBI", "تقرير تحكم وفرق > 1% يرفض"],
    perm: "مدير التطبيق فقط — أي ملف لا يجتاز تقرير التحكم لا يدخل النظام إطلاقاً.",
  },
};

export function DcbShell() {
  return <AuthenticatedShell />;
}

function AuthenticatedShell() {
  const { account, role, filters, setFilter, clearFilters } = useDcb();
  const [screen, setScreen] = useState<ScreenId | null>(null);
  const [coreOperation, setCoreOperation] = useState<CoreOperation>("transfer");
  const openCore = (operation: CoreOperation) => { setCoreOperation(operation); setScreen("core"); };
  const myScreens = SCREENS.filter((s) =>
    account && (s.roles.includes(role) || role === "sales") &&
    allowed(account, (s.id in screenPermission ? screenPermission[s.id as keyof typeof screenPermission] : s.id) as PermissionKey)
  );

  // شرائح الفلاتر النشطة — تُحذف بضغطة واحدة
  const activeChips: { k: string; label: string }[] = [];
  if (filters.city !== "الكل") activeChips.push({ k: "city", label: `المدينة: ${filters.city}` });
  if (filters.warehouse !== "الكل") activeChips.push({ k: "warehouse", label: `المخزن: ${filters.warehouse}` });
  if (filters.channel !== "الكل") activeChips.push({ k: "channel", label: `القناة: ${filters.channel}` });
  if (filters.category !== "الكل") activeChips.push({ k: "category", label: `الفئة: ${filters.category}` });
  if (filters.period !== "اليوم") activeChips.push({ k: "period", label: `الفترة: ${filters.period}` });
  if (filters.search) activeChips.push({ k: "search", label: `بحث: ${filters.search}` });

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as string;
      toast.info(`[PowerBI] ${detail}`, {
        description: "في النسخة الحية: يفتح صفحة PowerBI المرتبطة — التطبيق لا يعيد بناء التفاصيل ولا يكررها.",
      });
    };
    window.addEventListener("dcb-powerbi", handler);
    return () => window.removeEventListener("dcb-powerbi", handler);
  }, []);

  if (!account || !myScreens.length) return (
    <main className="mx-auto max-w-xl p-6">
      <p>لا توجد شاشات متاحة لهذا الحساب.</p>
      <Button type="button" onClick={() => void endSession()}>تسجيل الخروج</Button>
    </main>
  );

  const active = myScreens.find((s) => s.id === screen) ?? myScreens[0];
  const groupLabel = GROUPS.find((g) => g.id === GROUP_OF[active.id])?.label;
  const go = (id: ScreenId) => { setScreen(id); if (typeof window !== "undefined") window.scrollTo({ top: 0 }); };

  const renderNav = () => (
    <nav aria-label="الشاشات" className="space-y-5">
      <Link href="/me" className="mb-3 block rounded-lg px-3 py-2 text-sm font-semibold text-stone-500">المطلوب مني</Link>
      {GROUPS.map((g) => {
        const items = myScreens.filter((s) => GROUP_OF[s.id] === g.id);
        if (!items.length) return null;
        return (
          <div key={g.id}>
            <div className={cn("mb-1.5 px-3 text-[12px] font-bold tracking-wide", "text-stone-500")}>{g.label}</div>
            <ul className="space-y-0.5">
              {items.map((s) => {
                const Icon = s.icon;
                const on = active.id === s.id;
                return (
                  <li key={s.id}>
                    <button
                      onClick={() => go(s.id)}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-right text-[14px] transition-colors",
                        on ? "bg-emerald-50 font-semibold text-emerald-700" : "text-stone-800 hover:bg-stone-100"
                      )}
                    >
                      {on && <span className="absolute inset-y-1.5 right-0 w-[3px] rounded-full bg-accent-teal" />}
                      <Icon className={cn("h-[18px] w-[18px] shrink-0", on ? "text-emerald-600" : "opacity-70")} />
                      <span className="truncate">{s.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const notify = () =>
    toast.info(
      role === "commercial"
        ? `${alertCounts.commercial} تنبيهات — التفاصيل في شاشة الإنذارات المصعّدة`
        : role === "finance"
          ? `${alertCounts.finance} تنبيهات — التفاصيل في شاشة الإنذارات المصعّدة`
          : role === "gm"
            ? `${alertCounts.gm} قرارات تنتظرك وحدك — لا يحسمها أحد غيرك`
            : "مغذٍ واحد بعهدة جزئية — يحتاج رفع تغطية",
      { description: "التفاصيل في شاشة الإنذارات المصعّدة." }
    );

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* القائمة الجانبية — حاسوب، وتُخفى على الجوال لصالح قائمة النافذة المنبثقة */}
      <aside className="sticky top-0 hidden h-screen flex-col border-e border-stone-200 bg-white text-stone-800 lg:flex">
        <div className="flex items-center gap-3 border-b border-stone-200 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 ring-1 ring-emerald-300"><Activity className="h-5 w-5 text-accent-teal" /></span>
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold leading-tight">DCB</div>
            <div className="truncate text-[12px] text-stone-500">{company.name.split("—")[0]}</div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">{renderNav()}</div>
        <div className="border-t border-stone-200 p-3">
          <button onClick={() => void endSession()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-right hover:bg-stone-100">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-stone-100 text-stone-800"><UserRound className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold">{roleLabels[role].split(" / ")[0]}</span>
              <span className="block text-[12px] text-stone-500">تسجيل الخروج</span>
            </span>
            <LogOut className="h-4 w-4 text-stone-500" />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* الشريط العلوي */}
        <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-3 sm:px-8">
            {/* قائمة الجوال */}
            <Popover>
              <PopoverTrigger asChild>
                <Button size="icon" variant="ghost" className="h-9 w-9 text-stone-600 lg:hidden" aria-label="قائمة الشاشات">
                  <Menu className="h-[18px] w-[18px]" />
                </Button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="start" className="max-h-[70vh] w-72 overflow-y-auto p-3">
                {renderNav()}
              </PopoverContent>
            </Popover>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] text-stone-400">{groupLabel} · {company.dateLabel}</div>
              <h1 className="truncate text-[16px] font-extrabold leading-tight text-stone-900">{active.label}</h1>
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-9 gap-1.5 border-stone-300 text-stone-600", activeChips.length > 0 && "border-brand-400 bg-brand-50 text-brand-700")}>
                  <ListFilter className="h-4 w-4" />
                  <span>تصفية</span>
                  {activeChips.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">{activeChips.length}</span>}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(92vw,380px)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[14px] font-bold text-stone-800">تصفية كل الشاشات</span>
                  {activeChips.length > 0 && <button onClick={clearFilters} className="text-[13px] font-semibold text-red-600 hover:underline">مسح الكل</button>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FilterSelect label="المدينة" value={filters.city} onChange={(v) => setFilter("city", v)} options={["الكل", ...scale.cities]} />
                  <FilterSelect label="المخزن" value={filters.warehouse} onChange={(v) => setFilter("warehouse", v)} options={["الكل", ...scale.warehousesList]} />
                  <FilterSelect label="القناة" value={filters.channel} onChange={(v) => setFilter("channel", v)} options={["الكل", ...scale.channels]} />
                  <FilterSelect label="الفئة" value={filters.category} onChange={(v) => setFilter("category", v)} options={["الكل", ...scale.categories]} />
                  <div className="col-span-2"><FilterSelect label="الفترة" value={filters.period} onChange={(v) => setFilter("period", v)} options={scale.periods} /></div>
                  <label className="col-span-2 block">
                    <span className="mb-1 block text-[12px] text-stone-500">بحث</span>
                    <div className="flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 focus-within:border-brand-500">
                      <Search className="h-4 w-4 shrink-0 text-stone-400" />
                      <input value={filters.search} onChange={(e) => setFilter("search", e.target.value)} placeholder="منتج / عميل / مدينة" className="min-w-0 flex-1 bg-transparent text-[14px] placeholder:text-stone-400 focus:outline-none" />
                    </div>
                  </label>
                </div>
              </PopoverContent>
            </Popover>

            <Button size="icon" variant="ghost" className="relative h-9 w-9 text-stone-600" aria-label={`الإشعارات — ${alertCounts[role]} جديد`} onClick={notify}>
              <Bell className="h-[18px] w-[18px]" />
              <span aria-hidden="true" className="absolute left-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{alertCounts[role]}</span>
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-stone-600 lg:hidden" aria-label="تسجيل الخروج" onClick={() => void endSession()}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
          {activeChips.length > 0 && (
            <div className="border-t border-stone-100 bg-stone-50/80">
              <div className="mx-auto flex max-w-[1400px] flex-wrap gap-1.5 px-3 py-2 sm:px-8">
                {activeChips.map((ch) => (
                  <button key={ch.k} onClick={() => setFilter(ch.k as never, ch.k === "search" ? "" : "الكل")} className="flex items-center gap-1 rounded-full border border-brand-200 bg-white px-2.5 py-1 text-[12px] font-semibold text-brand-700">
                    {ch.label} <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 pb-10 pt-4 sm:px-8 sm:pt-6">
          {/* المالك في شاشة الأسعار: موافقات فقط — لا شاشة محلل */}
          {role === "gm" && active.id === "pricing" ? (
            <>
              <ScreenHeaderOwn title="الأسعار والعروض — موافقاتك فقط" purpose="خصم > 12% وتغييرات الأسعار الاستراتيجية فقط. الباقي عند التجاري والمالي." />
              <Button type="button" className="my-2" onClick={() => openCore("pricing")}>احسب حساسية السعر</Button>
              <ApprovalsCompact role="gm" />
              <ScreenFooter items={screenFooterMeta.pricing.items} perm={screenFooterMeta.pricing.perm} />
            </>
          ) : active.id === "core" ? (
            <>
              <DecisionCoreScreen key={coreOperation} initial={coreOperation} />
              <ScreenFooter items={screenFooterMeta.core.items} perm={screenFooterMeta.core.perm} />
            </>
          ) : role === "gm" && active.id === "approvals" ? (
            <>
              <ApprovalsScreen role={role} />
              <ScreenFooter items={screenFooterMeta.approvals.items} perm={screenFooterMeta.approvals.perm} />
            </>
          ) : (
            <>
              {renderBody(active.id, role, openCore)}
              <ScreenFooter items={screenFooterMeta[active.id].items} perm={screenFooterMeta[active.id].perm} />
            </>
          )}
          <p className="mt-8 text-center text-[12px] text-stone-400">
            بيانات عرض اصطناعية · {scale.products} منتجاً · {scale.activeShops} نقطة بيع نشطة · {scale.reps} مندوباً · DCB طبقة القرار، ERP مصدر الحقيقة
          </p>
        </main>
      </div>
    </div>
  );
}

function renderBody(id: ScreenId, role: Role, openCore: (operation: CoreOperation) => void) {
  switch (id) {
    case "pulse":
      return <PulseScreen />;
    case "approvals":
      return <ApprovalsScreen role={role} />;
    case "alerts":
      return <AlertsScreen role={role} />;
    case "dashboard":
      return <DashboardScreen role={role} />;
    case "deviations":
      return <DeviationsScreen role={role} />;
    case "reps":
      return <RepsScreen />;
    case "customers":
      return <CustomersScreen role={role} />;
    case "pricing":
      return <PricingScreen role={role} openCore={() => openCore("pricing")} />;
    case "inventory":
      return <InventoryScreen role={role} openCore={openCore} />;
    case "collection":
      return <CollectionScreen role={role} />;
    case "tasks":
      return <TasksScreen role={role} />;
    case "ask":
      return <AskScreen role={role} />;
    case "weekly":
      return <WeeklyScreen role={role} />;
    case "reliability":
      return <ReliabilityScreen />;
    case "rules":
      return <RulesScreen />;
    case "group":
      return <GroupScreen role={role} />;
    case "users":
      return <UsersScreen />;
    case "sources":
      return <SourcesScreen />;
    default:
      return <WeeklyScreen role={role} />;
  }
}

function ScreenHeaderOwn({ title, purpose }: { title: string; purpose: string }) {
  return (
    <header className="mb-3">
      <h2 className="text-lg font-extrabold text-stone-900">{title}</h2>
      <p className="text-[13px] leading-6 text-stone-500">{purpose}</p>
    </header>
  );
}

/** قائمة منسدلة صغيرة لشريط الفلاتر العامة */
function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-stone-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-stone-300 bg-white px-2 text-[14px] text-stone-800 focus:border-brand-500 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
