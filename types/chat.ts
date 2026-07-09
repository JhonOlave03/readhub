import type { ContextSource } from "@/types/context"

// Parámetros configurables de chatService.ask. Se reenvían tal cual a
// vector-search.service.ts / context-builder.service.ts — chat.service.ts
// no define sus propios valores por defecto, reutiliza los de cada
// servicio (ver lib/constants/ai.ts).
interface ChatOptions {
  topK?: number
  similarityThreshold?: number
  maxSources?: number
  minSimilarity?: number
  maxContextChars?: number
}

interface ChatMetadata {
  model: string
  stopReason: string | null
  /** Cantidad de fragmentos que devolvió vector-search.service.ts, antes del filtrado de context-builder.service.ts. */
  retrievedCount: number
  /** Cantidad de fuentes que realmente llegaron al prompt (== sources.length). */
  usedSourceCount: number
  contextTruncated: boolean
}

interface ChatResult {
  query: string
  /** Respuesta generada por Claude, fundamentada únicamente en `sources`. */
  answer: string
  /** false cuando no se encontró contenido relevante en ReadHub (ver NO_SOURCES_NOTICE en lib/ai/prompts.ts). */
  hasRelevantContext: boolean
  sources: ContextSource[]
  metadata: ChatMetadata
}

// ============================================================================
// Tipos de la interfaz conversacional (hooks/useChat.ts, components/chat/*)
// ============================================================================
// Cada mensaje ya lleva `id` + `createdAt` como si fuera una fila
// persistible desde ahora: si en una fase futura el historial pasa de
// useState (memoria, sesión) a persistencia real (p. ej. una tabla
// chat_messages), la forma de ChatMessage no cambiaría — solo cambiaría
// cómo useChat.ts obtiene y guarda `messages` (leer/escribir vía un futuro
// chat-history.service.ts en vez de useState), sin requerir cambios en los
// componentes que ya consumen esta forma.
type ChatMessageRole = "user" | "assistant"

interface ChatMessage {
  id: string
  role: ChatMessageRole
  content: string
  createdAt: string
  /** Solo presente en mensajes del asistente. */
  sources?: ContextSource[]
  /** Solo en mensajes del asistente: false si no se encontró contexto relevante en ReadHub. */
  hasRelevantContext?: boolean
  /** true si este mensaje representa un error de la solicitud (no una respuesta real del asistente). */
  isError?: boolean
}

export type { ChatOptions, ChatMetadata, ChatResult, ChatMessageRole, ChatMessage }
