"use client";
// الشاشة 3: الإنذارات المصعّدة — شاشة الطوارئ. ما فشل في الحل عند التجاري والمالي فقط.
import { escalatedAlerts, fmt } from "@/lib/dcb/data";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import { ChartCard, StackedBar, GaugeRing } from "@/components/dcb/charts";
import type { Role } from "@/lib/dcb/types";
import { Button } from "@/components/ui/button";
import { Siren, PhoneCall } from "lucide-react";
import { toast } from "sonner";

const ALERT_COLORS = ["#b0213a", "#9a6a08", "#1e5a7a", "#6f7a89"];

export function AlertsScreen({ role }: { role: Role }) {
  // الإنذار المالي يظهر للمالي والمالك — الإنذار التجاري للتجاري والمالك (كما في تذييل الشاشة)
  const visible = escalatedAlerts.filter((a) => {
    if (role === "gm") return true;
    if (role === "finance") return a.isFinancial || !!a.neededFromRole.finance;
    return !a.isFinancial; // التجاري: ما يخص تجارته فقط
  });

  const totalLoss = visible.reduce((s, a) => s + a.lossSoFar, 0);
  const slices = visible.map((a, i) => ({
    label: a.title.length > 22 ? `${a.title.slice(0, 21)}…` : a.title,
    value: Math.round(a.lossSoFar / 1e5) / 10,
    color: ALERT_COLORS[i % ALERT_COLORS.length],
  }));
  const worst = [...visible].sort((a, b) => b.lossSoFar - a.lossSoFar)[0];

  return (
    <div>
      <ScreenHeader
        title="الإنذارات المصعّدة"
        purpose={
          role === "gm"
            ? "لا ترى إلا ما فشل في الحل عند التجاري والمالي. كل إنذار يخبرك: ماذا جرى، كم خسرنا، ومن المسؤول، وماذا يطلب منك أنت تحديداً."
            : role === "commercial"
              ? "الإنذارات التي خرجت من يدك — هنا ما تعجز عنه معلوماتك (الإنذارات المالية للمالي والمالك)."
              : "الإنذارات المصعّدة ذات الصلة المالية (شيكات، ديون خطرة، هامش)."
        }
      />

      {visible.length > 0 && (
        <ChartCard title="توزيع الخسارة على الإنذارات المصعّدة" hint="مليون د.ع — النسبة من الإجمالي">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <GaugeRing
              value={Math.round(totalLoss / 1e5) / 10}
              label="خسارة الإنذارات (م د.ع) — حد الطوارئ 5م"
              target={5}
              suffix=""
              color="#b0213a"
              size={110}
            />
            <GaugeRing
              value={Math.round((worst.lossSoFar / totalLoss) * 100)}
              label="تركيز الخسارة في أكبر إنذار"
              color="#9a6a08"
              size={110}
            />
            <GaugeRing
              value={visible.length}
              label="عدد الإنذارات المفتوحة"
              target={Math.max(visible.length, 3)}
              suffix=""
              color="#1e5a7a"
              size={110}
            />
            <GaugeRing
              value={visible.filter((a) => a.isFinancial).length}
              label="إنذارات مالية (تجمد آجل)"
              target={Math.max(visible.filter((a) => a.isFinancial).length, 2)}
              suffix=""
              color="#6f7a89"
              size={110}
            />
          </div>
          <div className="mt-3">
            <StackedBar slices={slices} />
          </div>
          <p className="mt-2 text-[11px] leading-5 text-stone-400">
            المقياس: أي إنذار خسارته فوق 2,000,000 د.ع يُصعَّد للمالك آلياً حسب قواعد المحرك.
          </p>
        </ChartCard>
      )}

      {visible.map((a) => {
        const need = role === "gm" ? a.neededFromGm : a.neededFromRole[role] ?? "بانتظار قرار المسؤول المعني — التفاصيل في المرفقات.";
        return (
          <Card key={a.id} severity="red" className="mb-3">
            <div className="flex items-center gap-2">
              <Siren className="h-4 w-4 text-red-600" />
              <h3 className="text-[14px] font-bold text-stone-800">{a.title}</h3>
            </div>
            <p className="mt-1 text-[13px] leading-6 text-stone-600">{a.whatHappened}</p>
            <p className="mt-1 text-[13px] tabular-nums">
              <span className="text-stone-500">ما خسرنا حتى الآن: </span>
              <b className="text-red-700">{fmt(a.lossSoFar)}</b>
              <span className="text-stone-400"> د.ع</span>
            </p>
            <p className="mt-1 text-[12px] text-stone-500">
              المسؤول عن الحل الآن: <b className="text-stone-700">{a.currentOwner}</b>
            </p>

            <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
              <div className="text-[11px] font-bold text-stone-500">ماذا جرى حتى الآن (سجل مختصر):</div>
              <ul className="mt-1 space-y-0.5">
                {a.actionLog.map((l, i) => (
                  <li key={i} className="text-[12px] leading-5 text-stone-500">
                    — {l}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2">
              <div className="text-[12px] font-bold text-amber-800">ماذا أطلب منك أنت تحديداً:</div>
              <p className="text-[13px] leading-6 text-stone-800">{need}</p>
              <div className="mt-2 flex gap-2">
                {role === "gm" && (
                  <Button
                    size="sm"
                    className="h-8 bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => toast.success("تم: أُدرج الطلب في سلة الموافقات أو أُرسل للمسؤول")}
                  >
                    حسناً — نفّذها
                  </Button>
                )}
                {role !== "gm" && (
                  <Button
                    size="sm"
                    className="h-8 bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => toast.success("نفّذت الطلب — رُفع القرار للمالك مع سجل ما فعلته")}
                  >
                    نفّذ الطلب وأبلغ المالك
                  </Button>
                )}
                {(need.includes("اتصال") || a.id === "ES-002") && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-stone-300 text-stone-700"
                    onClick={() => toast("مواعيد الاتصال/الاجتماع أُرسلت للتنسيق", { description: "الخميس 10:00 ص — لقاء مالك-بمالك مع صاحب السلام." })}
                  >
                    <PhoneCall className="me-1 h-4 w-4" /> رتب الاتصال
                  </Button>
                )}
              </div>
            </div>
          </Card>
        );
      })}

      {visible.length === 0 ? (
        <Card className="text-center text-emerald-700">
          لا إنذارات مصعّدة — التجاري والمالي مسيطرون.
        </Card>
      ) : (
        <ScreenHeader title="قرار الختام" hint="الشاشة لا تنتهي بلا قرار" />
      )}
      {visible.length > 0 && (
        <Card severity="red">
          <p className="text-[13px] leading-6 text-stone-700">
            {worst
              ? `أكبر إنذار: ${worst.title} — خسارة ${fmt(worst.lossSoFar)} د.ع والمسؤول ${worst.currentOwner}. قراري الآن:`
              : "لا إنذارات مفتوحة."}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button
              className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() =>
                toast.success(
                  worst
                    ? `أصدرت قرارك في «${worst.title}» — حُوّل لمهمة بمسؤول وموعد، وستُقاس نتيجته قبل الإغلاق`
                    : "تم"
                )
              }
            >
              أصدر القرار في أكبر إنذار الآن
            </Button>
            <Button
              variant="outline"
              className="h-9 flex-1 border-stone-300"
              onClick={() => toast.info("فُتح تقويم الاتصالات: مواعيد مالك-بمالك لأصحاب الإنذارات التجارية")}
            >
              جدول لقاءات مالك-بمالك
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
