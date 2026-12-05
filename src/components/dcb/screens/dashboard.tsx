"use client";
// الشاشة 4: لوحة القيادة — صباحية (7:30) ومسائية (6:00) للتجاري، نسخة نقدية للمالي
import { useState } from "react";
import { deviations, fmt, reps, financeDashboard, tasks, budgetVsActual, cashflow30, pulse, cityStats } from "@/lib/dcb/data";
import { sales7d, repPerf, cashForecast, debtAging } from "@/lib/dcb/chart-data";
import { BigStat, Card, ScreenHeader } from "@/components/dcb/bits";
import {
  SalesVsTargetChart,
  RepAchievementChart,
  CollectionVsCreditChart,
  CashForecastChart,
  DebtAgingChart,
  BudgetColumnsChart,
  SalesCollectionTrendChart,
  StackedBar,
  GaugeRing,
  ChartCard,
} from "@/components/dcb/charts";
import { IraqMap } from "@/components/dcb/map";
import type { Role } from "@/lib/dcb/types";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Sunrise, Sunset, Send, AlertTriangle, ShieldQuestion } from "lucide-react";

export function DashboardScreen({ role }: { role: Role }) {
  const [phase, setPhase] = useState<"am" | "pm">("am");
  const isFinance = role === "finance";
  const lateMine = tasks.filter((t) => t.role === role && t.status === "overdue").length;

  if (isFinance) {
    const f = financeDashboard;
    const deficitWeek = cashflow30.reduce<(typeof cashflow30)[number] | undefined>(
      (worst, w) => (w.inflow - w.outflow < 0 && (!worst || w.inflow - w.outflow < worst.inflow - worst.outflow) ? w : worst),
      undefined
    );
    const deficitAmt = deficitWeek ? Math.abs(deficitWeek.inflow - deficitWeek.outflow) : 0;
    const collPct = Math.round((f.collectionToday / f.collectionDue) * 100);
    return (
      <div>
        <ScreenHeader
          title="لوحة النقد والتحصيل (نسختك من لوحة القيادة)"
          purpose="نقد، ديون، شيكات، ومخاطر اليوم — لا حجم مبيعات."
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <BigStat
            label="التحصيل اليوم / المستحق"
            value={`${collPct}%`}
            sub={`${fmt(f.collectionToday)} من ${fmt(f.collectionDue)}`}
            severity={collPct >= 80 ? "green" : collPct >= 60 ? "yellow" : "red"}
          />
          <BigStat label="الديون المتأخرة الكلية" value={fmt(f.lateDebtsTotal)} severity="red" suffix="د.ع" />
          <BigStat
            label="شيكات مرتجعة"
            value={String(f.bouncedChecks.count)}
            sub={`${fmt(f.bouncedChecks.value)} د.ع — آجل مجمد آلياً`}
            severity="red"
          />
          <BigStat label="النقد المتوقع 7 أيام" value={fmt(f.expectedCash7d)} suffix="د.ع" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3 lg:grid-cols-4">
          <GaugeRing value={collPct} label="تحصيل اليوم" color={collPct >= 80 ? "#2b7a50" : "#9a6a08"} />
          <GaugeRing value={Math.round((f.collectionDue / f.expectedCash7d) * 100)} label="المستحق من النقد المتوقع" color="#1e5a7a" />
          <GaugeRing
            value={Math.round((f.bouncedChecks.value / f.lateDebtsTotal) * 100)}
            label="الشيك المرتجع من المتأخر"
            color="#b0213a"
          />
          <GaugeRing
            value={Math.round((debtAging[3].amount + debtAging[4].amount) / debtAging.reduce((s, b) => s + b.amount, 0) * 100)}
            label="ديون 30 يوم أو خطرة"
            color="#b0213a"
          />
        </div>

        <ScreenHeader title="أهم 5 مخاطر نقدية اليوم" />
        {f.cashRisks.slice(0, 5).map((r) => (
          <Card key={r.label} severity="yellow" className="mb-2 flex items-center justify-between gap-2 py-3">
            <div>
              <div className="text-[12px] font-bold text-stone-700">{r.label}</div>
              <div className="text-[13px] text-stone-500">{r.value}</div>
            </div>
            <AlertTriangle className="h-4 w-4 text-amber-700" />
          </Card>
        ))}
        <div className="grid gap-3 lg:grid-cols-2">
          <ChartCard title="النقد المتوقع — 7 أيام" hint="مليون د.ع">
            <CashForecastChart data={cashForecast} />
          </ChartCard>
          <ChartCard title="أعمار الديون" hint="مليون د.ع حسب فئة التأخير">
            <DebtAgingChart data={debtAging} />
          </ChartCard>
        </div>

        <ChartCard title="تركيب الذمم الكلية — 39.8م د.ع" hint="شريط النسب: كل فئة أعمرها حسب خطورتها">
          <StackedBar slices={debtAging.map((d) => ({ label: d.bucket, value: d.amount, color: d.fill }))} />
        </ChartCard>

        {/* توقع التدفق 30 يوماً — بالأسبوع: داخل/خارج متوقع والعجز المتوقع */}
        <ScreenHeader title="توقع التدفق — 30 يوماً" hint="داخل متوقع / خارج متوقع — العجز يُكتشف قبل وقوعه" />
        <div className="mb-2 grid grid-cols-2 gap-2 lg:grid-cols-3">
          <BigStat label="داخل متوقع 30 يوم" value={fmt(cashflow30.reduce((s, w) => s + w.inflow, 0))} suffix="د.ع" severity="green" />
          <BigStat label="خارج متوقع 30 يوم" value={fmt(cashflow30.reduce((s, w) => s + w.outflow, 0))} suffix="د.ع" severity="yellow" />
          <BigStat
            label={deficitWeek ? `عجز متوقع — ${deficitWeek.label}` : "لا عجز متوقع"}
            value={deficitAmt ? `-${fmt(deficitAmt)}` : "0"}
            suffix="د.ع"
            severity={deficitAmt ? "red" : "green"}
          />
        </div>
        {cashflow30.map((w) => (
          <Card key={w.label} severity={w.deficit ? "red" : "green"} className="mb-2 flex flex-wrap items-center justify-between gap-2 py-3">
            <b className="text-[13px] text-stone-800">{w.label}</b>
            <span className="text-[12px] tabular-nums">
              داخل <b className="text-emerald-600">{fmt(w.inflow)}</b> • خارج <b className="text-amber-700">{fmt(w.outflow)}</b> • الرصيد{" "}
              <b className={w.inflow - w.outflow >= 0 ? "text-emerald-600" : "text-red-600"}>
                {w.inflow - w.outflow >= 0 ? "+" : ""}
                {fmt(w.inflow - w.outflow)}
              </b>
              {w.deficit && <span className="ms-2 rounded bg-red-50 px-1.5 py-0.5 text-[10.5px] font-bold text-red-700">يُطلب قرار تحصيل استثنائي قبل يوم 18</span>}
            </span>
          </Card>
        ))}

        {/* الميزانية مقابل الفعلي بالهامش المخطط والفعلي */}
        <ScreenHeader title="الميزانية مقابل الفعلي — هل نربح فعلاً؟" hint="الهامش الفعلي أقل من المخطط = خطر صامت" />
        <ChartCard title="الميزانية مقابل الفعلي بالمنطقة" hint="مليون د.ع">
          <BudgetColumnsChart data={budgetVsActual} />
        </ChartCard>
        {budgetVsActual.map((r) => {
          const dev = r.actual - r.budget;
          const marginDrop = r.marginNow - r.marginPlan;
          return (
            <Card key={r.city} severity={marginDrop < -1 ? "red" : marginDrop < 0 ? "yellow" : "green"} className="mb-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-[13px] text-stone-800">{r.city}</b>
                <span className="text-[12px] tabular-nums">
                  ميزانية <b className="text-stone-700">{fmt(r.budget)}</b> • فعلي <b className="text-stone-700">{fmt(r.actual)}</b> • انحراف{" "}
                  <b className={dev < 0 ? "text-red-600" : "text-emerald-600"}>{fmt(dev)}</b>
                </span>
              </div>
              <p className="mt-1 text-[12px] tabular-nums">
                <span className="text-stone-500">الهامش: مخطط </span>
                <b className="text-stone-700">{r.marginPlan}%</b>
                <span className="text-stone-500"> ← فعلي </span>
                <b className={marginDrop < 0 ? "text-red-600" : "text-emerald-600"}>{r.marginNow}%</b>
                {marginDrop < 0 && (
                  <span className="text-red-700"> — هبط {Math.abs(marginDrop).toFixed(1)} نقطة، السبب مثبت في الانحرافات</span>
                )}
              </p>
            </Card>
          );
        })}

        {/* قرار المالي — الشاشة تنتهي بأزرار قرار دائماً */}
        <ScreenHeader title="قرارك في التدفق — الشاشة تنتهي بقرار" hint="اختيار واحد يكفي" />
        <Card severity="red">
          <p className="text-[13px] leading-6 text-stone-700">
            {deficitWeek
              ? `${deficitWeek.label}: عجز ${fmt(deficitAmt)} د.ع. التحصيل الاستثنائي قبل يوم 18 يغلق الفجوة — الربح بعد الكلفة ${fmt(deficitAmt + 420000)} د.ع والنتيجة خلال 5 أيام.`
              : "لا عجز متوقع خلال 30 يوماً."}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button
              className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => toast.success("اعتمدت خطة التحصيل الاستثنائي — حُوّلت لمهام على حسين وسجاد مع موعد 18")}
            >
              اعتمد التحصيل الاستثنائي
            </Button>
            <Button
              variant="outline"
              className="h-9 flex-1 border-stone-300"
              onClick={() => toast.info("أُرسل طلب تأجيل دفعة مورد إلى المالك — يعود محسوباً بأثره على العجز")}
            >
              <ShieldQuestion className="me-1 h-4 w-4" /> تأجيل دفعة مورد
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // نسخة التجاري — أرقام اليوم تأتي من نبض الشركة نفسه (مصدر واحد للحقيقة مع لوحة المالي)
  const salesToday = pulse.salesToday;
  const salesTarget = pulse.salesTarget;
  const collToday = financeDashboard.collectionToday;
  const collDue = financeDashboard.collectionDue;
  const redCount = deviations.filter((d) => d.severity === "red").length;
  const topDeviations = [...deviations]
    .sort((a, b) => b.costToDate - a.costToDate)
    .slice(0, 5);
  const opps = [
    { t: "كيك جاف ينتهي خلال 9 أيام — تصريف بخصم 20% قبل فوات الأوان", a: "اعتمد خطة التصريف" },
    { t: "ماركت السلام مهدد — استرجاعه اليوم برفع العرض للحلقة القبلية (مالك-بمالك)", a: "رتب اللقاء" },
    { t: "حي الجامعة: 18 محل غير مغطى — يوم تغطية أربعاء", a: "حوّل لمهمة مصطفى" },
    { t: "عميلان نائمان في الدورة — إيقاظ بعرض حزمة", a: "حوّل لمهمة سجاد" },
    { t: "المنافس خفّض البسكويت 10% — فرصة حزمة بهامش محفوظ 6%", a: "أرسل الحساب للمالي" },
  ];
  const below70 = reps.filter((r) => r.below70At2pm);

  return (
    <div>
      <ScreenHeader
        title={phase === "am" ? "لوحة القيادة — الصباح (7:30)" : "لوحة القيادة — المساء (6:00)"}
        purpose={
          phase === "am"
            ? "ماذا حدث أمس وماذا يجب أن يحدث اليوم. 5 عناصر كحد أقصى في كل قسم — الباقي في PowerBI."
            : "تقييم اليوم: ماذا تحقق، ماذا لم يتحقق ولماذا، وماذا يفعل كل مندوب غداً."
        }
      />

      <div className="mb-3 flex gap-2">
        <Button
          size="sm"
          variant={phase === "am" ? "default" : "outline"}
          className="h-8 bg-emerald-700 hover:bg-emerald-600 data-[state=active]:bg-emerald-700"
          onClick={() => setPhase("am")}
        >
          <Sunrise className="me-1 h-4 w-4" /> 7:30 ص
        </Button>
        <Button size="sm" variant={phase === "pm" ? "default" : "outline"} className={phase === "pm" ? "h-8 bg-amber-600 hover:bg-amber-700" : "h-8 border-stone-300 text-stone-600"} onClick={() => setPhase("pm")}>
          <Sunset className="me-1 h-4 w-4" /> 6:00 م
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <BigStat
          label="مبيعات اليوم الحية / الهدف"
          value={`${Math.round((salesToday / salesTarget) * 100)}%`}
          sub={`${fmt(salesToday)} من ${fmt(salesTarget)}`}
          severity={salesToday / salesTarget >= 0.9 ? "green" : salesToday / salesTarget >= 0.7 ? "yellow" : "red"}
        />
        <BigStat
          label="التحصيل / المستحق"
          value={`${Math.round((collToday / collDue) * 100)}%`}
          sub={`${fmt(collToday)} من ${fmt(collDue)}`}
          severity={collToday / collDue >= 0.9 ? "green" : "yellow"}
        />
        <BigStat label="انحرافات حمراء" value={String(redCount)} severity={redCount > 0 ? "red" : "green"} />
        <BigStat label="مهامي المتأخرة" value={String(lateMine)} severity={lateMine > 3 ? "red" : lateMine > 0 ? "yellow" : "green"} />
      </div>

      {phase === "am" ? (
        <>
          <ChartCard title="مبيعات آخر 6 أيام مقابل الهدف" hint="مليون د.ع — الخط المتقطع هو الهدف اليومي">
            <SalesVsTargetChart data={sales7d} />
          </ChartCard>

          <ChartCard title="المبيعات مقابل التحصيل — اتجاه 6 أيام" hint="الفجوة بين الخطين = نقد عالق في الآجل">
            <SalesCollectionTrendChart data={sales7d} />
          </ChartCard>

          <ChartCard title="إنجاز المندوبين مقابل الهدف" hint="% — الخط البرتقالي عند حد 70%">
            <RepAchievementChart data={repPerf} />
          </ChartCard>

          <IraqMap data={cityStats} className="mb-3" />

          <ScreenHeader title="أهم 5 انحرافات (مرتبة بالكلفة)" hint="سطر واحد لكل انحراف" />
          {topDeviations.map((d) => (
            <Card key={d.id} severity={d.severity} className="mb-2 py-3">
              <div className="text-[13px] font-bold text-stone-800">{d.title}</div>
              <div className="mt-0.5 text-[12px] tabular-nums">
                <span className="text-stone-500">الكلفة: </span>
                <b className="text-red-700">{fmt(d.costToDate)}</b>
                <span className="text-stone-500"> د.ع — السبب: {d.rootCause} — الحل: {d.solutions[0].label}</span>
              </div>
            </Card>
          ))}

          <ScreenHeader title="أهم 5 فرص اليوم" hint="كل فرصة بقرار بضغطة" />
          {opps.map((o) => (
            <Card key={o.t} className="mb-2 flex items-center justify-between gap-2 py-3 border-emerald-300/50">
              <div className="text-[13px] leading-6 text-stone-700">{o.t}</div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 shrink-0 border-emerald-300 text-emerald-700"
                onClick={() => toast.success(`حُوّلت الفرصة إلى مهمة: ${o.a}`)}
              >
                {o.a}
              </Button>
            </Card>
          ))}

          <ScreenHeader title="قاعدة الـ70% — فحص 2:00 ظهراً" hint="تنبيه لحظي، ليس في التقرير" />
          {below70.length === 0 ? (
            <Card className="text-emerald-700 text-center">الكل فوق 70% — لا شيء يطلب انتباهك.</Card>
          ) : (
            below70.map((r) => (
              <Card key={r.id} severity="red" className="mb-2 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <b className="text-[13px] text-stone-800">{r.name}</b>
                    <span className="text-[12px] text-stone-500"> — {r.region}: عند {Math.round((r.achieved / r.target) * 100)}% قبل 2 ظهراً (المطلوب 70%)</span>
                  </div>
                  <Button
                    size="sm"
                    className="h-8 bg-red-600 hover:bg-red-700"
                    onClick={() => toast.error(`تنبيه لحظي أُرسل الآن إلى ${r.name}`)}
                  >
                    تنبيه لحظي
                  </Button>
                </div>
              </Card>
            ))
          )}

          {/* قرار الختام الصباحي — الشاشة تنتهي بقرار دائماً */}
          <ScreenHeader title="قرار ختام الصباح" hint="الشاشة لا تنتهي بلا قرار" />
          <Card severity="green">
            <p className="text-[13px] leading-6 text-stone-700">
              اليوم: مبيعات {fmt(salesToday)} د.ع ({Math.round((salesToday / salesTarget) * 100)}% من الهدف) وتحصيل {Math.round((collToday / collDue) * 100)}%. ختّم الصباح بقرار واحد موثّق باسمك.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                onClick={() => toast.success("خُتم الصباح: أُرسل ملخص اللوحة للمالك والمالي مع قرارات اليوم المعلقة")}
              >
                أرسل ملخص الصباح للمالك والمالي
              </Button>
              <Button
                variant="outline"
                className="h-9 flex-1 border-stone-300"
                onClick={() => toast.info("أُجّل الختم إلى جولة الساعة 10:30 — سيُذكّرك DCB آلياً")}
              >
                أجّل الختم إلى جولة 10:30
              </Button>
            </div>
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3 lg:grid-cols-4">
            <GaugeRing value={Math.round((salesToday / salesTarget) * 100)} label="إنجاز مبيعات اليوم" color={salesToday / salesTarget >= 0.9 ? "#2b7a50" : "#9a6a08"} />
            <GaugeRing value={Math.round((collToday / collDue) * 100)} label="تحصيل اليوم" color="#1e5a7a" />
            <GaugeRing value={Math.round((reps.reduce((s, r) => s + r.doneVisits, 0) / reps.reduce((s, r) => s + r.plannedVisits, 0)) * 100)} label="الزيارات المنفذة" color="#2b7a50" />
            <GaugeRing value={Math.round((reps.reduce((s, r) => s + r.newCustomers, 0) / 10) * 100)} label="عملاء جدد (هدف 10)" color="#a8832a" />
          </div>

          <ChartCard title="نسبة التحصيل مقابل البيع الآجل — لكل مندوب" hint="% — التحصيل فوق 100 يعني حصّل ديناً قديماً">
            <CollectionVsCreditChart data={repPerf} />
          </ChartCard>

          <ChartCard title="الميزانية مقابل الفعلي بالمنطقة" hint="مليون د.ع — العمود الرمادي هو الخطة">
            <BudgetColumnsChart data={budgetVsActual} />
          </ChartCard>

          <ScreenHeader title="ماذا تحقق / ماذا لم يتحقق / لماذا" />
          {[
            { done: `التحصيل ${Math.round((collToday / collDue) * 100)}% من المستحق — فوق مستهدف 80%`, why: "لأن تحصيل حسين وسجاد تجاوز الهدف — لا سبب مخاطرة" },
            { done: "لم يتحقق: مبيعات الكرادة (0%)", why: "غياب أحمد يومين — مهمة تغطية جارية TK-101" },
            { done: "لم يتحقق: تغطية حي الجامعة", why: "خطة مصطفى الجغرافية القديمة تُسقط 18 محل — حل الأربعاء TK-105" },
            { done: "تحقق: إيقاف خصومات ديون 14+", why: "قاعدة آلية نفذت على النور والبنوك" },
          ].map((x) => (
            <Card key={x.done} className="mb-2 py-3">
              <div className="text-[13px] text-stone-700">
                <b className={x.done.includes("لم") ? "text-red-700" : "text-emerald-700"}>{x.done}</b> — {x.why}
              </div>
            </Card>
          ))}

          <ScreenHeader title="ماذا يفعل كل مندوب غداً — جاهز للإرسال بضغطة" />
          <Card className="mb-2">
            <ul className="space-y-1.5">
              {reps.map((r) => (
                <li key={r.id} className="text-[13px] leading-6 text-stone-600">
                  <b className="text-stone-800">{r.name}</b> ({r.region}): {r.priorityPlan[0].action}
                  {r.priorityPlan[1] ? ` — ثم ${r.priorityPlan[1].action}` : ""}.
                </li>
              ))}
            </ul>
            <Button
              className="mt-3 h-9 w-full bg-emerald-600 hover:bg-emerald-700"
              onClick={() => toast.success("أُرسلت خطط الغد للمندوبين الخمسة — كل خططة مع أولوياتها وأسبابها")}
            >
              <Send className="me-1 h-4 w-4" /> أرسل خطط الغد للجميع (بضغطة واحدة)
            </Button>
          </Card>
        </>
      )}
    </div>
  );
}
