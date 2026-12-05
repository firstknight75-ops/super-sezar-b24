"use client";
// الشاشة 7: العملاء — التجاري (كامل) والمالي (الائتمان فقط)
import { customers, fmt, dailyRescueList, newCustomersFunnel } from "@/lib/dcb/data";
import { customerMix } from "@/lib/dcb/chart-data";
import { Card, ScreenHeader, TaskButton } from "@/components/dcb/bits";
import { CustomerMixDonut, ChartCard, StackedBar } from "@/components/dcb/charts";
import { IraqMap } from "@/components/dcb/map";
import { cityStats } from "@/lib/dcb/data";
import { useDcb } from "@/lib/dcb/store";
import type { Customer, CustomerCategory, Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

const catMeta: Record<CustomerCategory, { t: string; dot: string; badge: string }> = {
  gold: { t: "ذهبي", dot: "bg-yellow-300", badge: "border-yellow-500 text-yellow-700" },
  stable: { t: "مستقر", dot: "bg-emerald-500", badge: "border-emerald-300 text-emerald-700" },
  atrisk: { t: "مهدد", dot: "bg-red-500", badge: "border-red-300 text-red-700" },
  sleeping: { t: "نائم", dot: "bg-stone-400", badge: "border-stone-400 text-stone-600" },
  new: { t: "جديد", dot: "bg-teal-400", badge: "border-teal-400 text-teal-700" },
  loser: { t: "خاسر", dot: "bg-red-700", badge: "border-red-400 text-red-600" },
};

export function CustomersScreen({ role }: { role: Role }) {
  const [openCard, setOpenCard] = useState<string | null>(null);
  const { tasksState, completeTask, filters } = useDcb();
  // الفلاتر العامة: البحث بالاسم/المنطقة + فلتر المدينة يطابق المنطقة إن وُجد تطابق نصي
  const term = filters.search.trim();
  const match = (c: Customer) =>
    (!term || c.name.includes(term) || c.region.includes(term)) &&
    (filters.city === "الكل" || c.region.includes(filters.city) || c.name.includes(filters.city));
  const list = customers.filter(match);
  const rescues = [...dailyRescueList].filter(match).sort((a, b) => b.riskIndex - a.riskIndex);
  const sleepers = customers.filter((c) => c.category === "sleeping" && match(c));

  return (
    <div>
      <ScreenHeader
        title={role === "finance" ? "العملاء — الائتمان (نسختك)" : "العملاء"}
        purpose={
          role === "finance"
            ? "سلوك الدفع والائتمان: من يشتري كثيراً ويدفع قليلاً، من يستحق سقفاً أعلى، ومن تجمد آجله آلياً."
            : "تصنيف آلي شهري بخاعدة ظاهرة لكل تصنيف + قائمة إنقاذ يومية بقيمة الخسارة المحتملة."
        }
      />

      <IraqMap data={cityStats} className="mb-3" />

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title="توزيع العملاء حسب التصنيف الآلي" hint="التصنيف يعاد حسابه كل منتصف ليل">
          <CustomerMixDonut data={customerMix} />
        </ChartCard>
        <ChartCard title="المبيعات الشهرية بالعملاء الكبار" hint="مليون د.ع — عمود لكل عميل من قائمة الإنقاذ">
          <StackedBar
            slices={rescues.slice(0, 5).map((c) => ({
              label: c.name,
              value: Math.round((c.monthlySales / 1e6) * 100) / 100,
              color: c.riskIndex >= 75 ? "#b0213a" : "#9a6a08",
            }))}
          />
        </ChartCard>
      </div>

      {/* قائمة الإنقاذ اليومية — 5 كحد أقصى */}
      <ScreenHeader title="قائمة الإنقاذ اليومية" hint="مرتبون بقيمة الخسارة المحتملة" count="5 كحد أقصى" />
      {rescues.length === 0 && (
        <Card className="text-center text-stone-500">لا نتائج مطابقة للفلاتر الحالية — امسح الفلاتر لترى قائمة الإنقاذ كاملة.</Card>
      )}
      {rescues.slice(0, 5).map((c) => (
        <Card key={c.id} severity={c.riskIndex >= 75 ? "red" : "yellow"} className="mb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${catMeta[c.category].dot}`} />
              <b className="text-[13px] text-stone-800">{c.name}</b>
              <span className="text-[11px] text-stone-400">{c.region}</span>
            </div>
            <div className="text-[12px] tabular-nums">
              <span className="text-stone-500">خطر الفقدان </span>
              <b className={c.riskIndex >= 75 ? "text-red-600" : "text-amber-700"}>{c.riskIndex}%</b>
              <span className="text-stone-500"> — خسارة محتملة </span>
              <b className="text-red-700">{fmt(c.monthlySales)}</b>
              <span className="text-stone-400"> د.ع/شهر</span>
            </div>
          </div>
          <p className="mt-1 text-[12px] text-stone-500">سبب الخطر: {c.riskReason}</p>
          <p className="mt-0.5 text-[12px] text-emerald-700">خطة جاهزة: {c.rescuePlan}</p>
          <TaskButton
            onClick={() => completeTask(`RESCUE-${c.id}`, `خطة إنقاذ ${c.name}`)}
            done={!!tasksState[`RESCUE-${c.id}`]}
            label="حوّل إلى مهمة للمندوب"
          />
        </Card>
      ))}

      <ScreenHeader title="النائمون — 14 يوم بلا طلب رغم النشاط السابق" />
      {sleepers.map((c) => (
        <Card key={c.id} className="mb-2 py-3">
          <div className="flex items-center justify-between">
            <div>
              <b className="text-[13px] text-stone-800">{c.name}</b>
              <span className="text-[12px] text-stone-500"> — آخر طلب قبل {c.lastOrderDays} يوم — آخر زيارة قبل {c.lastVisitDays} يوم</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 border-emerald-300 text-emerald-700"
              onClick={() => toast.success(`مهمة إيقاظ أُسندت للمندوب: ${c.rescuePlan}`)}
            >
              إجراء الإيقاظ
            </Button>
          </div>
        </Card>
      ))}

      <ScreenHeader title="فتح العملاء الجدد — أول زيارة ← أول طلب ← ثاني طلب ← دائم؟" />
      <Card className="mb-2 py-3">
        <div className="text-[13px] leading-6 text-stone-700">
          <b>{newCustomersFunnel.name}</b> ({newCustomersFunnel.region}): أول طلب قبل {newCustomersFunnel.firstOrderDays} يوم ←{" "}
          <b className="text-emerald-700">{newCustomersFunnel.secondOrder}</b> ← التتبع: {newCustomersFunnel.next}.
        </div>
      </Card>

      <ScreenHeader title="كل العملاء — البطاقة الكاملة" hint="اضغط للفتح" />
      {list.length === 0 && (
        <Card className="text-center text-stone-500">لا عملاء مطابقون للفلاتر الحالية.</Card>
      )}
      <div className="space-y-2">
        {list.map((c) => (
          <CustomerRow key={c.id} c={c} open={openCard === c.id} onToggle={() => setOpenCard(openCard === c.id ? null : c.id)} role={role} />
        ))}
      </div>

      {/* قرار الختام — لا شاشة للاطلاع */}
      <ScreenHeader title="قرار سريع على أكبر خسارة محتملة" />
      <Card severity="red">
        {rescues[0] ? (
          <>
            <p className="text-[13px] leading-6 text-stone-700">
              أكبر خسارة محتملة اليوم: <b>{rescues[0].name}</b> — خطر {rescues[0].riskIndex}% ومبيعاته {fmt(rescues[0].monthlySales)} د.ع/شهر.
              الخطة الجاهزة: {rescues[0].rescuePlan}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                onClick={() => toast.success(`حوّلت خطة إنقاذ ${rescues[0].name} إلى مهمة عاجلة اليوم`)}
              >
                نفّذ الخطة اليوم
              </Button>
              <Button
                variant="outline"
                className="h-9 flex-1 border-stone-300"
                onClick={() => toast.info("أُجّلت الخطة — العميل يبقى في قائمة الغد آلياً")}
              >
                أجّل للغد
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[13px] leading-6 text-stone-700">لا خسائر محتملة مع الفلاتر الحالية — ماذا تفعل بهذا الاطمئنان؟</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                onClick={() => toast.success("وُثّق الاطمئنان: قائمة الإنقاذ خالية اليوم — أُرسل تأكيد للمالي والمالك")}
              >
                وثّق الاطمئنان وأغلق اليوم
              </Button>
              <Button
                variant="outline"
                className="h-9 flex-1 border-stone-300"
                onClick={() => toast.info("أُزيلت الفلاتر — أُعيد بناء قائمة الإنقاذ على كل العملاء")}
              >
                أظهر كل العملاء بلا فلتر
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function CustomerRow({ c, open, onToggle, role }: { c: Customer; open: boolean; onToggle: () => void; role: Role }) {
  const meta = catMeta[c.category];
  return (
    <Card className={open ? "" : "py-3"}>
      <button className="flex w-full items-center justify-between gap-2 text-right" onClick={onToggle} aria-expanded={open}>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
          <b className="text-[13px] text-stone-800">{c.name}</b>
          <Badge variant="outline" className={`text-[10px] ${meta.badge}`}>{meta.t}</Badge>
          {role === "finance" && (
            <span className="text-[11px] tabular-nums text-stone-500">
              دين: <b className={c.debtDays >= 30 ? "text-red-600" : "text-stone-600"}>{fmt(c.debt)}</b> / {c.debtDays} يوم
            </span>
          )}
        </div>
        <span className="flex items-center gap-1 text-[11px] tabular-nums text-stone-500">
          خطر {c.riskIndex}%
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="mt-2 border-t border-stone-200 pt-2">
          <p className="text-[11px] text-stone-400">قاعدة التصنيف: {c.categoryRule}</p>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[12px] tabular-nums sm:grid-cols-3">
            <span className="text-stone-500">مبيعات شهرية: <b className="text-stone-700">{fmt(c.monthlySales)}</b></span>
            <span className="text-stone-500">آخر طلب: <b className="text-stone-700">{c.lastOrderDays} يوم</b></span>
            <span className="text-stone-500">آخر زيارة: <b className="text-stone-700">{c.lastVisitDays} يوم</b></span>
            <span className="text-stone-500">آخر تحصيل: <b className="text-stone-700">{c.lastCollectionDays} يوم</b></span>
            <span className="text-stone-500">الدين: <b className={c.debtDays >= 30 ? "text-red-600" : "text-stone-700"}>{fmt(c.debt)}</b></span>
            <span className="text-stone-500">المرتجعات: <b className={c.returns > 0 ? "text-amber-700" : "text-stone-700"}>{fmt(c.returns)}</b></span>
            <span className="text-stone-500">الربح الصافي منه: <b className={c.netProfit < 0 ? "text-red-600" : "text-emerald-600"}>{fmt(c.netProfit)}</b></span>
            <span className="text-stone-500">الهامش: <b className={c.margin < 5 ? "text-amber-700" : "text-stone-700"}>{c.margin}%</b></span>
            <span className="text-stone-500">خطر الفقدان: <b className={c.riskIndex >= 70 ? "text-red-600" : "text-stone-700"}>{c.riskIndex}%</b> — {c.riskReason}</span>
          </div>
          {c.repeatReturns ? (
            <p className="mt-1 text-[12px] text-red-700">
              مرتجعات متكررة {c.repeatReturns} مرات — حُوّلت آلياً للمالي لمراجعة الائتمان.
            </p>
          ) : null}
          {c.rescuePlan && <p className="mt-1 text-[12px] text-emerald-700">الخطة الجاهزة: {c.rescuePlan}</p>}
        </div>
      )}
    </Card>
  );
}
