import type { ReactNode } from "react"
import { AlertCircle } from "lucide-react"

import { cn } from "@/lib/utils"

interface ErrorStateProps {
  title?: string
  message: string
  action?: ReactNode
  className?: string
}

function ErrorState({
  title = "Ha ocurrido un error",
  message,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-6 py-12 text-center sm:py-16",
        className
      )}
    >
      <AlertCircle className="size-8 text-destructive" />
      <div className="flex flex-col gap-1">
        <p className="font-sans text-base font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {action}
    </div>
  )
}

export { ErrorState }
