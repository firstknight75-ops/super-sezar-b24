"use client";
// الشاشة 13: التقرير الأسبوعي المكتوب — كل اثنين 7:00 ص. نصف صفحة بلغة بشرية، 4 فقرات، 3 أولويات كحد أقصى
import { weeklyReport } from "@/lib/dcb/data";
import { weeklyKpi, marginTrend } from "@/lib/dcb/chart-data";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import { WeeklyKpiChart, MarginTrendChart, ChartCard } from "@/components/dcb/charts";
import type { Role } from "@/lib/dcb/types";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FileText, Send } from "lucide-react";

export function WeeklyScreen({ role }: { role: Role }) {
  const r = weeklyReport;
  return (
    <div>
      <ScreenHeader
        title="التقرير الأسبوعي المكتوب"
        purpose="كل اثنين 7:00 صباحاً — نصف صفحة بلغة بشرية، لا جداول. يحل محل موظف يلخص الأسبوع بنزاهة."
      />

      <Card className="border-stone-300 bg-stone-50">
        <div className="flex items-center gap-2 text-[12px] text-stone-400">
          <FileText className="h-4 w-4" /> اثنين — 7:00 ص | 3 أولويات كحد أقصى، أبداً أكثر
        </div>

        {/* 1 — ماذا حدث */}
        <div className="mt-4">
          <h3 className="text-[13px] font-bold text-emerald-600">1) ماذا حدث — الأسبوع مقابل الأسبوع الماضي:</h3>
          <ul className="mt-1 space-y-1 text-[13px] leading-7 text-stone-700 tabular-nums">
            <li>— {r.whatHappened.sales}</li>
            <li>— {r.whatHappened.collection}</li>
            <li>— {r.whatHappened.profitability}</li>
          </ul>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-center text-[11px] font-semibold text-stone-500">المبيعات والتحصيل (مليون د.ع)</div>
              <WeeklyKpiChart data={weeklyKpi} />
            </div>
            <div>
              <div className="mb-1 text-center text-[11px] font-semibold text-stone-500">اتجاه الهامش عبر 4 أسابيع (%)</div>
              <MarginTrendChart data={marginTrend} />
            </div>
          </div>
        </div>

        {/* 2 — لماذا */}
        <div className="mt-4">
          <h3 className="text-[13px] font-bold text-emerald-600">2) لماذا — أهم سببين، مثبتين بالبيانات لا بانطباعات:</h3>
          {r.why.map((w, i) => (
            <p key={i} className="mt-1 text-[13px] leading-7 text-stone-700">— {w}</p>
          ))}
        </div>

        {/* 3 — ماذا فعلنا */}
        <div className="mt-4">
          <h3 className="text-[13px] font-bold text-emerald-600">3) ماذا فعلنا — أهم 3 إجراءات وأثرها بالأرقام:</h3>
          <ul className="mt-1 space-y-1 text-[13px] leading-7 text-stone-700">
            {r.whatWeDid.map((x, i) => (
              <li key={i}>
                — {x.action}: <b className="text-emerald-700">{x.impact}</b>
              </li>
            ))}
          </ul>
        </div>

        {/* 4 — ماذا أحتاج منك: قرار واحد أو صفر */}
        <div className="mt-4">
          <h3 className="text-[13px] font-bold text-amber-700">4) ماذا أحتاج منك — قرار واحد أو صفر:</h3>
          {r.needFromYou ? (
            <>
              <p className="mt-1 text-[13px] leading-7 text-stone-800">{r.needFromYou}</p>
              {role === "gm" ? (
                <Button
                  className="mt-2 h-9 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => toast.success("حُوّل التقرير إلى قرار معلق في سلتك (ES-003)")}
                >
                  <Send className="mr-1 h-4 w-4" /> حوّل إلى قراري اليوم
                </Button>
              ) : (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => toast.success("أكّدت استلام التقرير — الأولويات الثلاث أُضيفت لمهام أسبوعك")}
                  >
                    أكّد وأضف الأولويات لمهامي
                  </Button>
                  <Button
                    variant="outline"
                    className="h-9 flex-1 border-stone-300"
                    onClick={() => toast.info("أُرسل ملاحظتك على التقرير لمن أعده — تُثبت في السجل الأسبوعي")}
                  >
                    عندي ملاحظة على التقرير
                  </Button>
                </div>
              )}
            </>
          ) : (
            <p className="mt-1 text-[13px] text-stone-800">لا شيء.</p>
          )}
        </div>
      </Card>

      <p className="mt-3 text-[11px] leading-5 text-stone-400">
        قاعدة التقرير: إن لم يكن هناك ما يستحق، فقرة «ماذا أحتاج منك» تكتب حرفياً: «لا شيء» — والصمت في الأيام العادية هو الذي يجعل هذا التقرير مصدوقاً.
      </p>
    </div>
  );
}
