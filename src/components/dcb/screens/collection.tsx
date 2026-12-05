"use client";
// الشاشة 10: التحصيل والائتمان — المالي كامل، التجاري ملخص، المالك الخطرة فقط
import { debts, bouncedChecks, collectionRatio, fmt, financeDashboard } from "@/lib/dcb/data";
import { debtAging, sales7d } from "@/lib/dcb/chart-data";
import { Card, DecisionRow, ScreenHeader } from "@/components/dcb/bits";
import { DebtAgingChart, ChartCard, StackedBar, SalesCollectionTrendChart, GaugeRing } from "@/components/dcb/charts";
import type { DebtRecord, Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const bucketMeta: Record<DebtRecord["bucket"], { t: string; c: string }> = {
  normal: { t: "طبيعي", c: "border-emerald-300 text-emerald-700" },
  d7: { t: "متأخر 7", c: "border-amber-400 text-amber-700" },
  d14: { t: "متأخر 14", c: "border-amber-400 text-amber-800" },
  d30: { t: "متأخر 30", c: "border-amber-500 text-amber-800" },
  risky: { t: "خطرة", c: "border-red-400 text-red-700" },
};

export function CollectionScreen({ role }: { role: Role }) {
  const list = debts.filter((d) =>
    role === "finance" ? true : role === "gm" ? d.bucket === "risky" || d.daysLate >= 27 : d.bucket !== "normal"
  );
  const f = financeDashboard;
  const collPct = Math.round((f.collectionToday / f.collectionDue) * 100);

  return (
    <div>
      <ScreenHeader
        title={role === "gm" ? "الديون الخطرة فقط" : role === "commercial" ? "التحصيل — ملخصك" : "التحصيل والائتمان"}
        purpose={
          role === "finance"
            ? "أعمار الديون لكل عميل + قواعد آلية: 7 يوم تنبيه مندوب، 14 يوم تنبيه تجاري وإيقاف خصومات، 30 يوم إيقاف آجل — وإعادة البيع بموافقتك فقط."
            : role === "commercial"
              ? "ما يلمس عملائك: من تجمد آجله ومن على قائمة تحصيل اليوم."
              : "لا ترى إلا الخطرة: ديون كبار العملاء المتأخرة 30+ يوم."
        }
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title="أعمار الديون — التوزيع الكلي" hint="مليون د.ع — الأخضر طبيعي، الأحمر خطرة">
          <DebtAgingChart data={debtAging} />
        </ChartCard>
        <ChartCard title="المبيعات مقابل التحصيل — اتجاه 6 أيام" hint="مليون د.ع — الفجوة بين الخطين نقد عالق">
          <SalesCollectionTrendChart data={sales7d} />
        </ChartCard>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <ChartCard title="تركيب الذمم الكلية — 39.8م د.ع" hint="كل فئة أعمرها حسب خطورتها">
          <StackedBar slices={debtAging.map((d) => ({ label: d.bucket, value: d.amount, color: d.fill }))} />
        </ChartCard>
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3">
          <GaugeRing value={collPct} label="تحصيل اليوم من المستحق" color={collPct >= 80 ? "#2b7a50" : "#9a6a08"} />
          <GaugeRing
            value={Math.round(
              (debtAging[4].amount / debtAging.reduce((s, b) => s + b.amount, 0)) * 100
            )}
            label="حصة الديون الخطرة"
            color="#b0213a"
          />
        </div>
      </div>

      <ScreenHeader title="أعمار الديون" hint="لكل عميل: المبلغ وأيام التأخير والإجراء الآلي" />
      {list.map((d) => (
        <Card key={d.id} severity={d.bucket === "risky" || d.bucket === "d30" ? "red" : d.bucket === "normal" ? "green" : "yellow"} className="mb-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <b className="text-[13px] text-stone-800">{d.customer}</b>
              {d.isTop10 && <Badge variant="outline" className="text-[10px] border-yellow-500 text-yellow-700">من كبار العشرة</Badge>}
              <Badge variant="outline" className={`text-[10px] ${bucketMeta[d.bucket].c}`}>{bucketMeta[d.bucket].t}</Badge>
            </div>
            <span className="text-[12px] tabular-nums">
              <b className={d.bucket === "risky" ? "text-red-600" : "text-stone-700"}>{fmt(d.amount)}</b>
              <span className="text-stone-400"> د.ع — {d.daysLate} يوم تأخير</span>
            </span>
          </div>
          <p className="mt-1 text-[11px] text-stone-500">{d.autoAction}</p>
          {d.limitUsedPct !== undefined && (
            <div className="mt-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-[11.5px] tabular-nums">
              <span className="text-stone-500">سقف الائتمان المستخدم: </span>
              <b className={d.limitUsedPct >= 90 ? "text-red-600" : d.limitUsedPct >= 75 ? "text-amber-700" : "text-emerald-600"}>{d.limitUsedPct}%</b>
              <span className="text-stone-500"> — متبقي من السقف: </span>
              <b className="text-stone-700">{fmt(d.limitLeft ?? 0)} د.ع</b>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200">
                <div
                  className={`h-full rounded-full ${d.limitUsedPct >= 90 ? "bg-red-500" : d.limitUsedPct >= 75 ? "bg-amber-400" : "bg-emerald-500"}`}
                  style={{ width: `${Math.min(100, d.limitUsedPct)}%` }}
                />
              </div>
            </div>
          )}
          {role === "finance" && (d.bucket === "risky" || d.bucket === "d30") && (
            <DecisionRow
              onApprove={() => toast.success(`سمحت بإعادة البيع الآجل لـ${d.customer} — وُثّق القرار باسمك`)}
              onReject={() => toast.error(`بقيت قاعدة الإيقاف فعالة على ${d.customer}`)}
            />
          )}
        </Card>
      ))}

      {role !== "gm" && (
        <>
          <ScreenHeader title="خطة تحصيل اليوم لكل مندوب" hint="ترسل للمندوب صباحاً — بالأولوية" />
          {collectionRatio.slice(0, 5).map((c) => {
            // نسبة التحصيل من الآجل المباع — نفس تعريف cashRisks (حصّل ÷ باع آجلاً)
            const ratio = Math.round((c.collected / c.sold) * 100);
            return (
              <Card key={c.rep} className="mb-2 py-3">
                <div className="flex items-center justify-between text-[12px] tabular-nums">
                  <b className="text-[13px] text-stone-800">{c.rep}</b>
                  <span>
                    باع بالآجل <b className="text-stone-700">{fmt(c.sold)}</b> ← حصّل{" "}
                    <b className={c.collected >= c.sold ? "text-emerald-600" : "text-amber-700"}>{fmt(c.collected)}</b>
                    {" "}← بقي <b className="text-red-700">{fmt(Math.max(0, c.sold - c.collected))}</b>
                    <span className="text-stone-400"> (نسبة التحصيل من الآجل {ratio}%{" — "}{ratio >= 100 ? "حصّل ديناً قديماً أيضاً" : ratio >= 61 ? "ضمن المعدل المقبول" : "متدنٍ — على قائمة المخاطر"})</span>
                  </span>
                </div>
              </Card>
            );
          })}

          <ScreenHeader title="كاشف «يشتري كثيراً ويدفع قليلاً»" />
          <Card severity="red" className="mb-2 py-3">
            <div className="text-[13px] text-stone-700">
              <b>ماركت الرافدين</b> — 3 أشهر متتالية: مشتريات 5.2م/شهر مقابل سداد 2.1م/شهر →{" "}
              <b className="text-red-700">خُفّض السقف تلقائياً 40%</b> والآجل مجمد.
            </div>
          </Card>

          <ScreenHeader title="الشيكات المرتجعة" hint="تنبيه فوري + إيقاف آلي" />
          {bouncedChecks.map((b) => (
            <Card key={b.id} severity="red" className="mb-2">
              <div className="flex items-center justify-between">
                <b className="text-[13px] text-stone-800">{b.customer}</b>
                <span className="text-[12px] tabular-nums text-red-700">
                  <b>{fmt(b.value)}</b> د.ع — {b.at}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-stone-500">{b.autoAction}</p>
            </Card>
          ))}

          {role === "finance" && (
            <>
              <ScreenHeader title="اقتراحات سقف الائتمان — مبنية على سلوك الدفع الفعلي" />
              {[
                { c: "مخازن الدورة للتموين", s: "خفض من 3.4م إلى 2م", why: "شيك مرتجع 1.45م + آجل مجمد آلياً", up: false, id: "C7" },
                { c: "بقالة النور (طلب زيادة 60%)", s: "المحرك وافق بزيادة إلى 4م", why: "6 أشهر دفع منضبط — لكن قراره فوق سقفك", up: true, id: "C2b" },
                { c: "محل النخيل (جديد)", s: "سقف أولي 500 ألف", why: "عميل جديد — يتدرج مع الثبات", up: false, id: "C6" },
              ].map((r) => (
                <Card key={r.id} className="mb-2 py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <b className="text-[13px] text-stone-800">{r.c}</b>
                      <span className="text-[12px] text-stone-600"> — {r.s} ({r.why})</span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 border-emerald-300 text-emerald-700"
                      onClick={() => toast.success(`قرار السقف وُثّق: ${r.c}`)}
                    >
                      وثّق القرار
                    </Button>
                  </div>
                </Card>
              ))}
            </>
          )}
        </>
      )}

      {/* قرار الختام — لا شاشة للاطلاع */}
      <ScreenHeader title="قرار الختام" />
      <Card severity="red">
        <p className="text-[13px] leading-6 text-stone-700">
          ماركت الرافدين: 6.4م د.ع متأخرة 34 يوم — سقف مستخدم 100%.
          {role === "finance"
            ? " قرارك: تبقى قاعدة الإيقاف أم تعيد البيع الآجل بموجب شيك مؤكد؟"
            : " قرار اليوم: خطة تحصيل عاجلة أم تحويل للمالي لتجميد كامل؟"}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
            onClick={() =>
              role === "finance"
                ? toast.success("أعدت البيع الآجل بموجب شيك مؤكد — وُثّق القرار باسمك في سجل السقوف")
                : toast.success("حوّلت الخطة العاجلة للمندوب حسين — موعد التحصيل اليوم قبل 4:00 م")
            }
          >
            {role === "finance" ? "أعد البيع بشيك مؤكد" : "نفّذ خطة التحصيل اليوم"}
          </Button>
          <Button
            variant="outline"
            className="h-9 flex-1 border-stone-300"
            onClick={() => toast.info("بقيت قاعدة الإيقاف فعالة — تُراجع آلياً بعد سداد الفقرة الأولى")}
          >
            ابقِ الإيقاف فعالاً
          </Button>
        </div>
      </Card>
    </div>
  );
}
