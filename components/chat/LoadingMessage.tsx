import { Bot } from "lucide-react"

import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

interface LoadingMessageProps {
  className?: string
}

// Indicador de carga mientras se espera la respuesta del asistente.
// Reutiliza Skeleton (ya existente en el sistema de diseño) en vez de
// introducir un spinner de texto o "..." parpadeante propio.
function LoadingMessage({ className }: LoadingMessageProps) {
  return (
    <div className={cn("flex items-end gap-2", className)}>
      <span className="mb-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
        <Bot className="size-3.5" />
      </span>
      <div
        role="status"
        aria-label="El asistente está escribiendo"
        className="flex w-fit max-w-[85%] flex-col gap-2 rounded-2xl rounded-bl-sm bg-muted px-4 py-3 sm:max-w-[75%]"
      >
        {/* bg-muted-foreground/25 en vez del bg-muted por defecto de
        Skeleton: la burbuja contenedora ya es bg-muted, así que el tono por
        defecto quedaba sin contraste visible. */}
        <Skeleton className="h-3 w-40 bg-muted-foreground/25" />
        <Skeleton className="h-3 w-52 bg-muted-foreground/25" />
        <Skeleton className="h-3 w-28 bg-muted-foreground/25" />
      </div>
    </div>
  )
}

export { LoadingMessage }
