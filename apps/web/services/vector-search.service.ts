import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import { generateEmbedding } from "@readhub/ai/embeddings"
import { articleService } from "@/services/article.service"
import {
  EMBEDDING_DIMENSIONS,
  VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD,
  VECTOR_SEARCH_DEFAULT_TOP_K,
  VECTOR_SEARCH_MAX_TOP_K,
} from "@readhub/config/ai"
import type { Database } from "@readhub/types/database"
import type { VectorSearchOptions, VectorSearchResult } from "@readhub/types/vector-search"

// Igual que embedding.service.ts, este servicio depende de
// OPENAI_API_KEY (a través de generateEmbedding): solo puede ejecutarse en
// servidor. El cliente de Supabase sí sigue el patrón habitual del resto
// de services/*.ts (por defecto el de navegador, sobrescribible con el de
// servidor desde un Route Handler) porque es lo que determina qué
// artículos puede ver quien busca: match_article_embeddings es
// SECURITY INVOKER (ver supabase/migrations/20260708120040_...), así que
// la política RLS "article_embeddings_select_public" filtra los
// resultados según el rol de ese cliente — nunca se usa el cliente admin
// aquí, para no filtrar contenido privado a quien busca.
function resolveTopK(topK?: number): number {
  const value = topK ?? VECTOR_SEARCH_DEFAULT_TOP_K
  return Math.min(Math.max(1, Math.trunc(value)), VECTOR_SEARCH_MAX_TOP_K)
}

// Punto de entrada reutilizable para cuando ya se dispone de un embedding
// (p. ej. una fase futura de chat que reutiliza el embedding de una
// consulta anterior, o "artículos similares a este" a partir del embedding
// ya almacenado de otro artículo) sin pagar una llamada redundante al
// proveedor de embeddings.
async function searchArticlesByEmbedding(
  embedding: number[],
  options: VectorSearchOptions = {},
  supabase: SupabaseClient<Database> = createClient()
): Promise<VectorSearchResult[]> {
  if (embedding.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Dimensión de embedding de consulta inesperada: se recibieron ${embedding.length}, se esperaban ${EMBEDDING_DIMENSIONS}.`
    )
  }

  const topK = resolveTopK(options.topK)
  const similarityThreshold =
    options.similarityThreshold ?? VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD

  const { data: matches, error } = await supabase.rpc("match_article_embeddings", {
    query_embedding: JSON.stringify(embedding),
    match_count: topK,
    similarity_threshold: similarityThreshold,
  })

  if (error) throw error
  if (!matches || matches.length === 0) return []

  const articleIds = Array.from(new Set(matches.map((match) => match.article_id)))
  const articles = await articleService.getArticlesByIds(articleIds, supabase)
  const articlesById = new Map(articles.map((article) => [article.id, article]))

  // match_article_embeddings ya devuelve las filas ordenadas por distancia
  // coseno (más relevante primero); ese orden se reconstruye aquí de forma
  // explícita en vez de asumir que `.in()` lo preserva (no lo garantiza).
  return matches
    .map((match): VectorSearchResult | null => {
      const article = articlesById.get(match.article_id)
      // El artículo pudo eliminarse o volverse privado entre la
      // generación del embedding y esta búsqueda; RLS ya lo excluyó de
      // articleService.getArticlesByIds, así que se descarta el
      // resultado en vez de romper la búsqueda completa.
      if (!article) return null

      return {
        id: match.id,
        articleId: match.article_id,
        chunkIndex: match.chunk_index,
        content: match.content,
        similarity: match.similarity,
        article: {
          id: article.id,
          title: article.title,
          summary: article.summary,
          authorId: article.author_id,
          createdAt: article.created_at,
        },
      }
    })
    .filter((result): result is VectorSearchResult => result !== null)
}

// Punto de entrada principal: consulta en lenguaje natural -> resultados
// estructurados. Sigue el flujo completo pedido para esta fase (embedding
// de la consulta -> búsqueda por similitud -> Top-K -> resultado
// estructurado), reutilizando generateEmbedding (lib/ai/embeddings.ts) y
// match_article_embeddings (fase de infraestructura vectorial) sin
// duplicar ninguna de las dos.
async function searchArticles(
  query: string,
  options: VectorSearchOptions = {},
  supabase: SupabaseClient<Database> = createClient()
): Promise<VectorSearchResult[]> {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) {
    throw new Error("La consulta de búsqueda no puede estar vacía.")
  }

  const { embedding } = await generateEmbedding(trimmedQuery)
  return searchArticlesByEmbedding(embedding, options, supabase)
}

export const vectorSearchService = {
  searchArticles,
  searchArticlesByEmbedding,
}
