"use client";

import { useId, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

import { axisProps, gridProps, palette } from "@/lib/dcb/chart-theme";

const format = new Intl.NumberFormat("ar-IQ", { maximumFractionDigits: 2 });
export type BarItem = {
  id: string;
  label: string;
  value: number;
  target?: number;
  tone?: "default" | "risk" | "watch" | "success";
  action?: () => void;
};

export function DataBars({ title, unit, rows, source, reference }: {
  title: string; unit: string; rows: BarItem[]; source: string; reference?: string;
}) {
  const heading = useId();
  const max = Math.max(1, ...rows.map(item => Math.max(Math.abs(item.value), Math.abs(item.target ?? 0))));
  return <figure className="erp-chart erp-bars" aria-labelledby={heading}>
    <figcaption><div><h3 id={heading}>{title}</h3><p>{unit}</p></div>{reference && <span className="erp-marker-caption">{reference}</span>}</figcaption>
    {rows.length ? <ul>{rows.map(item => {
      const graph = <>
        <span className="erp-bar-label">{item.label}</span>
        <span aria-hidden="true" className="erp-bar-track"><span className={"erp-bar-fill " + (item.tone || "default")}
          style={{ width: `${100 * Math.abs(item.value) / max}%` }}/>
          {typeof item.target === "number" && <i style={{ insetInlineStart: `clamp(1px, ${100 * Math.abs(item.target) / max}%, calc(100% - 2px))` }}/>}
        </span>
        <span className="erp-bar-value"><bdi>{format.format(item.value)}</bdi>
          {typeof item.target === "number" && <small> / <bdi>{format.format(item.target)}</bdi></small>}</span>
      </>;
      return <li key={item.id} aria-label={typeof item.target === "number" ? item.label + "، " + format.format(item.value) + "، المرجع " + format.format(item.target) : undefined}>
        {item.action ? <button type="button" className="erp-bar-row erp-bar-action" onClick={item.action}>{graph}</button> : <div className="erp-bar-row">{graph}</div>}
      </li>;
    })}</ul> : <p className="erp-list-empty">لا توجد بيانات في النطاق المختار.</p>}
    <p className="erp-chart-source">{source}</p>
  </figure>;
}

export function RevenueTrend({ rows }: { rows: { day: string; sales: number; target: number; collection: number }[] }) {
  const [metric, setMetric] = useState<"sales" | "collection">("sales");
  const [length, setLength] = useState(6);
  const heading = useId();
  const id = useId().replaceAll(":", "");
  const series = rows.slice(-length);
  const actual = series.at(-1)?.[metric];
  const delta = actual == null || series.length < 2 ? null : actual - series[series.length - 2][metric];
  const config = {
    sales: { label: "المبيعات", color: palette.emerald },
    collection: { label: "التحصيل", color: palette.teal },
    target: { label: "الهدف", color: palette.stone },
  } satisfies ChartConfig;
  return <figure className="erp-chart erp-trend" aria-labelledby={heading}>
    <figcaption><div><h3 id={heading}>اتجاه الأداء اليومي</h3><p>مليون د.ع لكل يوم</p></div>
      <div className="erp-chart-controls">
        <div role="group" aria-label="المؤشر"><button type="button" aria-pressed={metric==="sales"} onClick={()=>setMetric("sales")}>المبيعات</button>
          <button type="button" aria-pressed={metric==="collection"} onClick={()=>setMetric("collection")}>التحصيل</button></div>
        <label><span className="sr-only">نطاق الرسم</span><select value={length} onChange={event=>setLength(Number(event.target.value))}>
          <option value={6}>٦ أيام</option><option value={3}>٣ أيام</option>
        </select></label>
      </div>
    </figcaption>
    <div className="erp-chart-reading"><strong>{actual == null ? "—" : format.format(actual)}</strong>
      {delta != null && <span className={delta < 0 ? "negative" : "positive"}>{delta > 0 ? "+" : ""}{format.format(delta)} مقارنة باليوم السابق</span>}</div>
    <ChartContainer config={config} className="h-[220px] w-full">
      <ComposedChart data={series} margin={{ left: -19, right: 16, top: 7, bottom: 1 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={config[metric].color} stopOpacity={0.18}/><stop offset="100%" stopColor={config[metric].color} stopOpacity={0.02}/>
        </linearGradient></defs>
        <CartesianGrid {...gridProps}/>
        <XAxis dataKey="day" reversed {...axisProps}/>
        <YAxis domain={[0,"auto"]} {...axisProps} tickFormatter={value=>format.format(value)}/>
        <ChartTooltip content={<ChartTooltipContent/>}/>
        <ChartLegend content={<ChartLegendContent/>}/>
        <Area dataKey={metric} stroke={config[metric].color} fill={`url(#${id})`} strokeWidth={2.5} dot={{r:3}} isAnimationActive={false}/>
        {metric==="sales"&&<Line dataKey="target" stroke={config.target.color} strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false}/>}
      </ComposedChart>
    </ChartContainer>
    <details className="erp-chart-table"><summary>القيم اليومية</summary>
      <ul>{series.map(item=><li key={item.day}><span>{item.day}</span><b>{format.format(item[metric])}</b></li>)}</ul>
    </details>
    <p className="erp-chart-source">لقطة الأداء اليومية في بيانات العرض</p>
  </figure>;
}

export function ImpactTrend({ title, target, values }: {
  title: string; target: number; values: { window: number; actual: number | null }[];
}) {
  const heading = useId();
  const config = { actual: { label: "الأثر المقاس", color: palette.emerald } } satisfies ChartConfig;
  return <figure className="erp-chart erp-impact" aria-labelledby={heading}>
    <figcaption><div><h3 id={heading}>{title}</h3><p>مليون د.ع لكل نافذة قياس</p></div>
      <span className="erp-marker-caption">الهدف {format.format(target / 1e6)}</span></figcaption>
    {values.some(row => row.actual !== null) ? <ChartContainer config={config} className="h-[166px] w-full">
      <ComposedChart data={values.map(item => ({ ...item, actual: item.actual == null ? null : item.actual / 1e6 }))} margin={{ right: 15,left: -16,top: 10 }}>
        <CartesianGrid {...gridProps}/><XAxis dataKey="window" reversed {...axisProps} tickFormatter={(value: number) => `يوم ${format.format(value)}`}/>
        <YAxis {...axisProps} tickFormatter={value=>format.format(value)} domain={([lo, hi]) => [Math.min(lo, 0), Math.max(hi, target / 1e6)]}/>
        <ReferenceLine y={target / 1e6} stroke={palette.amber} strokeDasharray="4 3"/>
        <ChartTooltip content={<ChartTooltipContent/>}/>
        <Line dataKey="actual" stroke={palette.emerald} strokeWidth={2.5} dot={{r:4}} isAnimationActive={false}/>
      </ComposedChart>
    </ChartContainer> : <p className="erp-list-empty">يظهر الرسم بعد تسجيل أول قياس للأثر.</p>}
    <p className="erp-chart-source">قياسات القضية المحفوظة في أيام المتابعة</p>
  </figure>;
}
