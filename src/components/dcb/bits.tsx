"use client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Severity } from "@/lib/dcb/types";
import { fmt } from "@/lib/dcb/data";
import {
  ArrowLeft,
  BarChart3,
  Check,
  X,
  Pencil,
  ClipboardCheck,
  Eye,
} from "lucide-react";
import type { ReactNode } from "react";

export const sevDot: Record<Severity, string> = {
  red: "bg-red-500",
  yellow: "bg-amber-400",
  green: "bg-emerald-500",
};

export const sevText: Record<Severity, string> = {
  red: "text-red-600",
  yellow: "text-amber-700",
  green: "text-emerald-600",
};

export const sevBorder: Record<Severity, string> = {
  red: "border-red-500/60",
  yellow: "border-amber-400/50",
  green: "border-emerald-500/50",
};

export function Card({
  children,
  className,
  severity,
}: {
  children: ReactNode;
  className?: string;
  severity?: Severity;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,35,56,.04)] sm:p-5",
        severity ? sevBorder[severity] : "border-stone-200",
        className
      )}
    >
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  hint,
  count,
}: {
  title: string;
  hint?: string;
  count?: string;
}) {
  return (
    <div className="mb-2 mt-5 flex items-baseline justify-between gap-2">
      <h3 className="text-sm font-bold text-stone-800">{title}</h3>
      <div className="flex items-center gap-2">
        {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
        {count && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-stone-300 text-stone-500">{count}</Badge>}
      </div>
    </div>
  );
}

/** رقم كبير بلون حسب الأداء — العناصر الخمسة في نبض ولوحة القيادة */
export function BigStat({
  label,
  value,
  sub,
  severity,
  suffix,
}: {
  label: string;
  value: string;
  sub?: string;
  severity?: Severity;
  suffix?: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,35,56,.04)]">
      <div className="flex items-center gap-1.5 text-[13px] font-medium text-stone-500">
        {severity && <span className={cn("h-2 w-2 rounded-full", sevDot[severity])} />}
        {label}
      </div>
      <div className={cn("mt-1.5 flex flex-wrap items-baseline gap-x-1 text-xl font-extrabold tabular-nums sm:text-2xl", severity ? sevText[severity] : "text-stone-800")}>
        {value}
        {suffix && <span className="text-[11px] font-normal text-stone-400">{suffix}</span>}
      </div>
      {sub && <div className="mt-0.5 text-[11px] text-stone-400 tabular-nums">{sub}</div>}
    </div>
  );
}

/** سطر الأرقام الثلاثة الإلزامية لكل توصية: الكلفة / الربح المتوقع / مدة النتيجة */
export function SolutionMoney({
  cost,
  profit,
  etaDays,
}: {
  cost: number;
  profit: number;
  etaDays: number;
}) {
  return (
    <div className="mt-1 text-[12px] tabular-nums text-stone-600">
      الكلفة: <b className="text-amber-700">{fmt(cost)}</b> د.ع ← الربح المتوقع:{" "}
      <b className="text-emerald-600">{fmt(profit)}</b> د.ع ← النتيجة خلال{" "}
      <b>{etaDays}</b> يوم
    </div>
  );
}

export function Money({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tabular-nums font-semibold", className)}>
      {fmt(n)} <span className="text-[10px] font-normal text-stone-400">د.ع</span>
    </span>
  );
}

export function PowerBiButton({ ref: refName }: { ref: string }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 text-[11px] text-stone-500 hover:text-stone-700"
      onClick={() => {
        // في النسخة الحية: يفتح صفحة PowerBI المرتبطة — لا يعيد بناء التفاصيل
        window.dispatchEvent(
          new CustomEvent("dcb-powerbi", { detail: refName })
        );
      }}
    >
      <BarChart3 className="me-1 h-3.5 w-3.5" />
      التفاصيل في PowerBI
    </Button>
  );
}

/** زر القرار الثلاثي — كل شاشة تنتهي به. لا شاشة للاطلاع. */
export function DecisionRow({
  onApprove,
  onReject,
  onChange,
  decided,
}: {
  onApprove: () => void;
  onReject?: () => void;
  onChange?: () => void;
  decided?: string;
}) {
  if (decided) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[12px]">
        {decided === "approved" ? (
          <>
            <Check className="h-4 w-4 text-emerald-600" />
            <span className="text-emerald-700 font-semibold">اعتُمد — حُوّل لمهمة بمسؤول وموعد</span>
          </>
        ) : decided === "rejected" ? (
          <>
            <X className="h-4 w-4 text-red-600" />
            <span className="text-red-700 font-semibold">رُفض — المحرك سيقترح بديلاً محسوباً</span>
          </>
        ) : (
          <>
            <Pencil className="h-4 w-4 text-amber-700" />
            <span className="text-amber-700 font-semibold">غيّرت — يعود محسوباً من جديد</span>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="mt-3 flex gap-2">
      <Button size="sm" className="h-8 flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={onApprove}>
        <Check className="me-1 h-4 w-4" /> اعتمد
      </Button>
      {onChange && (
        <Button size="sm" variant="outline" className="h-8 flex-1 border-stone-300 text-stone-700" onClick={onChange}>
          <Pencil className="me-1 h-4 w-4" /> غيّر
        </Button>
      )}
      {onReject && (
        <Button size="sm" variant="outline" className="h-8 flex-1 border-red-300 text-red-700 hover:bg-red-50" onClick={onReject}>
          <X className="me-1 h-4 w-4" /> ارفض
        </Button>
      )}
    </div>
  );
}

export function TaskButton({ onClick, label = "حوّل إلى مهمة", done }: { onClick: () => void; label?: string; done?: boolean }) {
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={done}
      className="mt-2 h-8 w-full border-emerald-300 text-emerald-700 hover:bg-emerald-50"
      onClick={onClick}
    >
      <ClipboardCheck className="me-1 h-4 w-4" />
      {done ? "حُوّلت — بانتظار التنفيذ" : label}
    </Button>
  );
}

export function Countdown({ hours }: { hours: number }) {
  return (
    <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-700 tabular-nums">
      ينتهي القرار خلال {hours} ساعة — بعدها يُعتمد المقترح تلقائياً
    </Badge>
  );
}

export function MoreInPowerBI({ n }: { n: number }) {
  return (
    <button
      className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-stone-300 py-2 text-[11px] text-stone-400 hover:text-stone-600"
      onClick={() => window.dispatchEvent(new CustomEvent("dcb-powerbi", { detail: "قائمة كاملة" }))}
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      {n} عناصر أخرى — التفاصيل الكاملة في PowerBI
    </button>
  );
}

export function ScreenHeader({
  title,
  purpose,
  hint,
  count,
}: {
  title: string;
  purpose?: string;
  hint?: string;
  count?: string;
}) {
  return (
    <header className={purpose ? "mb-3" : "mb-2 mt-5"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className={purpose ? "text-lg font-extrabold text-stone-900" : "text-sm font-bold text-stone-800"}>{title}</h3>
        <div className="flex items-center gap-2">
          {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
          {count && (
            <Badge variant="outline" className="border-stone-300 px-1.5 py-0 text-[10px] text-stone-500">
              {count}
            </Badge>
          )}
        </div>
      </div>
      {purpose && <p className="mt-0.5 text-[12px] leading-5 text-stone-500">{purpose}</p>}
    </header>
  );
}

/** تذييل كل شاشة: مكونات الصفحة + صلاحية هذا الدور — شفافية كاملة لما يُعرض ولماذا */
export function ScreenFooter({
  items,
  perm,
}: {
  items: string[];
  perm: string;
}) {
  return (
    <details className="group mt-8 rounded-2xl border border-stone-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[13px] font-semibold text-stone-500 hover:text-stone-700 [&::-webkit-details-marker]:hidden">
        <Eye className="h-4 w-4 text-brand-500" /> عن هذه الصفحة وصلاحيات الدور
        <span className="ms-auto text-stone-300 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-stone-100 px-4 py-3">
        <p className="text-[13px] leading-6 text-stone-500">{items.join(" • ")}</p>
        <p className="mt-2 text-[13px] leading-6">
          <b className="text-brand-700">صلاحية هذا الدور: </b>
          <span className="text-stone-500">{perm}</span>
        </p>
      </div>
    </details>
  );
}
