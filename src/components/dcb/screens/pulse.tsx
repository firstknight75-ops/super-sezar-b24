"use client";
// الشاشة 1: نبض الشركة — دقيقة واحدة صباحاً للمدير العام
import { pulse, fmt } from "@/lib/dcb/data";
import { sales7d } from "@/lib/dcb/chart-data";
import { BigStat, Card, ScreenHeader } from "@/components/dcb/bits";
import { Sparkline, ChartCard } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { Bell, CheckCheck, Scale } from "lucide-react";

export function PulseScreen() {
  const p = pulse;
  const salesPct = Math.round((p.salesToday / p.salesTarget) * 100);
  const collPct = Math.round((p.collectionToday / p.collectionDue) * 100);
  const setRole = useDcb((s) => s.setRole);
  const conflictDecision = useDcb((s) => s.conflictDecision);
  const resolveConflict = useDcb((s) => s.resolveConflict);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const sev = (pct: number) => (pct >= 90 ? "green" : pct >= 70 ? "yellow" : "red");

  return (
    <div>
      <ScreenHeader
        title="نبض الشركة"
        purpose="هل الشركة بخير؟ — دقيقة واحدة، 5 أرقام فقط. لا فواتير ولا مندوبين ولا رسوم."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <BigStat
          label="مبيعات اليوم / الهدف"
          value={`${salesPct}%`}
          sub={`${fmt(p.salesToday)} من ${fmt(p.salesTarget)} د.ع`}
          severity={sev(salesPct) as "green" | "yellow" | "red"}
        />
        <BigStat
          label="التحصيل اليوم / المستحق"
          value={`${collPct}%`}
          sub={`${fmt(p.collectionToday)} من ${fmt(p.collectionDue)} د.ع`}
          severity={sev(collPct) as "green" | "yellow" | "red"}
        />
        <BigStat
          label="انحرافات حمراء مفتوحة"
          value={String(p.openRedDeviations)}
          sub={`كلفتها ${fmt(p.redCost)} د.ع`}
          severity="red"
        />
        <BigStat
          label="مهام متأخرة"
          value={String(p.lateTasks)}
          sub={`تأخر: ${p.lateTaskOwner}`}
          severity={p.lateTasks > 3 ? "red" : "yellow"}
        />
        <BigStat
          label="النقد المتوقع هذا الأسبوع"
          value={fmt(p.expectedCashWeek)}
          sub="من المدير المالي"
          suffix="د.ع"
        />
      </div>

      {/* الجملة الواحدة بلغة بشرية — يكتبها المحرك كل صباح */}
      <Card className="mt-4 border-amber-300 bg-amber-50">
        <div className="flex items-start gap-2">
          <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p className="text-[14px] leading-7 text-stone-800">{p.sentence}</p>
        </div>
      </Card>

      {/* اتجاه سريع — يقرأه العين في ثانيتين */}
      <ChartCard title="اتجاه آخر 6 أيام" hint="مبيعات وتحصيل — مليون د.ع/يوم">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="mb-1 text-[11px] font-semibold text-emerald-700">مبيعات</div>
            <Sparkline data={sales7d} color="#1f7a4d" />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-teal-700">تحصيل</div>
            <Sparkline data={sales7d.map((d) => ({ day: d.day, sales: d.collection }))} color="#137771" />
          </div>
        </div>
        <p className="mt-1 text-[10px] text-stone-400">الهبوطان الواضحان: الجمعة واليوم — سببهما مثبت في الانحرافات.</p>
      </ChartCard>

      {/* حل التعارض التجاري × المالي — قرار لا يحسمه أحد غير المالك */}
      <Card severity="red" className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-red-700">
            <Scale className="h-4 w-4" /> حلّ التعارض — قرارك الآن
          </h3>
          <Badge variant="outline" className="border-red-300 text-[10px] text-red-700">التجاري × المالي</Badge>
        </div>
        <p className="mt-2 text-[13.5px] leading-7 text-stone-700">
          التجاري يريد <b>خصم 10%</b> لإنقاذ سوبرماركت السلام — المالي يرفض لأنه <b className="text-red-700">يخسر 4م</b> ويهبط الهامش إلى 9.2% — <b>قرارك؟</b>
        </p>
        <p className="mt-1 text-[12px] leading-5 text-stone-500">
          العميل: سوبرماركت السلام • قيمة شهرية 4.1م • من كبار العشرة • دين 12 يوم (ضمن السقف 78%)
        </p>
        {conflictDecision && (
          <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[12.5px] font-bold leading-6 text-emerald-800">
            {conflictDecision === "approved"
              ? "حُسم التعارض: اعتُمد الخصم 10% مشروطاً بالدفع الفوري — يُراجع الأثر بعد 7 أيام."
              : conflictDecision === "rejected"
                ? "حُسم التعارض: رُفض الخصم 10% — البديل: عرض 2+1 مشروط بالدفع الفوري يحمي الهامش."
                : "أُجّل التعارض لجلسة مشتركة غداً 09:00 — حساب واحد مشترك للطرفين."}
          </p>
        )}
        {!conflictDecision && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" className="h-8 bg-amber-500 hover:bg-amber-600 text-white" onClick={() => resolveConflict("approved")}>
              وافق على الخصم 10%
            </Button>
            <Button size="sm" variant="outline" className="h-8 border-red-300 text-red-700 hover:bg-red-50" onClick={() => resolveConflict("rejected")}>
              ارفض — جرّب عرض 2+1
            </Button>
            <Button size="sm" variant="outline" className="h-8 border-stone-300 text-stone-600" onClick={() => resolveConflict("postponed")}>
              أجّل لجلسة مشتركة
            </Button>
          </div>
        )}
      </Card>

      {/* ماذا يحدث في المساحتين؟ — صوت التجاري وصوت المالي أمام المالك */}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card className="py-3">
          <b className="text-[13px] text-emerald-700">التجاري يقول</b>
          <p className="mt-1 text-[12.5px] leading-6 text-stone-600">
            نخسب 208م عن هدف اليوم — 3 انحرافات تحترق: دجاج مجمد، تغطية زيونة، عميلان نائمان. كل انحراف عليه حل محسوب جاهز للاعتماد.
          </p>
          <Button size="sm" variant="ghost" className="mt-1 h-7 text-[11px] text-emerald-700" onClick={() => setRole("commercial")}>
            شاهد مساحته كاملة ←
          </Button>
        </Card>
        <Card className="py-3">
          <b className="text-[13px] text-teal-700">المالي يقول</b>
          <p className="mt-1 text-[12.5px] leading-6 text-stone-600">
            التحصيل 62% فقط — ديون متأخرة 30 يوم تتضخم، وشيك مرتجع واحد مجمد التعاملات. الخصم 10% المقترح هامشه 9.2% — أقل من حد 5%+.
          </p>
          <Button size="sm" variant="ghost" className="mt-1 h-7 text-[11px] text-teal-700" onClick={() => setRole("finance")}>
            شاهد مساحته كاملة ←
          </Button>
        </Card>
      </div>

      {/* 3 قرارات تحتاج المالك وحدك */}
      <ScreenHeader title="3 قرارات تحتاجك وحدك" hint="فوق صلاحية التجاري والمالي معاً" />
      {[
        { t: "خصم أكثر من 12% — 14% لإنقاذ عميل كبير", d: "فوق صلاحية التجاري والمالي معاً", id: "AP-GM-1" },
        { t: "إيقاف منتج: كيك جاف في زيونة", d: "ركود 42 يوماً + مرتجعات 5.1%", id: "AP-GM-2" },
        { t: "تغيير سقف ائتمان كبير: ماركت الرافدين", d: "متأخر 34 يوماً — 6.4م", id: "AP-GM-3" },
      ].map((x) => (
        <OwnerDecisionRow key={x.id} id={x.id} title={x.t} desc={x.d} />
      ))}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-stone-400 tabular-nums">
          أنت في هذه الشاشة منذ {elapsed} ثانية — المصممة لدقيقة صباحية، لا لساعة جلوس.
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 border-stone-300 text-stone-600"
            onClick={() => {
              useDcb.getState().decide("AP-001", "approved", "حل الكرادة (من البطاقة)");
            }}
          >
            <CheckCheck className="mr-1 h-4 w-4" /> اعتمد حل الكرادة (قرار اليوم)
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-stone-500"
            onClick={() => setRole("commercial")}
          >
            شاهد كيف عالجه التجاري ←
          </Button>
        </div>
      </div>
    </div>
  );
}

/** سطر قرار المالك: اعتمد / ارفض — يُوثق في سجل القرار المشترك */
function OwnerDecisionRow({ id, title, desc }: { id: string; title: string; desc: string }) {
  const decided = useDcb((s) => s.approvalsState[id]);
  const decide = useDcb((s) => s.decide);
  return (
    <Card className={`mb-2 ${decided ? "py-3" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <b className="text-[13px] text-stone-800">{title}</b>
          <p className="text-[11.5px] text-stone-500">{desc}</p>
        </div>
        {decided ? (
          <Badge variant="outline" className={`text-[10px] ${decided.decision === "approved" ? "border-emerald-300 text-emerald-700" : "border-red-300 text-red-700"}`}>
            {decided.decision === "approved" ? "اعتُمد — حُوّل لمهمة" : "رُفض — سُجل بالسبب"}
          </Badge>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" className="h-8 bg-amber-500 hover:bg-amber-600 text-white" onClick={() => decide(id, "approved", title)}>
              اعتمد
            </Button>
            <Button size="sm" variant="outline" className="h-8 border-red-300 text-red-700 hover:bg-red-50" onClick={() => decide(id, "rejected", title)}>
              ارفض
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
