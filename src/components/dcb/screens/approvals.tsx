"use client";
// الشاشة 2: سلة الموافقات — كل ما يحتاج توقيعي، قرار في 30 ثانية
import { approvals, fmt } from "@/lib/dcb/data";
import { Card, Countdown, DecisionRow, MoreInPowerBI, ScreenHeader, sevDot, TaskButton } from "@/components/dcb/bits";
import { ChartCard, StackedBar, GaugeRing } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import type { Role } from "@/lib/dcb/types";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";

export function ApprovalsScreen({ role }: { role: Role }) {
  const { approvalsState, decide } = useDcb();
  const mine = approvals.filter((a) => a.needsRole.includes(role));
  const pending = mine.filter((a) => !approvalsState[a.id]);
  const decidedList = mine.filter((a) => approvalsState[a.id]);
  const top5 = pending.slice(0, 5);
  const rest = pending.length - top5.length;

  // تركيب الموافقات المعلقة — مشتق من البيانات لا مكتوب يدوياً
  const urgent = pending.filter((a) => a.deadlineHoursLeft <= 24).length;
  const pendingLoss = pending.reduce((s, a) => s + a.lossToDate, 0);
  const decidedRate = mine.length ? Math.round((decidedList.length / mine.length) * 100) : 0;
  const severitySlices = [
    { label: "حمراء — خسارة فوق حد 2م", value: pending.filter((a) => a.severity === "red").length, color: "#b0213a" },
    { label: "صفراء — خسارة متوسطة", value: pending.filter((a) => a.severity === "yellow").length, color: "#9a6a08" },
    { label: "خضراء — طبيعية", value: pending.filter((a) => a.severity === "green").length, color: "#2b7a50" },
  ].filter((s) => s.value > 0);

  return (
    <div>
      <ScreenHeader
        title="سلة الموافقات"
        purpose={
          role === "gm"
            ? "كل ما يحتاج توقيعك — مع كل ما تحتاجه لتقرر في 30 ثانية. لا قرار معلق للأبد: 24 ساعة ثم تذكير واحد ثم تطبيق السياسة."
            : role === "commercial"
              ? "الموافقات الواردة إليك ضمن سلطتك (خصومات حتى 7% وخطط المعالجة)."
              : "الموافقات المالية: الخصومات 7–12% وسقوف الائتمان — كلها محسوبة مسبقاً."
        }
      />

      {pending.length > 0 && (
        <ChartCard title="تركيب السلة — ماذا ينتظر قرارك؟" hint="مشتق آلياً من الموافقات المعلقة">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <GaugeRing value={pending.length} target={Math.max(pending.length, 3)} suffix="" label="موافقات معلقة" color="#1e5a7a" size={110} />
            <GaugeRing value={urgent} target={Math.max(urgent, 3)} suffix="" label="تنتهي خلال 24 ساعة" color={urgent > 0 ? "#b0213a" : "#2b7a50"} size={110} />
            <GaugeRing
              value={Math.round(pendingLoss / 1e5) / 10}
              target={10}
              suffix=""
              label="خسارة المعلق (م د.ع) — مقياس 10م"
              color="#9a6a08"
              size={110}
            />
            <GaugeRing value={decidedRate} label="نسبة ما قررته اليوم" color="#2b7a50" size={110} />
          </div>
          {severitySlices.length > 0 && (
            <div className="mt-3">
              <StackedBar slices={severitySlices} />
            </div>
          )}
        </ChartCard>
      )}

      {top5.length === 0 && (
        <Card className="text-center text-emerald-700">
          سلتك فارغة — الصمت علامة جودة. كل شيء تحت السيطرة.
        </Card>
      )}

      {top5.map((a) => {
        const st = approvalsState[a.id];
        return (
          <Card key={a.id} severity={a.severity} className="mb-3">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${sevDot[a.severity]}`} />
              <h3 className="text-[14px] font-bold text-stone-800">{a.title}</h3>
            </div>
            <p className="mt-1 text-[12px] leading-6 text-stone-500">{a.line1}</p>
            <p className="mt-1 text-[13px] tabular-nums">
              <span className="text-stone-600">الخسارة حتى الآن: <b className="text-red-700">{fmt(a.lossToDate)}</b> د.ع</span>
              {" | "}
              <span className="text-stone-600">إن استمر أسبوعاً: <b className="text-red-600">{fmt(a.lossIfWeek)}</b> د.ع</span>
            </p>
            <p className="mt-1 text-[13px] text-stone-700">الحل المقترح: {a.solution}</p>
            <p className="mt-0.5 text-[12px] tabular-nums text-stone-600">
              الكلفة: <b className="text-amber-700">{fmt(a.cost)}</b> د.ع ← الربح المتوقع:{" "}
              <b className="text-emerald-600">{fmt(a.expectedProfit)}</b> د.ع مبيعات — {a.resultEta}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-stone-400">المسؤول: {a.owner}</span>
              {!st && <Countdown hours={a.deadlineHoursLeft} />}
            </div>

            <DecisionRow
              decided={st?.decision}
              onApprove={() => decide(a.id, "approved", a.title)}
              onReject={() => decide(a.id, "rejected", a.title)}
              onChange={() => decide(a.id, "changed", a.title)}
            />

            <div className="mt-2 flex items-center justify-between">
              <button
                className="text-[11px] text-stone-400 underline-offset-2 hover:text-stone-600 hover:underline"
                onClick={() => window.dispatchEvent(new CustomEvent("dcb-powerbi", { detail: a.powerbiRef }))}
              >
                [ التفاصيل ] — تفتح صفحة PowerBI المرتبطة، التطبيق لا يعيد بناء التفاصيل
              </button>
            </div>
          </Card>
        );
      })}

      {rest > 0 && (
        <MoreInPowerBI n={rest} />
      )}

      {decidedList.length > 0 && (
        <ScreenHeader title="قرارات اتخذتها اليوم" hint="سجل القرار — من وافق ومتى" />
      )}
      {decidedList.map((a) => {
        const st = approvalsState[a.id];
        return (
          <Card key={a.id} className="mb-2 opacity-80">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <b className="text-[12px] text-stone-700">{a.title}</b>
              <span className="text-[11px]">
                {st?.decision === "approved" && <span className="text-emerald-700 font-semibold">اعتُمد — حُوّل لمهمة بمسؤول وموعد، والنتيجة ستُقاس قبل الإغلاق</span>}
                {st?.decision === "rejected" && <span className="text-red-700 font-semibold">رُفض — المحرك يرفع بديلاً محسوباً خلال الساعة</span>}
                {st?.decision === "changed" && <span className="text-amber-700 font-semibold">غيّرت — يعود محسوباً من جديد</span>}
              </span>
            </div>
          </Card>
        );
      })}

      {role !== "gm" && (
        <>
          {/* قرار الختام لغير المالك — الشاشة لا تنتهي بلا قرار */}
          <ScreenHeader title="قرار الختام" hint="الشاشة لا تنتهي بلا قرار" />
          <Card severity="red">
            <p className="text-[13px] leading-6 text-stone-700">
              {top5.length > 0
                ? `أعلى موافقة في سلطتك: ${top5[0].title} — الكلفة ${fmt(top5[0].cost)} د.ع والربح المتوقع ${fmt(top5[0].expectedProfit)} د.ع. قراري الآن:`
                : "لا موافقات ضمن سلطتك الآن — أغلق الجولة بقرار توثيق واحد."}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              {top5.length > 0 ? (
                <Button
                  className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => decide(top5[0].id, "approved", top5[0].title)}
                >
                  اعتمد المقترح الأعلى كلفة الآن
                </Button>
              ) : (
                <Button
                  className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => toast.success("وُثّقت جولة الموافقات: سلتك نظيفة — أُرسل التأكيد للمالك")}
                >
                  وثّق جولة الموافقات وأغلقها
                </Button>
              )}
              <Button
                variant="outline"
                className="h-9 flex-1 border-stone-300"
                onClick={() => toast.info("أُرسل طلب رفع صلاحية للمالك — خصم > 12% أو سقف ائتمان أعلى قراره وحد")}
              >
                اطلب موافقة المالك لحالة خارج سلطتك
              </Button>
            </div>
          </Card>
        </>
      )}

      {role === "gm" && (
        <>
          <p className="mt-3 text-[11px] leading-5 text-stone-400">
            سياسة عدم القرار (تُحدد مرة واحدة في البداية): إن لم تقرر خلال 24 ساعة → تذكير واحد →{" "}
            <b className="text-stone-600">اعتماد تلقائي للمقترح</b>. لا شيء يبقى معلقاً للأبد.
          </p>

          {/* قرار الختام — الشاشة لا تنتهي بلا قرار */}
          <ScreenHeader title="قرار الختام" hint="الشاشة لا تنتهي بلا قرار" />
          <Card severity="red">
            <p className="text-[13px] leading-6 text-stone-700">
              {top5.length > 0
                ? `${top5[0].title} — خسارة ${fmt(top5[0].lossToDate)} د.ع وحل محسوب جاهز. قراري الآن:`
                : "سلتك فارغة — أغلق الجولة بقرار توثيق واحد."}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              {top5.length > 0 ? (
                <Button
                  className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => decide(top5[0].id, "approved", top5[0].title)}
                >
                  اعتمد المقترح الأعلى كلفة الآن ({fmt(top5[0].expectedProfit)} د.ع ربح متوقع)
                </Button>
              ) : (
                <Button
                  className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => toast.success("وُثّقت جولة الموافقات: سلة نظيفة بلا معلق — أُرسل التأكيد للفريق")}
                >
                  وثّق جولة الموافقات وأغلقها
                </Button>
              )}
              <Button
                variant="outline"
                className="h-9 flex-1 border-stone-300"
                onClick={() => toast.info("فعّلت السياسة: كل ما يتجاوز 24 ساعة يُعتمد تلقائياً ويثقّل بمسؤولية السياسة")}
              >
                طبّق سياسة الاعتماد التلقائي على الباقي
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

export function ApprovalsCompact({ role }: { role: Role }) {
  const { approvalsState, decide } = useDcb();
  const [open, setOpen] = useState(false);
  const mine = approvals.filter((a) => a.needsRole.includes(role));
  const pending = mine.filter((a) => !approvalsState[a.id]);

  return (
    <div>
      <ScreenHeader
        title="موافقاتك (داخل سلطتك)"
        purpose="بطاقات مبسطة — القرار الكامل في سلة الموافقات الرئيسية."
      />
      {pending.length === 0 && (
        <Card className="text-center text-emerald-700">لا موافقات معلقة لديك.</Card>
      )}
      {pending.slice(0, 2).map((a) => (
        <Card key={a.id} severity={a.severity} className="mb-3">
          <h3 className="text-[13px] font-bold text-stone-800">{a.title}</h3>
          <p className="mt-1 text-[12px] text-stone-500">{a.solution}</p>
          <p className="mt-0.5 text-[12px] tabular-nums text-stone-600">
            الكلفة <b className="text-amber-700">{fmt(a.cost)}</b> ← الربح{" "}
            <b className="text-emerald-600">{fmt(a.expectedProfit)}</b> — {a.resultEta}
          </p>
          <DecisionRow
            decided={approvalsState[a.id]?.decision}
            onApprove={() => decide(a.id, "approved", a.title)}
            onReject={() => decide(a.id, "rejected", a.title)}
          />
        </Card>
      ))}
      {pending.length > 2 && (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className="w-full">
            <span className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-stone-300 py-2 text-[11px] text-stone-400">
              {pending.length - 2} موافقات أخرى <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            {pending.slice(2).map((a) => (
              <Card key={a.id} severity={a.severity} className="mb-3 mt-3">
                <h3 className="text-[13px] font-bold text-stone-800">{a.title}</h3>
                <p className="mt-1 text-[12px] text-stone-500">{a.solution}</p>
                <DecisionRow
                  decided={approvalsState[a.id]?.decision}
                  onApprove={() => decide(a.id, "approved", a.title)}
                  onReject={() => decide(a.id, "rejected", a.title)}
                />
              </Card>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
      {role !== "gm" && (
        <div className="mt-3">
          <TaskButton
            onClick={() => toast.success("أُرسل طلب رفع صلاحية للمالك", { description: "خصم > 12% أو سقف ائتمان أعلى: قرار المالك وحده." })}
            label="اطلب موافقة المالك في حالة خارج سلطتك"
          />
        </div>
      )}
    </div>
  );
}
