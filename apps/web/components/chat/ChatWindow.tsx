"use client"

import * as React from "react"
import { MessageCircle } from "lucide-react"

import { ChatMessage } from "@/components/chat/ChatMessage"
import { ChatInput } from "@/components/chat/ChatInput"
import { LoadingMessage } from "@/components/chat/LoadingMessage"
import { EmptyState } from "@/components/layout/EmptyState"
import { cn } from "@/lib/utils"
import type { ChatMessage as ChatMessageType } from "@readhub/types/chat"

interface ChatWindowProps {
  messages: ChatMessageType[]
  loading: boolean
  onSend: (query: string) => void
  className?: string
}

function ChatWindow({ messages, loading, onSend, className }: ChatWindowProps) {
  const bottomRef = React.useRef<HTMLDivElement>(null)

  // Desplazamiento automático hacia el mensaje más reciente cada vez que
  // se agrega uno nuevo o cambia el estado de carga (aparece/desaparece
  // el indicador de "escribiendo").
  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages.length, loading])

  return (
    <div
      className={cn(
        "flex h-[75vh] min-h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-card",
        className
      )}
    >
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {messages.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="size-5" />}
            title="Pregúntale algo a ReadHub"
            description="El asistente responde únicamente con información de los artículos publicados en la plataforma."
            className="h-full justify-center border-none py-0"
          />
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
            {loading && <LoadingMessage />}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="border-t border-border px-4 py-3 sm:px-6">
        <ChatInput onSend={onSend} loading={loading} />
      </div>
    </div>
  )
}

export { ChatWindow }
