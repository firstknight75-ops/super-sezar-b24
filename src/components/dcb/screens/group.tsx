"use client";
// الشاشة 18: العميل الموحد — تنسيق الأقسام ومنع دوران الديون (لعبة الطرابيش)
// الشركات المتخصصة تعمل منفصلة، والعميل له كود مختلف عند كل قسم — هنا يوحد الملف ويجمد الآجل عبر كل الأقسام.
import { useMemo, useState } from "react";
import { fmt } from "@/lib/dcb/data";
import { useDcb } from "@/lib/dcb/store";
import { blockedCreditValue, divisionName, groupCustomers, groupTotals, isRotating, rankGroup, FREEZE_LATE_DAYS } from "@/lib/dcb/group";
import { BigStat, Card, DecisionRow, ScreenHeader, sevDot, sevText } from "@/components/dcb/bits";
import { StackedBar, GaugeRing, ChartCard } from "@/components/dcb/charts";
import type { DivisionStanding, Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeftRight, Building2, KeyRound, Lock, LockOpen, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const lateCls = (d: number) =>
  d > FREEZE_LATE_DAYS ? "text-red-700" : d > 14 ? "text-amber-700" : d > 0 ? "text-stone-600" : "text-emerald-600";

export function GroupScreen({ role }: { role: Role }) {
  const { groupActions, decideGroup } = useDcb();
  const [filter, setFilter] = useState<"risk" | "frozen" | "all">("risk");
  const isGm = role === "gm";

  const ranked = useMemo(() => rankGroup(groupCustomers), []);
  const totalExposure = ranked.reduce((s, { t }) => s + t.totalDebt, 0);
  const frozenCount = ranked.filter(({ t }) => t.isFrozen).length;
  const rotatingCount = ranked.filter(({ gc, t }) => isRotating(gc, t)).length;
  const blockedValue = blockedCreditValue(groupCustomers);

  const list = ranked.filter(({ t }) =>
    filter === "frozen" ? t.isFrozen : filter === "risk" ? t.severity !== "green" : true
  );
  const top = list.slice(0, 5);

  return (
    <div>
      <ScreenHeader
        title="العميل الموحد — تنسيق الأقسام ومنع دوران الديون"
        purpose="الأقسام تعمل منفصلة والعميل له كود مختلف عند كل قسم — فيلعب دوران الديون: يسدد قسماً ويفتح تأخراً عند آخر. هذا الملف يوحّد الرؤية: أي تأخر عند أي قسم يجمد الآجل في كل الأقسام آلياً."
      />

      {/* الأرقام الخمسة */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <BigStat label="الانكشاف الموحد عبر الأقسام" value={fmt(totalExposure)} sub="د.ع — مجموع ديون العملاء عند كل الأقسام" severity={totalExposure > 10000000 ? "red" : "yellow"} />
        <BigStat label="عملاء مُجمَّدون آلياً" value={String(frozenCount)} sub={`تأخرهم تجاوز ${FREEZE_LATE_DAYS} يوماً عند أي قسم`} severity={frozenCount > 0 ? "red" : "green"} />
        <BigStat label="حالات دوران مكتشفة" value={String(rotatingCount)} sub="يدفع لقسم بينما متأخر عند آخر" severity={rotatingCount > 0 ? "red" : "green"} />
        <BigStat label="آجل محجوب" value={fmt(blockedValue)} sub="ديون عملاء الحالة المجمدة — لا توريد آجل" severity="yellow" />
      </div>

      {/* مخططات الانكشاف */}
      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title="الانكشاف الموحد — أكبر 5 عملاء" hint="مليون د.ع — مجموع الديون عند كل الأقسام">
          <StackedBar
            slices={ranked.slice(0, 5).map(({ gc, t }, i) => ({
              label: gc.name,
              value: Math.round((t.totalDebt / 1e6) * 100) / 100,
              color: ["#b0213a", "#9a6a08", "#1e5a7a", "#a8832a", "#6f7a89"][i % 5],
            }))}
            height={18}
          />
        </ChartCard>
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3">
          <GaugeRing
            value={frozenCount}
            target={Math.max(1, ranked.length)}
            label="مُجمّدون آلياً"
            color="#b0213a"
            suffix=""
          />
          <GaugeRing
            value={rotatingCount}
            target={Math.max(1, ranked.length)}
            label="حالات دوران مكتشفة"
            color="#9a6a08"
            suffix=""
          />
        </div>
      </div>

      {/* القاعدة الموحدة — بروتوكول التنسيق */}
      <Card className="mb-3 border-emerald-300">
        <div className="flex items-center gap-2 text-[12px] font-bold text-stone-700">
          <KeyRound className="h-4 w-4 text-emerald-600" /> البروتوكول الموحد (محرك — فوق صلاحية أي قسم)
        </div>
        <ul className="mt-1 space-y-1 text-[12px] leading-6 text-stone-600">
          <li>1. العميل له كود مختلف عند كل قسم، لكن ملف واحد موحد برقم <b>MC-</b> يربط الأكواد كلها في ERP.</li>
          <li>2. أي دفعة لأي قسم تُسجل في الملف الموحد وتظهر فوراً لكل الأقسام — لا قسم يورّد جهلاً بحالة القسم الآخر.</li>
          <li>3. تأخر &gt; {FREEZE_LATE_DAYS} يوماً عند <b>أي</b> قسم أو تجاوز سقف المجموعة = تجميد آجل العميل في <b>كل</b> الأقسام آلياً.</li>
          <li>4. الفك فقط بسداد القسم المتأخر عنه — سداد قسم آخر لا يرفع التجميد، وهذا يقتل لعبة الطرابيش.</li>
          <li>5. دورانان خلال 90 يوماً = تصعيد للمالك مع مقترح محسوب: نقد فقط 90 يوماً أو شيك ضمان.</li>
        </ul>
      </Card>

      {/* فلاتر العرض */}
      <div className="mb-2 flex gap-2">
        {([["risk", "الخطر"], ["frozen", "المجمدون"], ["all", "الكل"]] as const).map(([k, l]) => (
          <Button
            key={k}
            size="sm"
            variant={filter === k ? "default" : "outline"}
            className={filter === k ? "h-7 bg-stone-800 text-white" : "h-7 border-stone-300 text-stone-600"}
            onClick={() => setFilter(k)}
          >
            {l}
          </Button>
        ))}
      </div>

      {/* بطاقات العملاء الموحدين — خمسة كحد أقصى */}
      {top.map(({ gc, t }) => {
        const decided = groupActions[gc.id];
        const rotating = isRotating(gc, t);
        return (
          <Card key={gc.id} severity={t.severity} className="mb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", sevDot[t.severity])} />
              <h3 className="text-[14px] font-bold text-stone-800">{gc.name}</h3>
              <Badge variant="outline" className="border-stone-300 text-[10px] tabular-nums text-stone-500">
                موحد: {gc.unifiedId}
              </Badge>
              <Badge variant="outline" className="text-[10px] text-stone-400">{gc.region}</Badge>
              {t.isFrozen ? (
                <Badge variant="outline" className="border-red-400 bg-red-50 text-[10px] text-red-700">
                  <Lock className="ml-0.5 inline h-3 w-3" /> آجل مجمد في كل الأقسام
                </Badge>
              ) : (
                <Badge variant="outline" className="border-emerald-300 text-[10px] text-emerald-700">
                  <LockOpen className="ml-0.5 inline h-3 w-3" /> الآجل يعمل
                </Badge>
              )}
              {rotating && (
                <Badge variant="outline" className="border-red-400 bg-red-50 text-[10px] text-red-700">
                  <ArrowLeftRight className="ml-0.5 inline h-3 w-3" /> يلعب الدوران
                </Badge>
              )}
            </div>

            {/* الأكواد والأوضاع عند كل قسم */}
            <div className="mt-2 space-y-1">
              {gc.standings.map((s: DivisionStanding) => (
                <div key={s.divisionId} className="flex flex-wrap items-center gap-x-2 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[12px]">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                  <b className="text-stone-700">{divisionName(s.divisionId)}</b>
                  <span className="text-[10.5px] tabular-nums text-stone-400">كود القسم: {s.code}</span>
                  <span className="mr-auto tabular-nums">
                    <span className="text-stone-500">الدين: </span>
                    <b className={cn(s.debt > 0 ? "text-red-700" : "text-emerald-600")}>{fmt(s.debt)}</b>
                    {s.debt > 0 && (
                      <>
                        <span className="text-stone-400"> د.ع — تأخر: </span>
                        <b className={lateCls(s.daysLate)}>{s.daysLate} يوم</b>
                      </>
                    )}
                  </span>
                  <span className="w-full text-[10.5px] text-stone-400 sm:w-auto">
                    آخر دفع للقسم: {s.lastPaymentDaysAgo === null ? "بلا سداد" : s.lastPaymentDaysAgo === 0 ? "اليوم" : `قبل ${s.lastPaymentDaysAgo} أيام`}
                  </span>
                </div>
              ))}
            </div>

            {/* المجموع الموحد والسقف */}
            <div className="mt-2 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-[12.5px] tabular-nums">
              <span className="text-stone-500">الدين الموحد: </span>
              <b className="text-red-700">{fmt(t.totalDebt)}</b>
              <span className="text-stone-400"> د.ع — السقف الموحد: </span>
              <b className="text-stone-700">{fmt(gc.groupLimit)}</b>
              <span className="text-stone-400"> د.ع — الاستخدام: </span>
              <b className={t.limitUsePct > 100 ? "text-red-700" : t.limitUsePct > 85 ? "text-amber-700" : "text-emerald-600"}>
                {Math.round(t.limitUsePct)}%
              </b>
            </div>

            {/* سجل دوران الديون — لعبة الطرابيش */}
            {gc.rotations.length > 0 && (
              <div className="mt-2 rounded-lg border border-red-200 bg-red-50/60 p-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-700">
                  <ShieldAlert className="h-3.5 w-3.5" /> كاشف دوران الديون — {gc.rotations.length} {gc.rotations.length >= 2 ? "دورانان" : "دوران"} مكتشف
                </div>
                <ul className="mt-1 space-y-0.5">
                  {gc.rotations.map((r, i) => (
                    <li key={i} className="text-[12px] leading-5 text-stone-600">
                      {r.at} — دفع <b>{fmt(r.paidAmount)}</b> لـ{divisionName(r.paidTo)} بينما بدأ التأخر عند <b>{divisionName(r.meanwhileLateAt)}</b>: {r.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-2 text-[12px] leading-6">
              <span className="text-stone-500">لماذا هذا التصنيف: </span>
              <span className="text-stone-600">{gc.riskReason}</span>
              <div className="mt-0.5">
                <span className={cn("font-bold", sevText[t.severity])}>المقترح المحسوب: </span>
                <span className="text-stone-700">{gc.proposal}</span>
              </div>
            </div>

            {/* القرار — كل شاشة تنتهي به. التجميد الكامل وسياسة النقد للمالك فقط؛ التحصيل المشترك للتجاري والمالي */}
            {decided ? (
              <DecisionRow
                decided={
                  decided === "rejected" ? "rejected" : decided === "shared_collection" ? "changed" : "approved"
                }
                onApprove={() => {}}
              />
            ) : (
              <div className={cn("mt-3 grid gap-2", isGm ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-2")}>
                {isGm && (
                  <Button
                    size="sm"
                    className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                    onClick={() => decideGroup(gc.id, t.isFrozen ? "freeze_all" : "cash_only", gc.name)}
                  >
                    {t.isFrozen ? "اعتمد التجميد الكامل" : "اعتمد نقداً فقط"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 border-stone-300 text-stone-700"
                  onClick={() => decideGroup(gc.id, "shared_collection", gc.name)}
                >
                  تحصيل مشترك
                </Button>
                {isGm && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-red-300 text-red-700 hover:bg-red-50"
                    onClick={() => decideGroup(gc.id, "rejected", gc.name)}
                  >
                    مراقبة فقط
                  </Button>
                )}
              </div>
            )}
            {decided === "shared_collection" && (
              <p className="mt-1.5 text-[11px] leading-5 text-amber-700">
                مهمة مشتركة باسم موحد: مندوب واحد يجمع ويسدد بالأقدمية — القسم المتأخر أولاً. لا تُغلق حتى تسديد القسم المتأخر عنه.
              </p>
            )}
          </Card>
        );
      })}
      {list.length > top.length && (
        <p className="text-[11px] text-stone-400">
          +{list.length - top.length} عملاء آخرون في نفس التصنيف — القائمة الكاملة في PowerBI.
        </p>
      )}

      <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3 text-[11.5px] leading-6 text-stone-500">
        <b className="text-emerald-700">كيف يضبط المحرك الحالة: </b>
        ملف العميل موحد في ERP برقم MC يربط أكواد الأقسام الأربعة. كل دفعة أو فاتورة عند أي قسم تحدّث الملف فوراً،
        فلا قسم يورّد آجلاً لعميل متأخر عند قسم آخر دون أن يعرف. قاعدة التجميد موحدة وصارمة: تأخر &gt; {FREEZE_LATE_DAYS} يوماً عند أي قسم
        يغلق الآجل في كل الأقسام، والفك لا يتم إلا بسداد القسم المتأخر عنه نفسه — فينتهي ربح العميل من توزيع داونه بين الأقسام.
      </div>
    </div>
  );
}
