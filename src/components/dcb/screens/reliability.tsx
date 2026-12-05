"use client";
// شاشة 14: موثوقية البيانات — تظهر في كل حساب (مالك، تجاري، مالي، مدير تطبيق)
// تجيب: كم أثق بما أقرأ؟ وما الذي يجب توفره من بيانات لترفع النسبة؟
import { reliabilityFeeds, reliabilityOverall } from "@/lib/dcb/data";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import { ReliabilityCoverageChart, ChartCard, GaugeRing } from "@/components/dcb/charts";
import type { ReliabilityFeed } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ShieldCheck, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function ReliabilityScreen() {
  const weak = reliabilityFeeds
    .filter((f) => f.status === "partial")
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 5);
  const chartData = reliabilityFeeds.map((f) => ({ name: f.name, coverage: f.coverage }));
  const topGain = weak.reduce((s, f) => s + f.gain, 0);

  return (
    <div>
      <ScreenHeader
        title="موثوقية البيانات"
        purpose="كل رقم يقرأه في هذا التطبيق له نسبة ثقة. هنا ترى النسبة العامة، وتغذياتها، وما الذي يجب توفره من بيانات لترفعها."
      />

      {/* النسبة العامة + حلقة قياس */}
      <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
        <Card className={cn("mb-0", reliabilityOverall >= 90 ? "border-emerald-300" : reliabilityOverall >= 80 ? "border-amber-400" : "border-red-300")}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className={cn("h-5 w-5", reliabilityOverall >= 90 ? "text-emerald-600" : reliabilityOverall >= 80 ? "text-amber-600" : "text-red-600")} />
            <b className="text-[13px] text-stone-800">موثوقية البيانات العامة</b>
          </div>
          <span className={cn(
            "text-2xl font-extrabold tabular-nums",
            reliabilityOverall >= 90 ? "text-emerald-600" : reliabilityOverall >= 80 ? "text-amber-700" : "text-red-600"
          )}>
            {reliabilityOverall}%
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-6 text-stone-600">
          متوسط مرجّح لتغطية {reliabilityFeeds.length} تغذيات بيانات. المبيعات والمرتجعات ممتازة (مربوطة بـ ERP)،
          لكن <b className="text-red-600">أسعار المنافسين وجرد اللوت هما الفجوة الأكبر</b> — فإذا قرأت حكماً سعرياً أو توصية إتلاف، اقرأها بعين حذرة.
        </p>
        <div className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-[11px] leading-5 text-stone-500">
          قاعدة ثابتة: أي توصية مبنية على تغذية تغطيتها أقل من 70% تُعلَّم آلياً بـ<b className="text-amber-700">«موثوقية منخفضة»</b> وتظهر العلامة في سلة الموافقات.
        </div>
        </Card>
        <div className="grid place-items-center rounded-xl border border-stone-200 bg-white p-4">
          <GaugeRing
            value={reliabilityOverall}
            label="الموثوقية العامة المرجّحة"
            color={reliabilityOverall >= 90 ? "#2b7a50" : reliabilityOverall >= 80 ? "#9a6a08" : "#b0213a"}
            size={130}
          />
          <div className="mt-1 text-center text-[11px] text-stone-400">
            المبيعات والمرتجعات مربوطة بـ ERP — الفجوة الأكبر أسعار المنافسين
          </div>
        </div>
      </div>
      <ChartCard title="تغطية كل تغذية بيانات" hint="الخط الأخضر 90% = ممتاز | الأحمر 70% = حد الخطر">
        <ReliabilityCoverageChart data={chartData} />
      </ChartCard>

      {/* ماذا يستلزم لرفع النسبة — أولويات الأثر */}
      <ScreenHeader title="ماذا يستلزم لرفع النسبة؟" hint="مرتبة بقيمة الأثر على النسبة العامة" count={`أعلى أثر متاح: +${topGain}%`} />
      {weak.map((f) => (
        <FeedNeedCard key={f.id} f={f} />
      ))}

      <Card className="mt-3 bg-stone-50">
        <div className="flex items-start gap-2 text-[12px] leading-6 text-stone-600">
          <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div>
            <b className="text-stone-800">إذا استُكملت الفجوات الخمس أعلاه</b> ترتفع الموثوقية العامة إلى{" "}
            <b className="text-emerald-700 tabular-nums">{Math.min(99, reliabilityOverall + topGain)}%</b> —
            وكل نقطة موثوقية تعني توصيات أجرأ وأسرع: المحرك لا يتراجع عن اقتراح متعثر لأن بياناته مؤكدة.
            <br />المسؤول عن الاستكمال: <b>مدير التطبيق</b> (شاشة مصادر البيانات) + المندوبون (قوالب المسح والتحديث الشهرية).
          </div>
        </div>
      </Card>

      {/* قرار الختام — لا شاشة للاطلاع */}
      <ScreenHeader title="قرار على الفجوة الأكبر" />
      <Card severity="yellow">
        <p className="text-[13px] leading-6 text-stone-700">
          {weak[0] ? (
            <>
              الفجوة ذات الأثر الأعلى الآن: <b>{weak[0].name}</b> (تغطية {weak[0].coverage}%) — استكمالها يضيف{" "}
              <b className="text-emerald-700">+{weak[0].gain}%</b> على الموثوقية العامة خلال {weak[0].gain > 5 ? "30" : "14"} يوماً.
            </>
          ) : (
            "لا فجوات كبيرة — التغطية ممتازة."
          )}
        </p>
        {weak[0] && (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button
              className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => toast.success(`حوّلت استكمال «${weak[0].name}» إلى مهمة على مدير التطبيق مع موعد واضح`)}
            >
              حوّل الاستكمال إلى مهمة
            </Button>
            <Button
              variant="outline"
              className="h-9 flex-1 border-stone-300"
              onClick={() => toast.info("أُرسل الطلب لشاشة مصادر البيانات — يظهر في قائمة تغذيات مرتقبة")}
            >
              أرسل لمدير التطبيق
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function FeedNeedCard({ f }: { f: ReliabilityFeed }) {
  return (
    <Card className={cn("mb-2", f.coverage < 70 ? "border-red-300" : f.coverage < 90 ? "border-amber-400" : "border-emerald-300")}>
      <div className="flex items-center justify-between gap-2">
        <b className="text-[13px] text-stone-800">{f.name}</b>
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className={cn(
            "text-[10px] tabular-nums",
            f.coverage >= 90 ? "border-emerald-300 text-emerald-700" : f.coverage >= 70 ? "border-amber-400 text-amber-700" : "border-red-300 text-red-600"
          )}>
            تغطية {f.coverage}%
          </Badge>
          {f.gain > 0 && (
            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-[10px] text-emerald-700 tabular-nums">
              +{f.gain}% على العامة
            </Badge>
          )}
        </div>
      </div>
      <div className="mt-1 space-y-0.5 text-[12px] leading-6">
        <div className="text-stone-500">المصدر اليوم: {f.source} — الوزن في المتوسط: {f.weight}%</div>
        <div className="text-red-700">الفجوة: {f.gap}</div>
        <div className="text-emerald-700">ما يستلزمه رفع النسبة: {f.need}</div>
        <div className="text-[11px] text-stone-400">تتأثر قرارات: {f.affects}</div>
      </div>
    </Card>
  );
}
