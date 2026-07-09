"use client"

import * as React from "react"

import { getErrorMessage } from "@/lib/utils"
import type { ChatMessage, ChatResult } from "@readhub/types/chat"

interface ChatApiSuccess {
  success: true
  data: ChatResult
}

interface ChatApiError {
  success: false
  error: { code: string; message: string }
}

function createUserMessage(content: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "user",
    content,
    createdAt: new Date().toISOString(),
  }
}

function createAssistantMessage(result: ChatResult): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: result.answer,
    createdAt: new Date().toISOString(),
    sources: result.sources,
    hasRelevantContext: result.hasRelevantContext,
  }
}

function createErrorMessage(message: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: message,
    createdAt: new Date().toISOString(),
    isError: true,
  }
}

// El historial vive únicamente en memoria durante la sesión del usuario
// (useState), tal como pide esta fase — se pierde al recargar la página.
// La forma pública del hook (`messages` + `sendMessage`) ya queda lista
// para evolucionar a persistencia real sin tocar ningún componente (ver
// comentario en types/chat.ts).
//
// No contiene lógica de negocio ni de recuperación/generación: solo llama
// al Route Handler /api/v1/chat, que es el único puente hacia
// chat.service.ts (ver app/api/v1/chat/route.ts).
function useChat() {
  const [messages, setMessages] = React.useState<ChatMessage[]>([])
  const [loading, setLoading] = React.useState(false)

  const sendMessage = React.useCallback(async (query: string) => {
    const trimmed = query.trim()
    if (!trimmed) return

    setMessages((previous) => [...previous, createUserMessage(trimmed)])
    setLoading(true)

    try {
      const response = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      })

      const payload = (await response.json()) as ChatApiSuccess | ChatApiError

      if (!response.ok || !payload.success) {
        const message = !payload.success
          ? payload.error.message
          : "No se pudo obtener una respuesta."
        throw new Error(message)
      }

      setMessages((previous) => [...previous, createAssistantMessage(payload.data)])
    } catch (err) {
      setMessages((previous) => [...previous, createErrorMessage(getErrorMessage(err))])
    } finally {
      setLoading(false)
    }
  }, [])

  return { messages, loading, sendMessage }
}

export { useChat }
