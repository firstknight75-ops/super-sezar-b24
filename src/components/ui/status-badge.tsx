import * as React from "react"
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock3,
  GitBranch,
  Info,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react"

import { cn } from "@/lib/utils"

export type StatusBadgeKind = "stage" | "task" | "rejection"

type Tone = "neutral" | "info" | "teal" | "warn" | "ok" | "danger"

// لون + أيقونة + نص. اللون وحده لا ينقل الحالة.
const tones: Record<Tone, string> = {
  neutral: "bg-[var(--neutral-bg)] border-[var(--neutral-border)] text-[var(--neutral)]",
  info: "bg-[var(--info-bg)] border-[var(--info-border)] text-[var(--info)]",
  teal: "bg-[var(--finance-bg)] border-[var(--finance)] text-[var(--finance)]",
  warn: "bg-[var(--warn-bg)] border-[var(--warn-border)] text-[var(--warn)]",
  ok: "bg-[var(--ok-bg)] border-[var(--ok-border)] text-[var(--ok)]",
  danger: "bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger)]",
}

type Entry = { tone: Tone; label: string; Icon: typeof Info }

const stages: Record<string, Entry> = {
  proposed: { tone: "neutral", label: "مقترحة", Icon: CircleDashed },
  approved: { tone: "info", label: "معتمدة", Icon: Info },
  assigned: { tone: "teal", label: "مكلَّفة", Icon: Sparkles },
  impact: { tone: "warn", label: "قياس الأثر", Icon: Clock3 },
  closed: { tone: "ok", label: "مغلقة", Icon: CheckCircle2 },
  rejected: { tone: "danger", label: "مرفوضة", Icon: XCircle },
  sales: { tone: "info", label: "المبيعات", Icon: Sparkles }, stock: { tone: "warn", label: "المخزون", Icon: AlertTriangle },
  coverage: { tone: "neutral", label: "التغطية", Icon: CircleDashed }, cash: { tone: "teal", label: "التحصيل", Icon: Info }, offer: { tone: "ok", label: "العروض", Icon: Clock3 },
}

const tasks: Record<string, Entry> = {
  pending: { tone: "neutral", label: "بانتظار التنفيذ", Icon: CircleDashed },
  proven: { tone: "ok", label: "بدليل", Icon: CheckCircle2 },
  overdue: { tone: "danger", label: "متأخرة", Icon: Clock3 },
}

const rejections: Record<string, Entry> = {
  "wrong-stage": { tone: "warn", label: "مرحلة غير صحيحة", Icon: AlertTriangle },
  "wrong-role": { tone: "danger", label: "دور غير مخوَّل", Icon: ShieldAlert },
  "guard-failed": { tone: "danger", label: "حارس فاشل", Icon: ShieldAlert },
  "version-conflict": { tone: "warn", label: "تعارض نسخ", Icon: GitBranch },
}

const tables: Record<StatusBadgeKind, Record<string, Entry>> = {
  stage: stages,
  task: tasks,
  rejection: rejections,
}

function StatusBadge({
  kind,
  value,
  detail,
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  kind: StatusBadgeKind
  value: string
  detail?: string
  label?: string
}) {
  const entry = tables[kind][value]
  if (!entry) return null
  const { tone, label: entryLabel, Icon } = entry
  const text = label ?? entryLabel

  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      // الرفض الحرج يُعلَن فورًا؛ المراحل مجرد حالة تُقرأ عند المرور
      role={kind === "rejection" && tone === "danger" ? "alert" : "status"}
      aria-label={detail ? `${text} — ${detail}` : undefined}
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-1.5 rounded-sezar-full border px-2.5 py-0.5 text-caption font-semibold",
        tones[tone],
        className
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="size-[var(--icon-sm)] shrink-0" />
            <span className="truncate">{text}</span>
</span>
  )
}

export { StatusBadge }
