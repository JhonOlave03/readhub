import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { authService } from "@readhub/services/auth.service"
import { chatService } from "@readhub/services/chat.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"
import { CHAT_QUERY_MAX_CHARS } from "@readhub/config/ai"

// Único punto de entrada alcanzable desde el navegador que ejecuta
// chat.service.ts. Ese servicio depende de ANTHROPIC_API_KEY/OPENAI_API_KEY
// (vía lib/ai/completion.ts y vector-search.service.ts) y por lo tanto no
// puede importarse desde código que corra en el navegador — mismo motivo
// por el que embedding.service.ts necesitó su propio Route Handler de
// reindexación en una fase anterior. Este handler es intencionalmente
// "tonto": no contiene lógica RAG propia, solo valida la solicitud y
// delega en chatService.ask.
export async function POST(request: NextRequest) {
  const supabase = await createClient()

  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Debes iniciar sesión.")
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "El cuerpo de la solicitud debe ser JSON válido."
    )
  }

  const { query } = (body ?? {}) as Record<string, unknown>
  if (typeof query !== "string" || !query.trim()) {
    return apiError(422, "VALIDATION_ERROR", "La consulta no puede estar vacía.")
  }
  if (query.length > CHAT_QUERY_MAX_CHARS) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      `La consulta no puede superar los ${CHAT_QUERY_MAX_CHARS} caracteres.`
    )
  }

  try {
    // Se usa el cliente de sesión (no el admin) para que la búsqueda
    // semántica respete la misma visibilidad de artículos que el resto de
    // la aplicación (RLS vía match_article_embeddings, SECURITY INVOKER).
    const result = await chatService.ask(query, {}, supabase)

    // Traza mínima del pipeline RAG: sin esto, no había ninguna forma de
    // observar en el servidor cuántas fuentes recupera/usa cada consulta
    // real, lo cual bloqueaba la calibración empírica de
    // VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD /
    // CONTEXT_BUILDER_DEFAULT_MIN_SIMILARITY que ambas constantes dejan
    // pendiente (ver lib/constants/ai.ts).
    console.info("[POST /api/v1/chat]", {
      retrievedCount: result.metadata.retrievedCount,
      usedSourceCount: result.metadata.usedSourceCount,
      hasRelevantContext: result.hasRelevantContext,
      contextTruncated: result.metadata.contextTruncated,
      stopReason: result.metadata.stopReason,
    })

    return NextResponse.json({ success: true, data: result })
  } catch (err) {
    // Consistente con el resto de Route Handlers que orquestan servicios de
    // IA (reindex, articles POST/PUT): sin este log, un fallo de
    // OPENAI_API_KEY/ANTHROPIC_API_KEY o de match_article_embeddings no
    // dejaba ningún rastro en el servidor, solo el error devuelto al
    // cliente.
    console.error("[POST /api/v1/chat]", getErrorMessage(err))
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}
