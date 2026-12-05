"use client";
// الشاشة 6: المندوبون والزيارات — التجاري فقط
import { useState } from "react";
import { reps, marketCoverage, fmt, scale } from "@/lib/dcb/data";
import { repPerf } from "@/lib/dcb/chart-data";
import { Card, ScreenHeader, sevDot, sevText } from "@/components/dcb/bits";
import { RepAchievementChart, CollectionVsCreditChart, VisitsHeatmap, GaugeRing, ChartCard } from "@/components/dcb/charts";
import { visitHeat, visitDays } from "@/lib/dcb/chart-data";
import { useDcb } from "@/lib/dcb/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Send, EyeOff, MapPinned, Award, MessageCircle, CheckSquare, Square } from "lucide-react";

export function RepsScreen() {
  const R = reps;
  const filters = useDcb((s) => s.filters);
  // تأكيد الزيارة — تُسجل في خطة اليوم فوراً
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const toggleVisit = (key: string, customer: string) => {
    setVisited((prev) => {
      const n = new Set(prev);
      if (n.has(key)) {
        n.delete(key);
        toast("أُلغي تأكيد الزيارة: " + customer);
      } else {
        n.add(key);
        toast.success(`تمت الزيارة — سُجلت في خطة اليوم: ${customer}`);
      }
      return n;
    });
  };

  // مندوب اليوم: أعلى إنجاز من الهدف
  const best = [...R].sort((a, b) => b.achieved / b.target - a.achieved / a.target)[0];
  const bestPct = Math.round((best.achieved / best.target) * 100);

  const term = filters.search.trim();
  const shown = term
    ? R.filter((r) => r.name.includes(term) || r.region.includes(term) || r.priorityPlan.some((p) => p.customer.includes(term)))
    : R;

  return (
    <div>
      <ScreenHeader
        title="المندوبون والزيارات"
        purpose="قائمة حية بأرقام لا بانطباع. من يحتاج تدريباً ومن يحتاج تحفيزاً ومن يحتاج مراقبة — والأرقام تحسم."
      />

      {/* مندوب اليوم — بطاقة واحدة، قرار واحد */}
      <Card severity="green" className="mb-3 border-emerald-300">
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50">
            <Award className="h-6 w-6 text-emerald-600" />
          </div>
          <div className="min-w-[180px] flex-1">
            <div className="text-[11px] font-bold text-emerald-700">مندوب اليوم</div>
            <h3 className="text-[16px] font-extrabold text-stone-800">{best.name} — {best.region}</h3>
            <p className="mt-0.5 text-[12px] tabular-nums text-stone-500">
              حقق {bestPct}% من هدف اليوم • {best.doneVisits} زيارة من {best.plannedVisits} • تحصيل {fmt(best.collected)} د.ع
            </p>
          </div>
          <Button
            size="sm"
            className="h-8 bg-emerald-600 hover:bg-emerald-700"
            onClick={() => toast.success(`اعتُمدت خطة زيارات ${best.name} — أُرسلت له فوراً`)}
          >
            <Send className="mr-1 h-3.5 w-3.5" /> اعتمد خطة زياراته
          </Button>
        </div>
      </Card>

      <p className="mb-2 text-[12px] text-stone-500">
        تغطية اليوم: نزور {scale.activeShops} محل من {scale.shops} — <b className="text-red-700">الباقي بلا زيارة</b>.
      </p>

      {shown.map((r) => {
        const pct = Math.round((r.achieved / r.target) * 100);
        const collPct = Math.round((r.collected / r.collectionTarget) * 100);
        return (
          <Card key={r.id} severity={r.status} className="mb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${sevDot[r.status]}`} />
                <h3 className="text-[14px] font-bold text-stone-800">{r.name}</h3>
                <span className="text-[11px] text-stone-400">— {r.region}</span>
              </div>
              <Badge variant="outline" className={`text-[11px] tabular-nums ${sevText[r.status]} border-transparent`}>
                {pct}% من الهدف
              </Badge>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 text-[12px] tabular-nums sm:grid-cols-5">
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <div className="text-[10px] text-stone-400">الهدف اليومي</div>
                <div className="font-bold text-stone-700">{fmt(r.target)}</div>
              </div>
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <div className="text-[10px] text-stone-400">المحقق</div>
                <div className={`font-bold ${pct >= 90 ? "text-emerald-600" : pct >= 70 ? "text-amber-700" : "text-red-600"}`}>{fmt(r.achieved)}</div>
              </div>
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <div className="text-[10px] text-stone-400">الزيارات مخطط/منفذ</div>
                <div className="font-bold text-stone-700">{r.plannedVisits} / {r.doneVisits}</div>
              </div>
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <div className="text-[10px] text-stone-400">التحصيل ({collPct}%)</div>
                <div className="font-bold text-stone-700">{fmt(r.collected)}</div>
              </div>
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <div className="text-[10px] text-stone-400">عملاء جدد</div>
                <div className="font-bold text-stone-700">{r.newCustomers}</div>
              </div>
            </div>

            {r.below70At2pm && (
              <div className="mt-2 rounded-lg border border-red-300 bg-red-50 p-2 text-[12px] text-red-700">
                قاعدة الـ70%: كان تحت 70% عند 2:00 ظهراً — أُرسل تنبيه لحظي وقتها.
              </div>
            )}
            {r.fakeVisitFlag && (
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[12px] text-amber-700">
                كاشف الزيارة الوهمية: {r.fakeVisitFlag}
              </div>
            )}

            <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-stone-600">خطة اليوم — مرتبة بأولوية المحرك (المهدد ← الكبير ← التحصيل ← الجديد):</div>
                <span className="text-[10.5px] tabular-nums text-stone-400">
                  {r.priorityPlan.filter((p) => visited.has(`${r.id}-${p.order}`)).length} / {r.priorityPlan.length} زيارات مكتملة
                </span>
              </div>
              <ul className="mt-1 space-y-1.5">
                {r.priorityPlan.map((p) => {
                  const key = `${r.id}-${p.order}`;
                  const isDone = visited.has(key);
                  return (
                    <li key={p.order} className={`rounded-lg border p-2 text-[12px] leading-5 ${isDone ? "border-emerald-200 bg-emerald-50" : "border-stone-200 bg-white"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-stone-600">
                          <b className="text-stone-700">{p.order}. {p.customer}</b> — السبب: {p.reason} ← المطلوب: {p.action}
                        </span>
                        <button
                          onClick={() => toggleVisit(key, p.customer)}
                          className="flex shrink-0 items-center gap-1 text-[11px] font-bold"
                          aria-pressed={isDone}
                        >
                          {isDone ? <CheckSquare className="h-4 w-4 text-emerald-600" /> : <Square className="h-4 w-4 text-stone-400" />}
                          <span className={isDone ? "text-emerald-700" : "text-stone-400"}>تمت</span>
                        </button>
                      </div>
                      {p.script && (
                        <p className="mt-1 flex items-start gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11.5px] leading-5 text-amber-900">
                          <MessageCircle className="mr-0.5 mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>
                            <b>ماذا تقول له: </b>
                            {p.script}
                          </span>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 h-7 border-emerald-300 text-emerald-700"
                onClick={() => toast.success(`أُرسل تقييم اليوم إلى ${r.name} مع خطة الغد`)}
              >
                <Send className="mr-1 h-3.5 w-3.5" /> أرسل تقييم اليوم (بضغطة واحدة)
              </Button>
            </div>
          </Card>
        );
      })}

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title="إنجاز المندوبين مقابل الهدف" hint="% من الهدف — الخط البرتقالي عند 70%">
          <RepAchievementChart data={repPerf} />
        </ChartCard>
        <ChartCard title="التحصيل مقابل البيع الآجل" hint="% — التحصيل فوق 100 يعني حصّل ديناً قديماً">
          <CollectionVsCreditChart data={repPerf} />
        </ChartCard>
      </div>

      <ChartCard title="كثافة الزيارات — مندوب × يوم الأسبوع" hint="الخانة الفاتحة = يوم ضعيف يستحق سؤال">
        <VisitsHeatmap rows={visitHeat} days={visitDays} />
      </ChartCard>

      <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-3 lg:grid-cols-4">
        <GaugeRing
          value={Math.round((R.reduce((s, r) => s + r.doneVisits, 0) / R.reduce((s, r) => s + r.plannedVisits, 0)) * 100)}
          label="الزيارات المنفذة من المخططة"
          color="#1e5a7a"
        />
        <GaugeRing
          value={Math.round((marketCoverage.visited / marketCoverage.shops) * 100)}
          label={`تغطية ${marketCoverage.region}`}
          color="#b0213a"
        />
        <GaugeRing
          value={Math.round((R.reduce((s, r) => s + r.collected, 0) / R.reduce((s, r) => s + r.collectionTarget, 0)) * 100)}
          label="التحصيل من المستحق"
          color="#2b7a50"
        />
        <GaugeRing
          value={Math.round((R.reduce((s, r) => s + r.newCustomers, 0) / 10) * 100)}
          label="عملاء جدد (هدف 10)"
          color="#a8832a"
        />
      </div>

      <Card className="mt-3 border-stone-300">
        <div className="flex items-center gap-2 text-[13px] font-bold text-stone-700">
          <MapPinned className="h-4 w-4 text-emerald-600" /> تغطية السوق — {marketCoverage.region}
        </div>
        <p className="mt-1 text-[12px] tabular-nums text-stone-600">
          {marketCoverage.shops} محل في المنطقة ← نزور {marketCoverage.visited} ←{" "}
          <b className="text-red-700">لا نزوره أبداً: {marketCoverage.neverVisited}</b>
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {marketCoverage.missingShops.map((s) => (
            <Badge key={s} variant="outline" className="text-[10px] border-red-300 text-red-700">
              <EyeOff className="mr-1 h-3 w-3" /> {s}
            </Badge>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-2 h-7 border-emerald-300 text-emerald-700"
          onClick={() => toast.success("حُوّلت قائمة المحلات المفقودة إلى مهمة تغطية (TK-105)")}
        >
          حوّل إلى مهمة تغطية
        </Button>
      </Card>

      <Card className="mt-3 border-stone-300">
        <div className="text-[13px] font-bold text-stone-700">مقارنة المندوبين — بأرقام مشتقة من أدائهم:</div>
        <ul className="mt-1 space-y-1 text-[12px] leading-6 text-stone-600">
          {R.map((r) => {
            const pct = Math.round((r.achieved / r.target) * 100);
            const collPct = Math.round((r.collected / r.collectionTarget) * 100);
            const tag = r.comparison?.needsTraining
              ? { t: "يحتاج تدريباً", c: "text-amber-700", why: "ترتيب الأولويات لا الجهد" }
              : r.comparison?.needsMotivation
                ? { t: "يحتاج تحفيزاً", c: "text-emerald-700", why: "أفضل متسلق للديون" }
                : r.comparison?.needsWatch
                  ? { t: "يحتاج مراقبة", c: "text-red-700", why: "منطقة توقفت كاملاً" }
                  : null;
            return (
              <li key={r.id}>
                {r.name}: بيعه {pct}% من الهدف وزياراته {r.doneVisits}/{r.plannedVisits} وتحصيله {collPct}%{" "}
                {tag && (
                  <>
                    → <b className={tag.c}>{tag.t}</b> ({tag.why}).
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {/* قرار الختام — لا شاشة للاطلاع */}
      <ScreenHeader title="قرارك على الفريق اليوم" />
      <Card severity="yellow">
        <p className="text-[13px] leading-6 text-stone-700">
          مصطفى تحت 70% من الهدف مع زيارة مشتبه بها — التدريب على ترتيب الأولويات يسترد ~0.8م د.ع خلال 7 أيام.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
            onClick={() => toast.success("رُتبت مرافقة مصطفى غداً — سياق التدريب: ترتيب أولويات الخطة")}
          >
            رتب مرافقة مصطفى غداً
          </Button>
          <Button
            variant="outline"
            className="h-9 flex-1 border-stone-300"
            onClick={() => toast.info("القرار مؤجل — مصطفى يبقى على قائمة المراقبة الأسبوعية")}
          >
            أجّل الأسبوع القادم
          </Button>
        </div>
      </Card>
    </div>
  );
}
