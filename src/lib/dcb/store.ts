"use client";
import { create } from "zustand";
import { toast } from "sonner";
import type { AppUser, DeviationRule, ImportRun, ImportVerdict, PermissionKey, Role, TempRule } from "./types";
import {
  approvals as seedApprovals,
  discountRequests as seedDiscounts,
  permissionPresets,
  seedUsers,
  tasks as seedTasks,
} from "./data";
import { defaultDeviationRules, defaultTempRules, todayISO } from "./rules";

/** الفلاتر العامة — نطاقها كل الشاشات (مدينة/مخزن/قناة/فترة/بحث) */
export interface DcbFilters {
  city: string;
  warehouse: string;
  channel: string;
  category: string;
  period: string;
  search: string;
}

export const emptyFilters: DcbFilters = {
  city: "الكل",
  warehouse: "الكل",
  channel: "الكل",
  category: "الكل",
  period: "اليوم",
  search: "",
};

interface ApprovalState {
  id: string;
  decision: "approved" | "rejected" | "changed";
}

export type GroupAction = "freeze_all" | "cash_only" | "shared_collection" | "rejected";

interface DcbStore {
  role: Role;
  setRole: (r: Role) => void;
  account: AppUser | null;
  setAccount: (account: AppUser | null) => void;
  approvalsState: Record<string, ApprovalState>;
  tasksState: Record<string, { status: string; impactVerified?: boolean }>;
  discountsState: Record<string, "approved" | "rejected" | "forwarded">;
  filters: DcbFilters;
  setFilter: (k: keyof DcbFilters, v: string) => void;
  clearFilters: () => void;
  conflictDecision: null | "approved" | "rejected" | "postponed";
  resolveConflict: (d: "approved" | "rejected" | "postponed") => void;
  users: AppUser[];
  rules: DeviationRule[];
  tempRules: TempRule[];
  groupActions: Record<string, GroupAction>;
  lastUpload: ImportRun | null;
  importHistory: ImportRun[];
  lastSyncAt: string | null;
  decide: (id: string, decision: ApprovalState["decision"], title: string) => void;
  decideDiscount: (id: string, decision: "approved" | "rejected" | "forwarded", label: string) => void;
  completeTask: (id: string, title: string) => void;
  verifyImpact: (id: string, title: string) => void;
  addUser: (name: string, username: string, role: Role) => void;
  setUserActive: (id: string, title: string) => void;
  togglePermission: (id: string, key: PermissionKey, title: string) => void;
  resetPassword: (id: string, title: string) => void;
  removeUser: (id: string, title: string) => void;
  addRule: (rule: DeviationRule) => void;
  toggleRule: (id: string, title: string) => void;
  updateRule: (id: string, patch: Partial<DeviationRule>, title: string) => void;
  removeRule: (id: string, title: string) => void;
  resetRules: () => void;
  addTempRule: (t: TempRule) => void;
  toggleTempRule: (id: string, title: string) => void;
  endTempRuleNow: (id: string, title: string) => void;
  removeTempRule: (id: string, title: string) => void;
  decideGroup: (id: string, action: GroupAction, title: string) => void;
  runUpload: (run: ImportRun) => void;
  syncNow: (sourceName: string) => void;
  resetAll: () => void;
}

export const useDcb = create<DcbStore>((set) => ({
  role: "gm",
  setRole: (r) => set((state) => state.account ? {} : { role: r }),
  account: null,
  setAccount: (account) => set((state) => {
    const changed = state.account?.id !== account?.id;
    return {
      account, role: account?.role ?? "gm",
      ...(changed ? { filters: emptyFilters, approvalsState: {}, tasksState: {}, discountsState: {}, conflictDecision: null,
        users: seedUsers, groupActions: {}, rules: defaultDeviationRules, tempRules: defaultTempRules, lastUpload: null,
        importHistory: [], lastSyncAt: null } : {}),
    };
  }),
  filters: emptyFilters,
  setFilter: (k, v) => set((s) => ({ filters: { ...s.filters, [k]: v } })),
  clearFilters: () => set({ filters: emptyFilters }),
  conflictDecision: null,
  resolveConflict: (d) => {
    set({ conflictDecision: d });
    if (d === "approved")
      toast.success("حُسم التعارض: اعتُمد الخصم 10% مشروطاً بالدفع الفوري", { description: "يُراجع الأثر بعد 7 أيام — إن لم يغط كلفته يُوقف آلياً." });
    else if (d === "rejected")
      toast.error("حُسم التعارض: رُفض الخصم 10%", { description: "البديل: عرض 2+1 مشروط بالدفع الفوري — يحمي الهامش." });
    else toast("أُجّل التعارض لجلسة مشتركة غداً 09:00", { description: "التجاري والمالي يحضرون حساباً واحداً مشتركاً." });
  },
  approvalsState: {},
  tasksState: {},
  discountsState: {},
  decide: (id, decision, title) => {
    set((s) => ({ approvalsState: { ...s.approvalsState, [id]: { id, decision } } }));
    if (decision === "approved")
      toast.success(`اعتمد: ${title}`, { description: "حُوّلت التوصية إلى مهمة بمسؤول وموعد. النتيجة ستُقاس قبل الإغلاق." });
    else if (decision === "rejected")
      toast.error(`ارفض: ${title}`, { description: "المحرك سيرفع حلّاً بديلاً محسوباً خلال الساعة القادمة." });
    else
      toast("غيّر: أُرسل تعديلك للمسؤول المعني لتقديره", { description: "التعديل يعود لسلتك محسوباً مرة ثانية." });
  },
  decideDiscount: (id, decision, label) => {
    set((s) => ({ discountsState: { ...s.discountsState, [id]: decision } }));
    if (decision === "approved") toast.success(`اعتمد الخصم: ${label}`);
    else if (decision === "rejected") toast.error(`رفض الخصم: ${label}`);
    else toast(`حُوّل للمالي: ${label}`, { description: "الخصم فوق سقفك (7%) — وصل المالي محسوباً." });
  },
  completeTask: (id, title) => {
    set((s) => ({
      tasksState: { ...s.tasksState, [id]: { status: "awaiting_impact", impactVerified: false } },
    }));
    toast.success(`نُفذ: ${title}`, { description: "المهمة لا تُغلق الآن — تُغلق عند تحقق الأثر فقط." });
  },
  verifyImpact: (id, title) => {
    set((s) => ({
      tasksState: { ...s.tasksState, [id]: { status: "done", impactVerified: true } },
    }));
    toast.success(`أُغلقت بتحقق الأثر: ${title}`);
  },
  users: seedUsers,
  rules: defaultDeviationRules,
  tempRules: defaultTempRules,
  groupActions: {},
  lastUpload: null,
  importHistory: [],
  lastSyncAt: null,
  addUser: (name, username, role) => {
    const id = `U-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    set((s) => ({
      users: [
        ...s.users,
        {
          id,
          name,
          username,
          role,
          active: true,
          lastLogin: "لم يسجّل بعد",
          permissions: [...permissionPresets[role]],
          createdAt: new Date().toISOString().slice(0, 10),
        },
      ],
    }));
    toast.success(`أُنشئ الحساب: ${name}`, {
      description: `الدور: ${role === "gm" ? "مدير عام" : role === "commercial" ? "تجاري" : role === "finance" ? "مالي" : "مدير تطبيق"} — مُنحت حزمة صلاحيات دوره آلياً ويمكن تخصيصها الآن.`,
    });
  },
  setUserActive: (id, title) => {
    set((s) => ({
      users: s.users.map((u) => (u.id === id ? { ...u, active: !u.active } : u)),
    }));
    const now = useDcb.getState().users.find((u) => u.id === id);
    if (now?.active) toast.success(`فُعّل الحساب: ${title}`);
    else toast.error(`عُطّل الحساب: ${title}`, { description: "سُحبت كل صلاحياته فوراً — لن يدخل حتى إعادة التفعيل." });
  },
  togglePermission: (id, key, title) => {
    let granted = false;
    set((s) => ({
      users: s.users.map((u) => {
        if (u.id !== id) return u;
        granted = !u.permissions.includes(key);
        return {
          ...u,
          permissions: granted ? [...u.permissions, key] : u.permissions.filter((k) => k !== key),
        };
      }),
    }));
    toast(granted ? `أُضيفت صلاحية «${title}»` : `سُحبت صلاحية «${title}»`, {
      description: granted ? "تظهر الشاشة في حسابه بعد تحديث الصفحة عنده." : "تختفي الشاشة من حسابه فوراً — التغيير مسجل في سجل الإدارة.",
    });
  },
  resetPassword: (id, title) => {
    toast.success(`أُعيد تعيين كلمة مرور: ${title}`, { description: "رُسل رابط تعيين كلمة مرور جديدة إلى بريد المستخدم — صلاحياته لم تتغير." });
  },
  removeUser: (id, title) => {
    set((s) => ({ users: s.users.filter((u) => u.id !== id) }));
    toast.error(`حُذف الحساب: ${title}`, { description: "بقيت قراراته ومهامه في السجل باسمه — الحذف لا يمس سجل القرار." });
  },
  addRule: (rule) => {
    set((s) => ({ rules: [...s.rules, rule] }));
    toast.success(`أُضيفت قاعدة: ${rule.name}`, { description: "أُعيد تصنيف الانحرافات الحالية فوراً وفق القواعد المفعّلة." });
  },
  toggleRule: (id, title) => {
    let on = false;
    set((s) => ({
      rules: s.rules.map((r) => {
        if (r.id !== id) return r;
        on = !r.enabled;
        return { ...r, enabled: on };
      }),
    }));
    if (on) toast.success(`فُعّلت القاعدة: ${title}`, { description: "الانحرافات المطابقة ستعاد تصفيتها الآن." });
    else toast.error(`أُوقفت القاعدة: ${title}`, { description: "انحرافات كانت تلتقطها وحدها تعود للتصنيف الأخضر (قائمة فقط)." });
  },
  updateRule: (id, patch, title) => {
    set((s) => ({ rules: s.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
    toast.success(`حُدّثت القاعدة: ${title}`, { description: "التصنيف الحي للانحرافات أُعيد حسابه بالعتبة الجديدة." });
  },
  removeRule: (id, title) => {
    const r = useDcb.getState().rules.find((x) => x.id === id);
    if (r?.locked) {
      toast.error(`لا تُحذف: ${title}`, { description: "قاعدة ذهبية مثبتة في النظام — تعديل العتبة فقط بحسم المالك." });
      return;
    }
    set((s) => ({ rules: s.rules.filter((x) => x.id !== id) }));
    toast.error(`حُذفت القاعدة: ${title}`, { description: "ما كانت تلتقطه لن يُصنّف حمراء أو أصفر بعد الآن." });
  },
  resetRules: () => {
    set({ rules: defaultDeviationRules });
    const locked = defaultDeviationRules.filter((r) => r.locked).length;
    toast.success("أُعيدت القواعد للافتراضية", {
      description: `${defaultDeviationRules.length} قاعدة: ${locked} ذهبية مثبتة + ${defaultDeviationRules.length - locked} قابلة للضبط.`,
    });
  },
  addTempRule: (t) => {
    set((s) => ({ tempRules: [...s.tempRules, t] }));
    toast.success(`أُضيف الاستثناء: ${t.name}`, {
      description: "يعمل خلال مدته المحددة فقط — ينعكس على تصنيف الانحرافات فوراً وينطفئ آلياً بعد تاريخ النهاية.",
    });
  },
  toggleTempRule: (id, title) => {
    let on = false;
    set((s) => ({
      tempRules: s.tempRules.map((t) => {
        if (t.id !== id) return t;
        on = !t.enabled;
        return { ...t, enabled: on };
      }),
    }));
    if (on)
      toast.success(`فُعّل الاستثناء: ${title}`, {
        description: "إن كان ضمن مدته الحالية ينعكس أثره على التصنيف فوراً.",
      });
    else
      toast.error(`أُوقف الاستثناء: ${title}`, {
        description: "القواعد الدائمة تعود للعمل على الانحرافات فوراً.",
      });
  },
  endTempRuleNow: (id, title) => {
    const today = todayISO();
    set((s) => ({
      tempRules: s.tempRules.map((t) => (t.id === id ? { ...t, endDate: today } : t)),
    }));
    toast.error(`أُنهي الاستثناء مبكراً: ${title}`, {
      description: "التصنيف الأحمر والأصفر الدائم يعود للعمل فوراً — مدة الاستثناء لا تُمدّد بلا قرار.",
    });
  },
  removeTempRule: (id, title) => {
    set((s) => ({ tempRules: s.tempRules.filter((t) => t.id !== id) }));
    toast.error(`حُذف الاستثناء: ${title}`, {
      description: "انتهى أثره في السجل — التصنيف يُحسب وفق القواعد الدائمة فقط.",
    });
  },
  decideGroup: (id, action, title) => {
    set((s) => ({ groupActions: { ...s.groupActions, [id]: action } }));
    if (action === "freeze_all")
      toast.success(`اعتمدت التجميد الكامل: ${title}`, {
        description: "الآجل مغلق في الأقسام الأربعة فوراً — الفك بسداد القسم المتأخر عنه فقط، لا يقبل سداد قسم آخر بدلاً منه.",
      });
    else if (action === "cash_only")
      toast.success(`اعتمدت سياسة نقد فقط: ${title}`, {
        description: "كل الأقسام تبيع له نقداً فقط 90 يوماً — عودته للآجل بعد سلوك سداد ثابت وشيك ضمان.",
      });
    else if (action === "shared_collection")
      toast.success(`حُوّل لمهمة تحصيل مشترك: ${title}`, {
        description: "مهمة باسم موحد لكل الأقسام — مندوب واحد يجمع ويوزع المبالغ على الديون بالأقدمية.",
      });
    else toast(`أبقيته تحت المراقبة: ${title}`, { description: "الملف الموحد يراقب آلياً — أي تأخر جديد يعيد الحالة للسلطة." });
  },
  runUpload: (run) => {
    set((s) => ({ lastUpload: run, importHistory: [run, ...s.importHistory].slice(0, 10) }));
    if (run.verdict === "rejected")
      toast.error(`رُفض الاستيراد: ${run.fileName}`, { description: `${run.rejectReason} — لا شيء دخل النظام. صحّح الملف وأعد الرفع.` });
    else if (run.verdict === "held")
      toast.warning(`معلّق حتى التصحيح: ${run.fileName}`, { description: `${run.valid} صف مقبول و${run.rejected} في تقرير الأخطاء — لن يدخلا حتى تصحيح الإسناد.` });
    else if (run.rejected > 0)
      toast.success(`قُبل الملف مع رفض جزئي: ${run.fileName}`, { description: `${run.valid} صف مقبول، ${run.rejected} مرفوض — ${run.rejectReason}` });
    else
      toast.success(`قُبل الملف: ${run.fileName}`, { description: `${run.rows} صف — تقرير التحكم سليم. التغذية تحدّثت فوراً.` });
  },
  syncNow: (sourceName) => {
    const at = new Date().toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" });
    set({ lastSyncAt: at });
    toast.success(`بدأت مزامنة فورية: ${sourceName}`, { description: `النتيجة تظهر خلال دقائق — آخر مزامنة ${at}.` });
  },
  resetAll: () => set({ approvalsState: {}, tasksState: {}, discountsState: {}, conflictDecision: null }),
}));

export const verdictMeta: Record<ImportVerdict, { t: string; cls: string }> = {
  accepted: { t: "قُبل الاستيراد", cls: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  rejected: { t: "رُفض الاستيراد — يُطلب مراجعة", cls: "border-red-300 bg-red-50 text-red-800" },
  held: { t: "معلّق — لا يدخل النظام حتى التصحيح", cls: "border-amber-400 bg-amber-50 text-amber-900" },
};

export const approvalDecided = (state: Record<string, ApprovalState>, id: string) => state[id];

export const pendingApprovalIds = (ids: string[], state: Record<string, ApprovalState>) =>
  ids.filter((i) => !state[i]).length;

export { seedApprovals, seedTasks };
