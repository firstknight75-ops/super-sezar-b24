"use client";
// خريطة العراق التفاعلية — تصنيف لوني حسب المؤشر (مبيعات/عملاء/تحصيل/نمو)
// حدود المحافظات: geoBoundaries ADM1 مبسطة (18 محافظة)
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { IRAQ_PROVINCES, IRAQ_VIEWBOX } from "@/lib/dcb/iraq";
import type { CityStat } from "@/lib/dcb/data";

export type MapMetric = "sales" | "customers" | "collection" | "growth";

const METRIC_LABEL: Record<MapMetric, string> = {
  sales: "المبيعات الشهرية (م د.ع)",
  customers: "نقاط البيع النشطة",
  collection: "نسبة التحصيل ٪",
  growth: "النمو مقارنة بالشهر الماضي ٪",
};

/** درج لوني: 0 → رمادي، ثم أخضر متدرج (أو أحمر للنمو السالب) */
function colorFor(metric: MapMetric, v: number, max: number, min: number): string {
  if (metric === "growth") {
    if (v < 0) {
      const t = Math.min(1, Math.abs(v) / Math.max(1, Math.abs(min)));
      return `rgba(176, 33, 58, ${0.25 + 0.55 * t})`; // أحمر شفاف متدرج
    }
    const t = v / Math.max(1, max);
    return `rgba(43, 122, 80, ${0.25 + 0.65 * t})`;
  }
  if (metric === "collection") {
    const t = Math.max(0, Math.min(1, (v - 60) / 40));
    return t < 0.25
      ? `rgba(176, 33, 58, ${0.3 + t})`
      : t < 0.6
        ? "rgba(154, 106, 8, 0.55)"
        : `rgba(43, 122, 80, ${0.35 + 0.6 * t})`;
  }
  const t = Math.max(0, Math.min(1, v / max));
  return `rgba(30, 90, 122, ${0.18 + 0.72 * t})`; // أزرق مالي متدرج
}

export function IraqMap({
  data,
  defaultMetric = "sales",
  className,
}: {
  data: CityStat[];
  defaultMetric?: MapMetric;
  className?: string;
}) {
  const [metric, setMetric] = useState<MapMetric>(defaultMetric);
  const [sel, setSel] = useState<string | null>(null);
  const byId = useMemo(() => new Map(data.map((d) => [d.id, d])), [data]);
  const max = useMemo(
    () => Math.max(...data.map((d) => (metric === "customers" ? d.customers : metric === "collection" ? d.collectionPct : metric === "growth" ? d.growthPct : d.sales))),
    [data, metric]
  );
  const min = useMemo(
    () => Math.min(...data.map((d) => (metric === "growth" ? d.growthPct : Infinity))),
    [data, metric]
  );
  const selStat = sel ? byId.get(sel) : undefined;
  const total = useMemo(() => data.reduce((s, d) => s + d.sales, 0), [data]);

  const metrics: { k: MapMetric; label: string }[] = [
    { k: "sales", label: "المبيعات" },
    { k: "customers", label: "العملاء" },
    { k: "collection", label: "التحصيل" },
    { k: "growth", label: "النمو" },
  ];

  return (
    <div className={cn("rounded-xl border border-stone-200 bg-white p-4", className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-stone-800">خريطة العراق — التغطية والأداء بالمحافظة</h3>
        <div className="flex gap-1">
          {metrics.map((m) => (
            <button
              key={m.k}
              onClick={() => setMetric(m.k)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                metric === m.k
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-stone-300 text-stone-600 hover:bg-stone-50"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <svg
          viewBox={`-6 -6 ${IRAQ_VIEWBOX.w + 12} ${IRAQ_VIEWBOX.h + 12}`}
          className="h-auto w-full shrink-0 sm:w-[58%]"
          role="img"
          aria-label={`خريطة العراق — ${METRIC_LABEL[metric]}`}
        >
          {IRAQ_PROVINCES.map((p) => {
            const st = byId.get(p.id);
            const v = st
              ? metric === "customers" ? st.customers : metric === "collection" ? st.collectionPct : metric === "growth" ? st.growthPct : st.sales
              : 0;
            const fill = st ? colorFor(metric, v, max, min) : "#ece8dd";
            const on = sel === p.id;
            return (
              <g key={p.id} onClick={() => setSel(on ? null : p.id)} className="cursor-pointer">
                <path
                  d={p.path}
                  fill={fill}
                  stroke={on ? "#17202a" : "#ffffff"}
                  strokeWidth={on ? 3 : 1.2}
                  className="transition-[stroke-width] duration-100"
                >
                  <title>
                    {p.name} — {st ? `${METRIC_LABEL[metric]}: ${v}${metric === "sales" ? " م" : metric === "customers" ? " نقطة بيع" : "٪"}` : "خارج التغطية حالياً"}
                  </title>
                </path>
                {on || (st && st.sales >= 14) ? (
                  <text
                    x={p.cx}
                    y={p.cy}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={on ? 700 : 500}
                    fill={on || metric === "sales" || metric === "customers" ? "#ffffff" : "#17202a"}
                    style={{ pointerEvents: "none" }}
                  >
                    {p.name}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 flex-1">
          <div className="mb-2 rounded-lg bg-stone-50 px-3 py-2 text-[12px] leading-6 text-stone-600">
            الإجمالي: <b className="tabular-nums text-stone-800">{total.toFixed(1)}م د.ع/شهر</b> ·{" "}
            {data.filter((d) => d.coverage === "active").length} محافظة بتغطية كاملة ·{" "}
            {data.filter((d) => d.coverage === "partial").length} بتوزيع جزئي
          </div>
          {selStat ? (
            <div className="rounded-lg border border-stone-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <b className="text-[14px] text-stone-900">{selStat.name}</b>
                <button onClick={() => setSel(null)} className="text-[11px] text-stone-400 hover:text-stone-600">إغلاق</button>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] tabular-nums text-stone-600">
                <div>المبيعات الشهرية: <b>{selStat.sales}م</b></div>
                <div>نقاط البيع: <b>{selStat.customers.toLocaleString("en")}</b></div>
                <div>النمو: <b className={selStat.growthPct < 0 ? "text-red-600" : "text-emerald-600"}>{selStat.growthPct > 0 ? "+" : ""}{selStat.growthPct}%</b></div>
                <div>التحصيل: <b>{selStat.collectionPct}%</b></div>
                <div>التغطية: <b>{selStat.coverage === "active" ? "كاملة — مخزن ومندوبون" : "جزئية"}</b></div>
                <div>الحصة من الشركة: <b>{Math.round((selStat.sales / total) * 100)}%</b></div>
              </dl>
              <p className="mt-2 text-[11px] leading-5 text-stone-400">
                اضغط أي محافظة لعرض بطاقتها — المصدر: تغذية ERP الشهرية (معطى بالمعاينة).
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-[12px] text-stone-400">
              اضغط أي محافظة على الخريطة لعرض تفاصيلها
            </div>
          )}
          <div className="mt-2 flex items-center gap-2 text-[10px] text-stone-400">
            <span>أقل</span>
            <span className="flex h-2.5 flex-1 overflow-hidden rounded-full">
              {(metric === "growth"
                ? ["rgba(176,33,58,.8)", "rgba(176,33,58,.3)", "rgba(43,122,80,.3)", "rgba(43,122,80,.9)"]
                : metric === "collection"
                  ? ["rgba(176,33,58,.6)", "rgba(154,106,8,.55)", "rgba(43,122,80,.4)", "rgba(43,122,80,.9)"]
                  : ["rgba(30,90,122,.2)", "rgba(30,90,122,.45)", "rgba(30,90,122,.7)", "rgba(30,90,122,.9)"]
              ).map((c, i) => (
                <span key={i} style={{ background: c }} className="h-full flex-1" />
              ))}
            </span>
            <span>أعلى</span>
          </div>
        </div>
      </div>
    </div>
  );
}
