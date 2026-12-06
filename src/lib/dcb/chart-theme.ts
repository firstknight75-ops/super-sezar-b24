// مؤقتًا: نسخة C8 Phase 1 (الأصل). النسخة التشغيلية في components/cycle/chart-theme.ts.
// توحيد في C8.5 بعد إزالة dcb/.
export const palette = {
  emerald: "#2b7a50",
  amber: "#9a6a08",
  red: "#b0213a",
  stone: "#6f7a89",
  teal: "#1e5a7a",
  yellow: "#a8832a",
  role: "var(--role)",
} as const;

export const axisProps = {
  tick: { fill: palette.stone, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: "#e0dbce" },
} as const;

export const gridProps = {
  stroke: "#ece8dd",
  strokeDasharray: "3 3",
  horizontal: true,
  vertical: false,
} as const;
