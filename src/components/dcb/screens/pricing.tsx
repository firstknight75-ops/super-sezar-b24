"use client";
// الشاشة 8: الأسعار والعروض — التجاري (ضمن سلطته)، المالك (موافقات فقط)، المالي (الخصومات 7-12%)
import { priceRisks, discountRequests, promotions, priceChangeLog, fmt, offerLessons } from "@/lib/dcb/data";
import { priceCompare, discountImpact } from "@/lib/dcb/chart-data";
import { Card, DecisionRow, ScreenHeader } from "@/components/dcb/bits";
import { PriceCompareChart, DiscountImpactChart, ChartCard } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import type { Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function PricingScreen({ role, openCore }: { role: Role; openCore: () => void }) {
  const { discountsState, decideDiscount } = useDcb();

  const visibleDiscounts = discountRequests.filter((d) => {
    if (role === "commercial") return d.target === "commercial";
    if (role === "finance") return d.target === "finance" || d.target === "gm";
    return d.target === "gm";
  });

  return (
    <div>
      <ScreenHeader
        title={role === "gm" ? "الأسعار والعروض — موافقاتك فقط" : "الأسعار والعروض"}
        purpose={
          role === "commercial"
            ? "جدول الخطر السعري فقط (المنتجات التي يهدد فرقها مبيعاتك) + طلبات خصم محسوبة مسبقاً تقررها فوراً ضمن سلطتك."
            : role === "finance"
              ? "طلبات الخصم 7–12% تصل إليك محسوبة: الكلفة، الربح قبل/بعد، العميل، المدة. ومراقبة أن خصومات التجاري لا تخرج عن السياسة."
              : "لا ترى إلا ما فوق سقوف الفريق: خصم > 12% وتغييرات أسعار استراتيجية."
        }
      />

      <button type="button" className="my-3 rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800" onClick={openCore}>احسب حساسية السعر في مختبر العقل</button>

      {role !== "gm" && (
        <>
          <ChartCard title="سعرنا مقابل المنافس — المنتجات المهددة فقط" hint="د.ع — لا نعرض الأسعار السليمة">
            <PriceCompareChart data={priceCompare} />
          </ChartCard>

          <ChartCard title="أثر طلبات الخصم المعلقة على الربح" hint="مليون د.ع — قبل الخصم مقابل بعده">
            <DiscountImpactChart data={discountImpact} />
          </ChartCard>

          <ScreenHeader title="جدول الخطر السعري" hint="لا نعرض الأسعار السليمة — الخطر فقط" />
          {priceRisks.map((p) => (
            <Card key={p.id} severity={p.salesTrendPct <= -10 ? "red" : p.gapPct > 0 && p.salesTrendPct < 0 ? "yellow" : "green"} className="mb-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <b className="text-[13px] text-stone-800">{p.product}</b>
                  <span className="text-[11px] text-stone-400"> — {p.region}</span>
                </div>
                <span className="text-[12px] tabular-nums">
                  سعرنا {fmt(p.ourPrice)} / منافس {fmt(p.competitorPrice)} ={" "}
                  <b className={p.gapPct > 0 ? "text-red-700" : "text-emerald-600"}>
                    نحن {p.gapPct > 0 ? `أغلى ${p.gapPct}%` : `أرخص ${Math.abs(p.gapPct)}%`}
                  </b>
                  {" — مبيعات "}
                  <b className={p.salesTrendPct < 0 ? "text-red-700" : "text-emerald-600"}>{p.salesTrendPct > 0 ? `+${p.salesTrendPct}%` : `${p.salesTrendPct}%`}</b>
                </span>
              </div>
              <p className="mt-1 text-[12px] text-stone-500">{p.verdict}</p>
            </Card>
          ))}
        </>
      )}

      <ScreenHeader
        title={role === "commercial" ? "طلبات الخصم الواردة من المندوبين — محسوبة، أقرر فوراً" : "طلبات الخصم"}
        hint={role === "commercial" ? "سلطتك: حتى 7%" : role === "finance" ? "صلاحيتك: 7–12%" : "فوق 12% لك وحده"}
      />
      {visibleDiscounts.length === 0 && (
        <Card className="text-center text-emerald-700">لا طلبات خصم معلقة في نطاقك.</Card>
      )}
      {visibleDiscounts.map((d) => {
        const st = discountsState[d.id];
        return (
          <Card key={d.id} severity={d.target === "gm" && d.discountPct > 12 ? "yellow" : d.profitAfter <= d.cost * 1.2 ? "yellow" : "green"} className="mb-2">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[13px] text-stone-800">خصم {d.discountPct}%</b>
              <span className="text-[12px] text-stone-600">— {d.product} / {d.customer}</span>
              <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-500">طلب من: {d.from}</Badge>
              <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-500">المدة: {d.durationDays} يوم</Badge>
            </div>
            <p className="mt-1 text-[12px] tabular-nums">
              <span className="text-stone-500">الكلفة: </span>
              <b className="text-amber-700">{fmt(d.cost)}</b>
              <span className="text-stone-500"> د.ع — الربح قبل الخصم: </span>
              <b className="text-stone-700">{fmt(d.profitBefore)}</b>
              <span className="text-stone-500"> ← بعده: </span>
              <b className={d.profitAfter > d.cost * 1.2 ? "text-emerald-600" : "text-red-700"}>{fmt(d.profitAfter)}</b>
            </p>
            {d.policyNote && <p className="mt-1 text-[11px] leading-5 text-stone-400">{d.policyNote}</p>}
            {d.target === "gm" && d.discountPct > 12 && (
              <p className="mt-1 text-[11px] text-amber-700">
                حماية آلية: لا هامش تحت 5% إلا بموافقة المالك — تفاصيل الهامش بعد الخصم في الملاحظة أعلاه.
              </p>
            )}
            {role === "commercial" && d.target === "commercial" && (
              <DecisionRow
                decided={st === "approved" ? "approved" : st === "rejected" ? "rejected" : undefined}
                onApprove={() => decideDiscount(d.id, "approved", `خصم ${d.discountPct}% — ${d.customer}`)}
                onReject={() => decideDiscount(d.id, "rejected", `خصم ${d.discountPct}% — ${d.customer}`)}
                onChange={() =>
                  toast("غيّر: عدّل نسبة أو مدة العرض — المحرك يعيد الحساب فوراً")
                }
              />
            )}
            {role === "finance" && d.target === "finance" && (
              <DecisionRow
                decided={st === "approved" ? "approved" : st === "rejected" ? "rejected" : undefined}
                onApprove={() => decideDiscount(d.id, "approved", `خصم ${d.discountPct}% — ${d.customer}`)}
                onReject={() => decideDiscount(d.id, "rejected", `خصم ${d.discountPct}% — ${d.customer}`)}
              />
            )}
            {role === "gm" && (
              <DecisionRow
                decided={st === "approved" ? "approved" : st === "rejected" ? "rejected" : undefined}
                onApprove={() => decideDiscount(d.id, "approved", `خصم ${d.discountPct}% — ${d.customer}`)}
                onReject={() => decideDiscount(d.id, "rejected", `خصم ${d.discountPct}% — ${d.customer}`)}
              />
            )}
          </Card>
        );
      })}

      {role !== "gm" && (
        <>
          <ScreenHeader title="تقييم العروض — بعنا كم وربحنا كم: هل استحق؟" />
          {promotions.map((p) => (
            <Card key={p.id} className="mb-2 py-3" severity={p.decision === "stop" ? "red" : p.decision === "renew" ? "green" : "yellow"}>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <b className="text-[13px] text-stone-800">{p.name}</b>
                <span className="text-[12px] tabular-nums">
                  <span className="text-stone-500">كلفت </span>
                  <b className="text-amber-700">{fmt(p.spent)}</b>
                  <span className="text-stone-500"> — ربح </span>
                  <b className="text-emerald-600">{fmt(p.earned)}</b>
                  {p.successChance !== undefined && (
                    <>
                      <span className="text-stone-500"> — احتمال النجاح </span>
                      <b className={p.successChance >= 60 ? "text-emerald-600" : "text-red-600"}>{p.successChance}%</b>
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-stone-600">{p.verdict}</p>
              {p.learning && <p className="mt-0.5 text-[11.5px] leading-5 text-teal-700">تعلم العروض: {p.learning}</p>}
              <div className="mt-1 flex gap-2">
                <Badge variant="outline" className={`text-[10px] ${p.decision === "renew" ? "border-emerald-300 text-emerald-700" : p.decision === "stop" ? "border-red-300 text-red-700" : "border-amber-400 text-amber-700"}`}>
                  قرار آلي: {p.decision === "renew" ? "تجديد" : p.decision === "stop" ? "إيقاف" : "مراقبة بعد 7 أيام"}
                </Badge>
                <p className="text-[11px] text-stone-400">
                  قاعدة الحماية: أي عرض يجب أن يحقق مبيعات تغطي كلفته + 20% وإلا يُرفض آلياً.
                </p>
              </div>
            </Card>
          ))}

          <ScreenHeader title="تعلم العروض — النجاح يتكرر حيث نجح، والفشل لا يتكرر" />
          {offerLessons.map((l, i) => (
            <Card key={i} className="mb-2 py-3" severity={l.tone === "green" ? "green" : "red"}>
              <p className={`text-[12.5px] leading-6 ${l.tone === "green" ? "text-emerald-700" : "text-red-700"}`}>{l.lesson}</p>
            </Card>
          ))}

          <ScreenHeader title="سجل كل تغيير سعري — من طلب، من وافق، النتيجة" />
          {priceChangeLog.map((l, i) => (
            <Card key={i} className="mb-2 py-3">
              <div className="text-[12px] text-stone-600">
                <b>{l.at}</b> — {l.who}: {l.what}
              </div>
              <p className="text-[11px] text-stone-400">النتيجة: {l.result}</p>
            </Card>
          ))}

          {/* قرار الختام — لا شاشة للاطلاع */}
          <ScreenHeader title="قرار الختام على آخر طلب في نطاقك" />
          {(() => {
            const pending = visibleDiscounts.find((d) => d.target === role && !discountsState[d.id]);
            const decidedCount = visibleDiscounts.filter((d) => d.target === role && discountsState[d.id]).length;
            if (!pending) {
              return (
                <Card className="text-center text-emerald-700">
                  قررت كل طلبات الخصم في نطاقك ({decidedCount}) — لا شيء معلق.
                </Card>
              );
            }
            return (
              <Card severity="yellow">
                <p className="text-[13px] leading-6 text-stone-700">
                  آخر طلب معلق: خصم <b>{pending.discountPct}%</b> لـ<b>{pending.customer}</b> — كلفته{" "}
                  <b className="tabular-nums">{fmt(pending.cost)}</b> د.ع وربحه بعد الخصم{" "}
                  <b className="tabular-nums">{fmt(pending.profitAfter)}</b> د.ع خلال {pending.durationDays} يوم.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => decideDiscount(pending.id, "approved", `خصم ${pending.discountPct}% — ${pending.customer}`)}
                  >
                    اعتمد الطلب
                  </Button>
                  <Button
                    variant="outline"
                    className="h-9 flex-1 border-red-300 text-red-700 hover:bg-red-50"
                    onClick={() => decideDiscount(pending.id, "rejected", `خصم ${pending.discountPct}% — ${pending.customer}`)}
                  >
                    ارفض الطلب
                  </Button>
                </div>
              </Card>
            );
          })()}
        </>
      )}
    </div>
  );
}
