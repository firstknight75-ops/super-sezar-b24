"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--error-bg": "var(--color-red-50)",
          "--error-border": "var(--color-red-300)",
          "--error-text": "var(--color-red-700)",
          "--warning-bg": "var(--color-amber-50)",
          "--warning-border": "var(--color-amber-300)",
          "--warning-text": "var(--color-amber-900)",
          "--success-bg": "var(--color-emerald-50)",
          "--success-border": "var(--color-emerald-300)",
          "--success-text": "var(--color-emerald-700)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
