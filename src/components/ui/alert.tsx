import * as React from "react"
import { AlertTriangle, CheckCircle2, FlaskConical, Info, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"

export type AlertTone = "info" | "success" | "warning" | "error" | "demo"

// اللون لا يحمل المعنى وحده: كل نبرة لها أيقونة، والنص يبقى بلون --ink لا بلون الحالة.
const tones: Record<AlertTone, { box: string; icon: string; Icon: typeof Info }> = {
  info: { box: "bg-[var(--info-bg)] border-[var(--info-border)]", icon: "text-[var(--info)]", Icon: Info },
  success: { box: "bg-[var(--ok-bg)] border-[var(--ok-border)]", icon: "text-[var(--ok)]", Icon: CheckCircle2 },
  warning: { box: "bg-[var(--warn-bg)] border-[var(--warn-border)]", icon: "text-[var(--warn)]", Icon: AlertTriangle },
  error: { box: "bg-[var(--danger-bg)] border-[var(--danger-border)]", icon: "text-[var(--danger)]", Icon: XCircle },
  demo: { box: "bg-[var(--role-soft)] border-[var(--role-line)]", icon: "text-[var(--role-deep)]", Icon: FlaskConical },
}

function Alert({
  tone = "info",
  title,
  action,
  onClose,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  tone?: AlertTone
  title?: React.ReactNode
  action?: React.ReactNode
  onClose?: () => void
}) {
  const { box, icon, Icon } = tones[tone]

  return (
    <div
      data-slot="alert"
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-sezar-sm border px-4 py-3 text-[var(--ink)]",
        box,
        className
      )}
      {...props}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 shrink-0 size-[var(--icon-md)]", icon)} />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-title font-semibold">{title}</p> : null}
        {children ? (
          <div className="text-body text-[var(--ink-2)] [&_p]:leading-relaxed">{children}</div>
        ) : null}
      </div>
      {action}
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التنبيه"
          className="shrink-0 rounded-sezar-xs p-1 text-[var(--ink-3-accessible)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        >
          <XCircle aria-hidden="true" className="size-[var(--icon-sm)]" />
        </button>
      ) : null}
    </div>
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="alert-title" className={cn("text-title font-semibold", className)} {...props} />
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-body text-[var(--ink-2)]", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
