import * as React from "react"
import { ArrowDown, ArrowUp, Minus } from "lucide-react"

import { cn } from "@/lib/utils"

const numberFormat = new Intl.NumberFormat("ar-IQ", { maximumFractionDigits: 1 })

export type MetricSize = "hero" | "inline" | "compact"

const valueSizes: Record<MetricSize, string> = {
  hero: "text-section",
  inline: "text-title",
  compact: "text-body",
}

const directions = {
  up: { Icon: ArrowUp, word: "ارتفع" },
  down: { Icon: ArrowDown, word: "انخفض" },
  flat: { Icon: Minus, word: "لم يتغيّر" },
} as const

function Metric({
  label,
  value,
  note,
  size = "hero",
  delta,
  hint,
  sparkline,
  icon,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  label: string
  value: React.ReactNode
  note?: string
  size?: MetricSize
  icon?: React.ReactNode
  delta?: { value: number; direction: keyof typeof directions; good?: boolean; unit?: string }
  hint?: string
  sparkline?: React.ReactNode
}) {
  const hintId = React.useId()
  const deltaTone =
    delta?.good === undefined
      ? "text-[var(--ink-3-accessible)]"
      : delta.good
        ? "text-[var(--ok)]"
        : "text-[var(--danger)]"

  return (
    <div data-slot="metric" className={cn("flex min-w-0 flex-col gap-1", className)} {...props}>
      <span className="flex items-center gap-1.5 text-meta text-[var(--ink-2)]">
        {icon ? <span aria-hidden="true" className="shrink-0 [&>svg]:size-[var(--icon-sm)]">{icon}</span> : null}
        {label}
      </span>

      <span
        className={cn("font-bold leading-tight [overflow-wrap:anywhere]", valueSizes[size])}
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {value}
      </span>

      {delta ? (
        <span className={cn("inline-flex items-center gap-1 text-meta font-semibold", deltaTone)}>
          {React.createElement(directions[delta.direction].Icon, {
            "aria-hidden": true,
            className: "size-[var(--icon-sm)]",
          })}
          <span aria-hidden="true">{numberFormat.format(delta.value)}{delta.unit ?? "٪"}</span>
          <span className="sr-only">
            {directions[delta.direction].word} بمقدار {numberFormat.format(Math.abs(delta.value))}
            {delta.unit ?? " بالمئة"} {delta.good === false ? "وهذا غير مرغوب" : ""}
          </span>
        </span>
      ) : null}

      {sparkline ? <div aria-hidden="true" className="h-8">{sparkline}</div> : null}

      {note || hint ? (
        <span id={hintId} className="text-caption text-[var(--ink-3-accessible)]">
          {hint ?? note}
        </span>
      ) : null}
    </div>
  )
}

export { Metric }
