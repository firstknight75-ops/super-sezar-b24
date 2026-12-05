"use client";
// مكونات الرسوم البيانية — ثيم فاتح احترافي على recharts/shadcn
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

import { axisProps, gridProps, palette } from "@/lib/dcb/chart-theme";
export { palette } from "@/lib/dcb/chart-theme";

const axisNumber = new Intl.NumberFormat("ar-IQ-u-nu-latn", { maximumFractionDigits: 2 });

/* 1 — مبيعات آخر N يوم مقابل الهدف (أعمدة + خط هدف) */
export function SalesVsTargetChart({
  data,
  height = "h-52",
}: {
  data: { day: string; sales: number; target: number }[];
  height?: string;
}) {
  const config = {
    sales: { label: "المبيعات", color: palette.emerald },
    target: { label: "الهدف", color: palette.stone },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="day" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="sales" fill="var(--color-sales)" radius={[4, 4, 0, 0]} barSize={22} isAnimationActive={false} />
        <Line dataKey="target" stroke="var(--color-target)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ChartContainer>
  );
}

/* 2 — إنجاز المندوبين مقابل الهدف (%) — أعمدة أفقية */
export function RepAchievementChart({
  data,
  height = "h-56",
}: {
  data: { name: string; achievement: number }[];
  height?: string;
}) {
  const config = {
    achievement: { label: "الإنجاز %", color: palette.emerald },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis type="number" domain={[0, 100]} {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}٪`} />
        <YAxis type="category" dataKey="name" orientation="right" width={54} {...axisProps} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ReferenceLine x={70} stroke={palette.amber} strokeDasharray="5 4" />
        <Bar dataKey="achievement" radius={[0, 6, 6, 0]} barSize={16}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.achievement >= 90 ? palette.emerald : d.achievement >= 70 ? palette.amber : palette.red} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/* 3 — التحصيل مقابل البيع الآجل لكل مندوب */
export function CollectionVsCreditChart({
  data,
  height = "h-52",
}: {
  data: { name: string; achievement: number; collection: number }[];
  height?: string;
}) {
  const config = {
    achievement: { label: "البيع الآجل %", color: palette.amber },
    collection: { label: "نسبة التحصيل %", color: palette.emerald },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="name" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}٪`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="achievement" fill="var(--color-achievement)" radius={[4, 4, 0, 0]} barSize={14} isAnimationActive={false} />
        <Bar dataKey="collection" fill="var(--color-collection)" radius={[4, 4, 0, 0]} barSize={14} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* 4 — النقد المتوقع 7 أيام (مساحة) */
export function CashForecastChart({
  data,
  height = "h-48",
}: {
  data: { day: string; cash: number }[];
  height?: string;
}) {
  const config = {
    cash: { label: "نقد متوقع (م)", color: palette.teal },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="day" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area dataKey="cash" type="monotone" fill="var(--color-cash)" fillOpacity={0.25} stroke="var(--color-cash)" strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}

/* 5 — أعمار الديون */
export function DebtAgingChart({
  data,
  height = "h-48",
}: {
  data: { bucket: string; amount: number; fill: string }[];
  height?: string;
}) {
  const config = {
    amount: { label: "المبلغ (م د.ع)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="bucket" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="amount" radius={[4, 4, 0, 0]} barSize={26}>
          {data.map((d) => (
            <Cell key={d.bucket} fill={d.fill} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/* 6 — كلفة الانحرافات (أفقي، ملون حسب الشدة) */
export function DeviationCostChart({
  data,
  height = "h-56",
}: {
  data: { name: string; cost: number; severity: string }[];
  height?: string;
}) {
  const config = {
    cost: { label: "الكلفة حتى الآن (م د.ع)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis type="number" {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <YAxis type="category" dataKey="name" orientation="right" width={120} {...axisProps} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="cost" radius={[0, 6, 6, 0]} barSize={14}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.severity === "red" ? palette.red : palette.amber} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/* 7 — دائرة توزيع العملاء حسب التصنيف */
export function CustomerMixDonut({
  data,
  height = "h-52",
}: {
  data: { name: string; value: number; fill: string }[];
  height?: string;
}) {
  const config: ChartConfig = data.reduce(
    (acc, d) => ({ ...acc, [d.name]: { label: d.name, color: d.fill } }),
    {} as ChartConfig
  );
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <PieChart>
        <ChartTooltip content={<ChartTooltipContent />} />
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} strokeWidth={1}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.fill} />
          ))}
        </Pie>
        <ChartLegend content={<ChartLegendContent />} />
        <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" fill="var(--foreground)" fontSize={20} fontWeight={700}>
          {axisNumber.format(total)}
        </text>
        <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" fill={palette.stone} fontSize={10}>
          عميلاً
        </text>
      </PieChart>
    </ChartContainer>
  );
}

/* 8 — القيمة المعرضة للخطر حسب المنتج */
export function ExposedValueChart({
  data,
  height = "h-52",
}: {
  data: { name: string; value: number }[];
  height?: string;
}) {
  const config = {
    value: { label: "القيمة المعرضة (م د.ع)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis type="number" {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <YAxis type="category" dataKey="name" orientation="right" width={90} {...axisProps} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={16}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.value > 2 ? palette.stone : d.value > 1 ? palette.amber : palette.red} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/* 9 — سعرنا مقابل المنافس */
export function PriceCompareChart({
  data,
  height = "h-48",
}: {
  data: { product: string; ours: number; competitor: number }[];
  height?: string;
}) {
  const config = {
    ours: { label: "سعرنا", color: palette.emerald },
    competitor: { label: "المنافس", color: palette.red },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="product" reversed {...axisProps} />
        <YAxis {...axisProps} domain={["dataMin - 200", "dataMax + 100"]} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="ours" fill="var(--color-ours)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
        <Bar dataKey="competitor" fill="var(--color-competitor)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* 10 — هذا الأسبوع مقابل الماضي */
export function WeeklyKpiChart({
  data,
  height = "h-44",
}: {
  data: { kpi: string; current: number; previous: number }[];
  height?: string;
}) {
  const config = {
    current: { label: "هذا الأسبوع", color: palette.emerald },
    previous: { label: "الأسبوع الماضي", color: palette.stone },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="kpi" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="previous" fill="var(--color-previous)" radius={[4, 4, 0, 0]} barSize={20} isAnimationActive={false} />
        <Bar dataKey="current" fill="var(--color-current)" radius={[4, 4, 0, 0]} barSize={20} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* 11 — خط اتجاه الهامش */
export function MarginTrendChart({
  data,
  height = "h-40",
}: {
  data: { week: string; margin: number }[];
  height?: string;
}) {
  const config = {
    margin: { label: "الهامش %", color: palette.amber },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="week" reversed {...axisProps} />
        <YAxis {...axisProps} domain={[5.5, 7]} tickFormatter={(v) => `${axisNumber.format(v)}٪`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area dataKey="margin" type="monotone" fill="var(--color-margin)" fillOpacity={0.2} stroke="var(--color-margin)" strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}

/* 12 — مصغّر: اتجاه سريع داخل البطاقات (نبض الشركة) */
export function Sparkline({
  data,
  color = palette.emerald,
  height = "h-14",
}: {
  data: { day: string; sales: number }[];
  color?: string;
  height?: string;
}) {
  const config = { sales: { label: "قيمة" } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <AreaChart data={data} margin={{ top: 2, right: 2, left: 2, bottom: 0 }}>
        <XAxis dataKey="day" hide />
        <YAxis hide domain={["dataMin - 3", "dataMax + 3"]} />
        <Area dataKey="sales" type="monotone" fill={color} fillOpacity={0.15} stroke={color} strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}

/* 14 — حلقة قياس دائرية (Gauge) — نسبة واحدة كبيرة مع هدف */
export function GaugeRing({
  value,
  label,
  target = 100,
  color = palette.emerald,
  suffix = "٪",
  size = 120,
}: {
  value: number;
  label: string;
  target?: number;
  color?: string;
  suffix?: string;
  size?: number;
}) {
  const r = 46, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / target));
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label}: ${value}${suffix}`}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="#ece8dd" strokeWidth="11" />
        <circle
          cx="60" cy="60" r={r} fill="none"
          stroke={color} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          transform="rotate(-90 60 60)"
        />
        <text x="60" y="57" textAnchor="middle" fontSize="22" fontWeight="700" fill="#17202a">
          {axisNumber.format(value)}
          <tspan fontSize="12" fill="#6f7a89">{suffix}</tspan>
        </text>
        <text x="60" y="76" textAnchor="middle" fontSize="9.5" fill="#6f7a89">
          من {axisNumber.format(target)}{suffix}
        </text>
      </svg>
      <div className="mt-1 text-center text-[11.5px] font-semibold text-stone-600">{label}</div>
    </div>
  );
}

/* 15 — شريط تكديس 100٪ — تركيب الفئات (أعمار الديون، الصلاحية…) */
export function StackedBar({
  slices,
  height = 22,
}: {
  slices: { label: string; value: number; color: string }[];
  height?: number;
}) {
  const total = slices.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <div>
      <div className="flex w-full overflow-hidden rounded-full" style={{ height }} role="img" aria-label="تركيب النسب">
        {slices.map((s) => (
          <div
            key={s.label}
            style={{ background: s.color, width: `${(s.value / total) * 100}%` }}
            className="relative first:rounded-r-full last:rounded-l-full"
            title={`${s.label}: ${axisNumber.format(s.value)} (${Math.round((s.value / total) * 100)}٪)`}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {slices.map((s) => (
          <span key={s.label} className="flex items-center gap-1 text-[11px] text-stone-600">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.label} <b className="tabular-nums">{axisNumber.format(s.value)}</b> ({Math.round((s.value / total) * 100)}٪)
          </span>
        ))}
      </div>
    </div>
  );
}

/* 16 — أعمدة مزدوجة: ميزانية مقابل فعلي لكل مدينة + خط الهامش */
export function BudgetColumnsChart({
  data,
  height = "h-52",
}: {
  data: { city: string; budget: number; actual: number; marginPlan: number; marginNow: number }[];
  height?: string;
}) {
  const config = {
    budget: { label: "الميزانية (م)", color: palette.stone },
    actual: { label: "الفعلي (م)", color: palette.emerald },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="city" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="budget" fill="var(--color-budget)" radius={[4, 4, 0, 0]} barSize={18} isAnimationActive={false} />
        <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} barSize={18} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* 17 — خط مزدوج: المبيعات مقابل التحصيل (اتجاه 7 أيام) */
export function SalesCollectionTrendChart({
  data,
  height = "h-52",
}: {
  data: { day: string; sales: number; collection: number }[];
  height?: string;
}) {
  const config = {
    sales: { label: "المبيعات (م)", color: palette.teal },
    collection: { label: "التحصيل (م)", color: palette.emerald },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="day" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Area dataKey="sales" type="monotone" fill="var(--color-sales)" fillOpacity={0.12} stroke="var(--color-sales)" strokeWidth={2} isAnimationActive={false} />
        <Line dataKey="collection" type="monotone" stroke="var(--color-collection)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
      </ComposedChart>
    </ChartContainer>
  );
}

/* 18 — مصفوفة حرارية: كثافة الزيارات (مندوب × يوم الأسبوع) */
export function VisitsHeatmap({
  rows,
  days,
  max = 10,
}: {
  rows: { name: string; visits: number[] }[];
  days: string[];
  max?: number;
}) {
  const shade = (v: number) => {
    if (v === 0) return "#f3f0e8";
    const t = Math.min(1, v / max);
    return `rgba(30, 90, 122, ${0.15 + 0.75 * t})`;
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[380px] border-separate border-spacing-0.5 text-center" aria-label="كثافة الزيارات حسب اليوم">
        <thead>
          <tr>
            <th className="w-16 text-[10px] font-medium text-stone-400"></th>
            {days.map((d) => (
              <th key={d} className="text-[10px] font-medium text-stone-500">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="text-[11.5px] font-semibold text-stone-700">{r.name}</td>
              {r.visits.map((v, i) => (
                <td key={i}>
                  <div
                    className="grid h-8 place-items-center rounded-md text-[11px] font-bold tabular-nums text-white"
                    style={{ background: shade(v), color: v / max > 0.45 || v === 0 ? (v === 0 ? "#a39e90" : "#fff") : "#fff" }}
                    title={`${r.name} — ${days[i]}: ${v} زيارة`}
                  >
                    {v}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* 19 — أعمدة أثر الخصم: ربح قبل/بعد الخصم لكل طلب */
export function DiscountImpactChart({
  data,
  height = "h-52",
}: {
  data: { name: string; before: number; after: number }[];
  height?: string;
}) {
  const config = {
    before: { label: "الربح قبل الخصم (م)", color: palette.teal },
    after: { label: "الربح بعد الخصم (م)", color: palette.amber },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="name" reversed {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}م`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="before" fill="var(--color-before)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
        <Bar dataKey="after" fill="var(--color-after)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* 20 — عمودان أفقيان صغيران: مغلق بتأثير مقابل بلا تأثير */
export function ImpactClosedBars({ withImpact, withoutImpact }: { withImpact: number; withoutImpact: number }) {
  const total = withImpact + withoutImpact || 1;
  return (
    <div>
      <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-stone-100">
        <div className="bg-emerald-500" style={{ width: `${(withImpact / total) * 100}%` }} />
        <div className="bg-red-500" style={{ width: `${(withoutImpact / total) * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-stone-500">
        <span className="text-emerald-700 font-semibold">مغلق بتأثيث مثبت: {withImpact}</span>
        <span className="text-red-600 font-semibold">بلا تأثير: {withoutImpact}</span>
      </div>
    </div>
  );
}

/* بطاقة عنوان مخطط موحدة */
export function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[13px] font-bold text-stone-800">{title}</h3>
        {hint && <span className="text-[10px] text-stone-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/* 13 — تغطية تغذيات البيانات (أفقي، ملون حسب التغطية) — موثوقية البيانات */
export function ReliabilityCoverageChart({
  data,
  height = "h-64",
}: {
  data: { name: string; coverage: number }[];
  height?: string;
}) {
  const config = {
    coverage: { label: "التغطية %" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`${height} w-full aspect-auto`}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis type="number" domain={[0, 100]} {...axisProps} tickFormatter={(v) => `${axisNumber.format(v)}٪`} />
        <YAxis type="category" dataKey="name" orientation="right" width={104} {...axisProps} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ReferenceLine x={90} stroke={palette.emerald} strokeDasharray="5 4" />
        <ReferenceLine x={70} stroke={palette.red} strokeDasharray="5 4" />
        <Bar dataKey="coverage" radius={[0, 6, 6, 0]} barSize={14}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.coverage >= 90 ? palette.emerald : d.coverage >= 70 ? palette.amber : palette.red} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
