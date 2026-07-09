import type { SupabaseClient } from "@supabase/supabase-js"

import { createAdminClient } from "@readhub/database/admin"
import { storageService } from "@/services/storage.service"
import { buildEmbeddingText, generateEmbedding } from "@readhub/ai/embeddings"
import { extractPlainText } from "@readhub/ai/document-extraction"
import { EMBEDDING_DIMENSIONS } from "@readhub/config/ai"
import type { Database } from "@readhub/types/database"

interface ArticleEmbeddingResult {
  articleId: string
  chunkIndex: number
  dimensions: number
}

// Este servicio es un proceso del sistema, no una acción de usuario final:
// a diferencia del resto de services/*.ts (que por defecto usan el cliente
// de navegador para que Hooks y Route Handlers compartan la misma lógica),
// aquí el cliente por defecto es el admin/service-role
// (@readhub/database/admin), porque `article_embeddings` no tiene políticas
// RLS de escritura para anon/authenticated (ver
// supabase/migrations/20260708120020_create_article_embeddings_policies.sql)
// y porque debe poder leer también artículos privados (is_public = false),
// que hoy ninguna política de SELECT expone ni siquiera a su propio autor.
async function buildArticleDocumentText(
  documentPath: string,
  supabase: SupabaseClient<Database>
): Promise<string> {
  const extension = documentPath.split(".").pop() ?? ""
  const blob = await storageService.downloadArticleDocument(documentPath, supabase)
  const bytes = await blob.arrayBuffer()
  return extractPlainText(bytes, extension)
}

// Único chunk por artículo (chunk_index = 0): el chunking real de
// documentos largos es responsabilidad de la fase de indexación
// automática, no de esta fase. La columna ya está preparada para eso (ver
// UNIQUE(article_id, chunk_index) en la migración), así que soportarlo más
// adelante no requerirá tocar esta función, solo llamarla una vez por
// chunk con un chunk_index distinto.
async function generateArticleEmbedding(
  articleId: string,
  supabase: SupabaseClient<Database> = createAdminClient()
): Promise<ArticleEmbeddingResult> {
  const { data: article, error: articleError } = await supabase
    .from("articles")
    .select("id, title, summary, document_path")
    .eq("id", articleId)
    .single()

  if (articleError) throw articleError
  if (!article) throw new Error(`Artículo ${articleId} no encontrado.`)

  const documentText = article.document_path
    ? await buildArticleDocumentText(article.document_path, supabase)
    : ""

  const { text, truncated } = buildEmbeddingText({
    title: article.title,
    summary: article.summary,
    content: documentText,
  })

  if (!text) {
    throw new Error(
      `El artículo ${articleId} no tiene contenido indexable (sin título, resumen ni documento).`
    )
  }

  const { embedding, model } = await generateEmbedding(text)

  if (embedding.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Dimensión de embedding inesperada para el artículo ${articleId}: se recibieron ${embedding.length}, se esperaban ${EMBEDDING_DIMENSIONS}.`
    )
  }

  const chunkIndex = 0

  const { error: upsertError } = await supabase.from("article_embeddings").upsert(
    {
      article_id: articleId,
      chunk_index: chunkIndex,
      content: text,
      // pgvector acepta como entrada de texto exactamente la sintaxis de un
      // array JSON ("[0.1,0.2,...]"), así que serializar el arreglo numérico
      // con JSON.stringify produce el literal que espera la columna vector.
      embedding: JSON.stringify(embedding),
      metadata: { model, truncated },
    },
    { onConflict: "article_id,chunk_index" }
  )

  if (upsertError) throw upsertError

  return { articleId, chunkIndex, dimensions: embedding.length }
}

export const embeddingService = {
  generateArticleEmbedding,
}

export type { ArticleEmbeddingResult }
