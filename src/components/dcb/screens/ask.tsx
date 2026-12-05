"use client";
// الشاشة 12: اسأل DCB — أسئلة بلغة بشرية، إجابة بثلاث طبقات + توصية + تحويل لمهمة
import { useState } from "react";
import { askBank } from "@/lib/dcb/data";
import { Card, ScreenHeader, TaskButton } from "@/components/dcb/bits";
import { useDcb } from "@/lib/dcb/store";
import type { Role } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MessageCircleQuestion } from "lucide-react";
import { toast } from "sonner";

const roleQ: Record<Role, string> = {
  sales: "ما المهام التي تحتاج إلى متابعة؟",
  gm: "كيف الشركة مقارنة بالشهر الماضي — بصراحة؟",
  commercial: "لماذا نزلت مبيعات عصير X في الكرادة؟",
  finance: "متى يدخل النقد هذا الأسبوع ومن أخطر مصدر؟",
  admin: "كم موثوقية البيانات الآن وأين أكبر فجوة ترفع النسبة؟",
};

export function AskScreen({ role }: { role: Role }) {
  const [picked, setPicked] = useState<string | null>(roleQ[role]);
  const { tasksState, completeTask } = useDcb();
  const mine = askBank.filter((a) => a.askedBy === role);
  const current = mine.find((a) => a.q === picked) ?? mine[0];

  return (
    <div>
      <ScreenHeader
        title="اسأل DCB"
        purpose={
          role === "gm"
            ? "اسأل بالعامية كما تسأل موظفاً تثق به. كل إجابة: جواب سطر واحد + الدليل بثلاثة أرقام + توصية + زر تحويل لمهمة."
            : role === "commercial"
              ? "اسأل عن أي انحراف أو منطقة أو مندوب — الجواب: الرقم، السبب المثبت، التوصية، وتحويلها لمهمة."
              : "بصلاحياتك المالية: النقد، الديون، الهوامش، العروض الحارقة. لا حجم مبيعات للاستكشاف."
        }
      />

      <div className="mb-3 flex flex-wrap gap-2">
        {mine.map((a) => (
          <button
            key={a.id}
            onClick={() => setPicked(a.q)}
            aria-pressed={picked === a.q}
            className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${
              picked === a.q
                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                : "border-stone-300 text-stone-500 hover:text-stone-700"
            }`}
          >
            {a.q}
          </button>
        ))}
      </div>

      {current && (
        <Card severity="green">
          <div className="flex items-center gap-2 text-[13px] text-stone-500">
            <MessageCircleQuestion className="h-4 w-4 text-emerald-600" />
            سؤالك: <b className="text-stone-800">{current.q}</b>
          </div>

          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <div className="text-[11px] font-bold text-emerald-700">الجواب (سطر واحد):</div>
            <p className="text-[14px] font-semibold leading-7 text-stone-800">{current.answerLine}</p>
          </div>

          <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
            <div className="text-[11px] font-bold text-stone-500">الدليل — ثلاثة أرقام:</div>
            <ul className="mt-1 space-y-0.5">
              {current.proof.map((p, i) => (
                <li key={i} className="text-[13px] tabular-nums leading-6 text-stone-700">— {p}</li>
              ))}
            </ul>
          </div>

          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <div className="text-[11px] font-bold text-amber-700">التوصية:</div>
            <p className="text-[13px] leading-6 text-stone-800">{current.recommendation}</p>
            {current.taskId && (
              <TaskButton
                onClick={() => completeTask(`ASK-${current.id}`, current.q)}
                done={!!tasksState[`ASK-${current.id}`]}
              />
            )}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] border-stone-300 text-stone-400">
              {role === "gm" ? "لا ترى تفاصيل الزيارات أو الفواتير الفردية — هكذا صُممت صلاحياتك" : "تُجيب ضمن صلاحياتك فقط"}
            </Badge>
          </div>
        </Card>
      )}

      {/* قرار الختام — الشاشة لا تنتهي بلا قرار */}
      <ScreenHeader title="قرار الختام" hint="الشاشة لا تنتهي بلا قرار" />
      <Card severity="green">
        <p className="text-[13px] leading-6 text-stone-700">
          {current
            ? `التوصية الحالية: ${current.recommendation.length > 60 ? `${current.recommendation.slice(0, 59)}…` : current.recommendation} — ماذا تفعل بها؟`
            : "لا يوجد سؤال مطابق لدورك بعد."}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
            onClick={() => toast.success(`حُوّلت توصية «${current?.q ?? "السؤال"}» لمهمة بمسؤول وموعد — لن تُغلق إلا بتحقق الأثر`)}
          >
            حوّل التوصية لمهمة الآن
          </Button>
          <Button
            variant="outline"
            className="h-9 flex-1 border-stone-300"
            onClick={() => window.dispatchEvent(new CustomEvent("dcb-powerbi", { detail: "PowerBI / التحليل العميق للسؤال" }))}
          >
            افتح التحليل العميق في PowerBI
          </Button>
        </div>
      </Card>
    </div>
  );
}
