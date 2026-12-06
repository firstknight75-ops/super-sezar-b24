import * as React from "react"
import { ArrowDown, ArrowUp } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { cn } from "@/lib/utils"

export type Column<T> = {
  key: keyof T & string
  label: string
  align?: "start" | "end"
  width?: string
  render?: (row: T) => React.ReactNode
}

export type DataTableProps<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  caption: string
  emptyState?: React.ReactNode
  loading?: boolean
  density?: "comfortable" | "compact"
  sortKey?: string
  sortDir?: "asc" | "desc"
  onSort?: (key: string) => void
  cellDir?: (row: T) => "rtl" | "ltr"
  className?: string
}

const ARABIC = /[\u0600-\u06FF]/
// معرّف لاتيني أو رقم في جدول عربي يُغلَّف بـ<bdi> وإلا قلب اتجاه الصف
const autoDir = (s: string): "ltr" | "rtl" => (!ARABIC.test(s) && /[A-Za-z0-9]/.test(s) ? "ltr" : "rtl")
const aligns = { start: "text-start", end: "text-end tabular-nums" } as const

export function DataTable<T>({
  columns, rows, rowKey, caption, emptyState, loading = false,
  density = "comfortable", sortKey, sortDir, onSort, cellDir, className,
}: DataTableProps<T>) {
  const pad = density === "compact" ? "px-3 py-2" : "p-3"
  const side = (a?: Column<T>["align"]) => aligns[a ?? "start"]

  const cell = (row: T, col: Column<T>) => {
    const raw = row[col.key]
    const value = col.render ? col.render(row) : String(raw ?? "")
    const dir = cellDir ? cellDir(row) : autoDir(typeof raw === "string" ? raw : "")
    return dir === "ltr" ? <bdi>{value}</bdi> : value
  }

  const head = (col: Column<T>) => {
    const active = sortKey === col.key
    const ariaSort: "none" | "ascending" | "descending" | undefined = !onSort
      ? undefined
      : active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
    return (
      <th key={col.key} scope="col" aria-sort={ariaSort} style={col.width ? { width: col.width } : undefined}
        className={cn(pad, "text-caption font-semibold text-[var(--ink-2)]", side(col.align))}>
        {onSort ? (
          <button type="button" onClick={() => onSort(col.key)} className="inline-flex items-center gap-1 rounded-sezar-xs hover:text-[var(--ink)]">
            {col.label}
            {active ? (sortDir === "asc" ? <ArrowUp aria-hidden="true" className="size-[var(--icon-sm)]" /> : <ArrowDown aria-hidden="true" className="size-[var(--icon-sm)]" />) : null}
          </button>
        ) : col.label}
      </th>
    )
  }

  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <table dir="rtl" className="w-full border-collapse text-right" aria-busy={loading || undefined}
        aria-rowcount={loading ? undefined : rows.length + 1} aria-colcount={columns.length}>
        <caption className="pb-2 text-right text-meta text-[var(--ink-3-accessible)]">{caption}</caption>
        <thead><tr className="border-b border-[var(--line)]">{columns.map(head)}</tr></thead>
        <tbody>
          {loading ? [0, 1, 2].map((i) => (
            <tr key={i} className="border-b border-[var(--line-2)]">
              {columns.map((col) => <td key={col.key} className={pad}><span className="block h-3 w-full rounded-sezar-xs bg-[var(--surface-2)] ring-1 ring-[var(--line-2)]" /></td>)}
            </tr>
          )) : rows.map((row) => (
            <tr key={rowKey(row)} className="border-b border-[var(--line-2)] last:border-0">
              {columns.map((col, i) => i === 0
                ? <th key={col.key} scope="row" className={cn(pad, "text-body font-normal", side(col.align))}>{cell(row, col)}</th>
                : <td key={col.key} className={cn(pad, "text-body", side(col.align))}>{cell(row, col)}</td>)}
            </tr>
          ))}
          {!loading && rows.length === 0 ? (
            <tr><td colSpan={columns.length} className="p-3">{emptyState ?? <Alert tone="info">لا بيانات لعرضها.</Alert>}</td></tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}
