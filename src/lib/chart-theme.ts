// ألوان الرسوم — قارئ للتوكنات في globals.css. لا hex هنا مطلقًا.
//
// المفاتيح الدلالية (ok/warn/danger/info/neutral) هي المستقبل، وتُستخدم في الرسوم الجديدة.
// المفاتيح القديمة (emerald/amber/red/stone/teal/yellow) باقية كـaliases حتى لا تُلمس
// ملفات الرسوم، وتُحذف في Phase 3 بعد تحويل الرسوم إلى المفاتيح الدلالية.
// انظر docs/DESIGN_DEBT.md §3.
//
// كل alias يشير إلى التوكن الذي يحمل القيمة القديمة بالبايت، فالرسوم لا تتغيّر بكسلًا:
//   emerald = #2b7a50 = --color-emerald-600  (درجة اللوحة، لا --ok الذي غُمِّق للتباين)
//   amber   = #9a6a08 = --color-amber-600
//   red     = #b0213a = --danger
//   stone   = #6f7a89 = --ink-3
//   teal    = #1e5a7a = --finance
//   yellow  = #a8832a = --brass
export const palette = {
  // دلالية — للاستخدام في الرسوم الجديدة
  ok: "var(--ok)",
  warn: "var(--warn)",
  danger: "var(--danger)",
  info: "var(--info)",
  neutral: "var(--neutral)",

  // aliases قديمة — لا تُحذف قبل انتهاء هجرة Phase 3
  emerald: "var(--color-emerald-600)",
  amber: "var(--color-amber-600)",
  red: "var(--danger)",
  stone: "var(--ink-3)",
  teal: "var(--finance)",
  yellow: "var(--brass)", // زخرفي فقط — لا سلسلة بيانات أبدًا

  role: "var(--role)",
} as const;

export const axisProps = {
  // نص المحاور 11px = --text-caption، ويطابق مواصفة الهوية الأصلية للرسوم.
  tick: { fill: "var(--ink-3)", fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: "var(--line)" },
} as const;

export const gridProps = {
  stroke: "var(--line-2)",
  strokeDasharray: "3 3",
  horizontal: true,
  vertical: false,
} as const;
