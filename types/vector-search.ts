// Parámetros configurables de vectorSearchService.searchArticles /
// searchArticlesByEmbedding. Ver lib/constants/ai.ts para los valores por
// defecto y su justificación.
interface VectorSearchOptions {
  /** Número máximo de artículos a recuperar (Top-K). */
  topK?: number
  /** Similitud coseno mínima (0-1) para considerar un resultado relevante. */
  similarityThreshold?: number
}

// Subconjunto de `Article` con la información que el futuro Context
// Builder necesita para citar la fuente (título, resumen) y enlazar al
// artículo original (id → /article/{id}), sin arrastrar campos que no
// aplican a esta etapa (document_path, image_path).
interface VectorSearchArticle {
  id: string
  title: string
  summary: string | null
  authorId: string
  createdAt: string
}

interface VectorSearchResult {
  /** id de la fila en article_embeddings (identificador único del fragmento). */
  id: string
  articleId: string
  chunkIndex: number
  content: string
  similarity: number
  article: VectorSearchArticle
}

export type { VectorSearchOptions, VectorSearchArticle, VectorSearchResult }
