"use client"

import * as React from "react"
import { AlertCircle, Bot, User as UserIcon } from "lucide-react"

import { SourcesList } from "@/components/chat/SourcesList"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { ChatMessage as ChatMessageType } from "@readhub/types/chat"

const REVEAL_DURATION_MS = 700
const REVEAL_TICK_MS = 16

// Renderizado progresivo del lado del cliente: chat.service.ts (fase
// anterior) devuelve la respuesta completa de una sola vez a propósito —
// modificar la integración con Claude para streaming real está fuera de
// alcance de esta fase ("no modificar... integración con Claude"). Este
// hook simula la revelación progresiva sobre el texto ya recibido
// (efecto "máquina de escribir"), documentado como tal en el informe
// técnico.
function useTypewriter(text: string, enabled: boolean): string {
  const [revealed, setRevealed] = React.useState(enabled ? "" : text)

  React.useEffect(() => {
    if (!enabled) return

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    if (prefersReducedMotion || text.length === 0) {
      setRevealed(text)
      return
    }

    const totalTicks = Math.max(1, Math.round(REVEAL_DURATION_MS / REVEAL_TICK_MS))
    const charsPerTick = Math.max(1, Math.ceil(text.length / totalTicks))
    let shown = 0

    const interval = setInterval(() => {
      shown = Math.min(text.length, shown + charsPerTick)
      setRevealed(text.slice(0, shown))
      if (shown >= text.length) clearInterval(interval)
    }, REVEAL_TICK_MS)

    return () => clearInterval(interval)
    // Se ejecuta una sola vez al montar el componente. Cada mensaje se
    // monta una única vez (key={message.id} en ChatWindow), así que
    // agregar mensajes nuevos nunca reanima los ya existentes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return revealed
}

interface ChatMessageProps {
  message: ChatMessageType
  className?: string
}

function ChatMessage({ message, className }: ChatMessageProps) {
  const isUser = message.role === "user"
  const shouldAnimate = !isUser && !message.isError
  const displayedContent = useTypewriter(message.content, shouldAnimate)

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2",
        isUser ? "items-end" : "items-start",
        className
      )}
    >
      <div className="flex items-end gap-2">
        {!isUser && (
          <span
            className={cn(
              "mb-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
              message.isError
                ? "bg-destructive/10 text-destructive"
                : "bg-accent/10 text-accent"
            )}
          >
            {message.isError ? (
              <AlertCircle className="size-3.5" />
            ) : (
              <Bot className="size-3.5" />
            )}
          </span>
        )}

        <div
          role={message.isError ? "alert" : undefined}
          className={cn(
            "w-fit max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap sm:max-w-[75%]",
            isUser && "rounded-br-sm bg-primary text-primary-foreground",
            !isUser && !message.isError && "rounded-bl-sm bg-muted text-foreground",
            message.isError && "rounded-bl-sm bg-destructive/10 text-destructive"
          )}
        >
          {displayedContent}
        </div>

        {isUser && (
          <span className="mb-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <UserIcon className="size-3.5" />
          </span>
        )}
      </div>

      {!isUser && !message.isError && message.hasRelevantContext === false && (
        <Badge variant="outline" className="ml-8 text-muted-foreground">
          Sin fuentes relevantes en ReadHub
        </Badge>
      )}

      {!isUser && !message.isError && message.sources && message.sources.length > 0 && (
        <div className="ml-8 w-full max-w-[85%] sm:max-w-[75%]">
          <SourcesList sources={message.sources} />
        </div>
      )}
    </div>
  )
}

export { ChatMessage }
