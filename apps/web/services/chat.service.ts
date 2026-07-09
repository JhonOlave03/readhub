import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import { vectorSearchService } from "@/services/vector-search.service"
import { contextBuilderService } from "@readhub/ai/context-builder.service"
import { generateCompletion } from "@readhub/ai/completion"
import { RAG_SYSTEM_INSTRUCTIONS } from "@readhub/ai/prompts"
import type { Database } from "@readhub/types/database"
import type { ChatOptions, ChatResult } from "@readhub/types/chat"

// Único punto de entrada del asistente conversacional. Orquesta el flujo
// RAG completo reutilizando exclusivamente los servicios ya implementados
// en fases anteriores — no contiene lógica de recuperación, de embeddings
// ni de construcción de contexto propia:
//
//   consulta -> vectorSearchService.searchArticles (embedding + búsqueda)
//            -> contextBuilderService.buildContext (selección + prompt)
//            -> generateCompletion (Claude)
//            -> ChatResult estructurado
//
// Igual que embedding.service.ts y vector-search.service.ts, depende de un
// proveedor de IA (aquí, ANTHROPIC_API_KEY vía lib/ai/completion.ts) y por
// lo tanto solo puede ejecutarse en servidor.
async function ask(
  query: string,
  options: ChatOptions = {},
  supabase: SupabaseClient<Database> = createClient()
): Promise<ChatResult> {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) {
    throw new Error("La consulta no puede estar vacía.")
  }

  // 1-2) Embedding de la consulta + búsqueda semántica. Ambos pasos ya
  // están encapsulados en searchArticles (generateEmbedding se llama ahí,
  // no aquí, para no duplicar esa lógica — ver vector-search.service.ts).
  const searchResults = await vectorSearchService.searchArticles(
    trimmedQuery,
    { topK: options.topK, similarityThreshold: options.similarityThreshold },
    supabase
  )

  // 3) Construcción del contexto: selección, orden, presupuesto y prompt
  // estructurado — nada de esto se reimplementa aquí.
  const context = contextBuilderService.buildContext(trimmedQuery, searchResults, {
    maxSources: options.maxSources,
    minSimilarity: options.minSimilarity,
    maxContextChars: options.maxContextChars,
  })

  // 4-5) Invocación a Claude y recepción de la respuesta. El prompt ya
  // instruye al modelo a responder únicamente con las fuentes recuperadas
  // y a admitir explícitamente cuando no hay información suficiente (ver
  // lib/ai/prompts.ts) — chat.service.ts no necesita lógica adicional para
  // ese caso, solo reportarlo en `hasRelevantContext`.
  const completion = await generateCompletion(RAG_SYSTEM_INSTRUCTIONS, context.userMessage)

  // 6) Resultado estructurado.
  return {
    query: trimmedQuery,
    answer: completion.text,
    hasRelevantContext: context.sources.length > 0,
    sources: context.sources,
    metadata: {
      model: completion.model,
      stopReason: completion.stopReason,
      retrievedCount: searchResults.length,
      usedSourceCount: context.sources.length,
      contextTruncated: context.stats.contextTruncated,
    },
  }
}

export const chatService = {
  ask,
}
