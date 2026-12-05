"use client";
// الشاشة 9: المخزون والصلاحية — التجاري (كامل) والمالي (القيمة المعرضة للخطر)
import { inventory, fmt } from "@/lib/dcb/data";
import { exposedByProduct, exposedByBucket } from "@/lib/dcb/chart-data";
import { Card, DecisionRow, ScreenHeader } from "@/components/dcb/bits";
import { ExposedValueChart, ChartCard, StackedBar } from "@/components/dcb/charts";
import { useDcb } from "@/lib/dcb/store";
import type { Role } from "@/lib/dcb/types";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { PackageX, ShieldAlert } from "lucide-react";

export function InventoryScreen({ role, openCore }: { role: Role; openCore: (operation: "expiry" | "transfer") => void }) {
  const { approvalsState, decide } = useDcb();
  const items = inventory;
  const isFinance = role === "finance";

  return (
    <div>
      <ScreenHeader
        title={isFinance ? "الصلاحية — الزاوية المالية (نسختك)" : "المخزون والصلاحية"}
        purpose={
          isFinance
            ? "القيمة المالية المعرضة للخطر بالدينار: ما ينتهي خلال 30/60/90 يوماً، ومقارنة التصريف الآن مقابل الإتلاف لاحقاً."
            : "نفاد متوقع، تصريف إجباري جاهز للاعتماد، نقل بين المخازن، ومنع آلي للبيع لبطيئي الدوران."
        }
      />

      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800" onClick={() => openCore("expiry")}>احسب أهلية الصلاحية</button>
        <button type="button" className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800" onClick={() => openCore("transfer")}>احسب تحويل المخزون</button>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {([30, 60, 90] as const).map((b) => {
          const v = inventory.filter((i) => i.daysToExpiry <= b).reduce((s, i) => s + i.exposedValue, 0);
          return (
            <div key={b} className="rounded-xl border border-stone-200 bg-white p-3 text-center">
              <div className="text-[11px] text-stone-500">تنتهي خلال {b} يوم</div>
              <div className={`text-[16px] font-extrabold tabular-nums ${b === 30 ? "text-red-600" : b === 60 ? "text-amber-700" : "text-stone-700"}`}>
                {fmt(v)}
              </div>
              <div className="text-[10px] text-stone-400">د.ع قيمة معرضة</div>
            </div>
          );
        })}
      </div>

      <ChartCard title="القيمة المعرضة للخطر حسب المنتج" hint="مليون د.ع — الأحمر حرج، البرتقالي مراقبة">
        <ExposedValueChart data={exposedByProduct} />
      </ChartCard>

      <ChartCard title="نوافذ الصلاحية — أين تتركز القيمة المعرضة؟" hint="مليون د.ع — كل شريحة نافذة زمنية">
        <StackedBar slices={exposedByBucket} />
      </ChartCard>

      {items.map((i) => {
        const st = approvalsState[`INV-${i.id}`];
        const urgent = i.daysToExpiry <= 30;
        return (
          <Card key={i.id} severity={urgent && i.daysOfStock > i.daysToExpiry ? "red" : i.daysToExpiry <= 60 ? "yellow" : "green"} className="mb-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div className="flex items-center gap-2">
                <PackageX className={`h-4 w-4 ${urgent ? "text-red-600" : "text-stone-400"}`} />
                <b className="text-[13px] text-stone-800">{i.product}</b>
                <span className="text-[11px] text-stone-400 tabular-nums">{fmt(i.qty)} وحدة</span>
              </div>
              <div className="flex items-center gap-2 text-[12px] tabular-nums">
                <Badge variant="outline" className={`text-[10px] ${i.daysToExpiry <= 30 ? "border-red-300 text-red-700" : "border-stone-300 text-stone-500"}`}>
                  تنتهي خلال {i.daysToExpiry} يوم
                </Badge>
                <span className="text-stone-500">مخزون {i.daysOfStock} يوم بيع</span>
                <span className="text-stone-500">— القيمة: <b className="text-stone-700">{fmt(i.exposedValue)}</b></span>
              </div>
            </div>

            {i.daysOfStock <= 5 && (
              <p className="mt-1 text-[12px] text-red-600">تنبيه نفاد سريع: تغطية رصيد المنتج خمسة أيام أو أقل وفق بيانات العرض — أعد الطلب الآن.</p>
            )}

            {i.action && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5" /> خطة {isFinance || role === "gm" ? "التصريف" : "تصريف إجبارية"} جاهزة
                </div>
                <p className="text-[12px] text-stone-700">{i.action.label}</p>
                <p className="mt-0.5 text-[12px] tabular-nums text-stone-600">
                  البيع بتخفيض الآن: <b className="text-emerald-600">نسترد {fmt(i.action.recoverNow)} د.ع</b>
                  {" "}مقابل إتلاف لاحقاً: <b className="text-red-600">نخسر {fmt(i.action.loseLater)} د.ع</b>
                </p>
                {!isFinance && (
                  <DecisionRow
                    decided={st?.decision}
                    onApprove={() => {
                      decide(`INV-${i.id}`, "approved", i.action!.label);
                      toast.success("سُجّل خيار التصريف في مثال العرض");
                    }}
                    onReject={() => decide(`INV-${i.id}`, "rejected", i.action!.label)}
                  />
                )}
              </div>
            )}

            {i.transferSuggestion && (
              <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-2 text-[12px] text-stone-600">
                نقل مقترح: {i.transferSuggestion}
                {!isFinance && (
                  <button
                    className="mr-2 text-[11px] text-emerald-700 underline"
                    onClick={() => openCore("transfer")}
                  >
                    اختبر التحويل في مختبر العقل
                  </button>
                )}
              </div>
            )}

            {i.blockedForSlowCustomers && (
              <p className="mt-1 text-[11px] text-stone-400">
                منع آلي فعّال: لا يُباع هذا المنتج لعميل بطيء الدوران (ينتهي خلال 15 يوم).
              </p>
            )}
          </Card>
        );
      })}
    </div>
  );
}
