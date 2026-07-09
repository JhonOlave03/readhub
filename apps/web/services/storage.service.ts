import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import type { Database } from "@readhub/types/database"

// Buckets creados en supabase/migrations/20260704215056_create_storage_buckets.sql
// (públicos, con políticas de insert/update/delete restringidas a la propia
// carpeta `{auth.uid()}/...` del autor).
const ARTICLE_DOCUMENTS_BUCKET = "articles"
const ARTICLE_COVERS_BUCKET = "covers"

function buildObjectPath(authorId: string, articleId: string, file: File) {
  const extension = file.name.split(".").pop()
  return extension ? `${authorId}/${articleId}.${extension}` : `${authorId}/${articleId}`
}

// Cada función acepta un cliente de Supabase ya instanciado (por defecto el
// de navegador, usado por los Hooks) para poder reutilizarse también desde
// los route handlers de `app/api/v1` con el cliente de servidor
// (`@/lib/supabase/server`), sin duplicar la lógica de subida.
async function uploadArticleDocument(
  file: File,
  authorId: string,
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<string> {
  const path = buildObjectPath(authorId, articleId, file)

  const { error } = await supabase.storage
    .from(ARTICLE_DOCUMENTS_BUCKET)
    .upload(path, file, { upsert: true })

  if (error) throw error
  return path
}

async function uploadArticleCover(
  file: File,
  authorId: string,
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<string> {
  const path = buildObjectPath(authorId, articleId, file)

  const { error } = await supabase.storage
    .from(ARTICLE_COVERS_BUCKET)
    .upload(path, file, { upsert: true })

  if (error) throw error
  return path
}

function getArticleDocumentUrl(
  path: string,
  supabase: SupabaseClient<Database> = createClient()
): string {
  const {
    data: { publicUrl },
  } = supabase.storage.from(ARTICLE_DOCUMENTS_BUCKET).getPublicUrl(path)
  return publicUrl
}

function getArticleCoverUrl(
  path: string,
  supabase: SupabaseClient<Database> = createClient()
): string {
  const {
    data: { publicUrl },
  } = supabase.storage.from(ARTICLE_COVERS_BUCKET).getPublicUrl(path)
  return publicUrl
}

async function fetchDocumentText(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("No se pudo obtener el documento.")
  return response.text()
}

// Contraparte de lectura de `uploadArticleDocument`, pensada para procesos
// de servidor (p. ej. embedding.service.ts) que necesitan los bytes crudos
// del documento en lugar de su URL pública: `supabase.storage.download`
// evita un round-trip HTTP adicional y funciona igual si el bucket dejara
// de ser público en el futuro.
async function downloadArticleDocument(
  path: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from(ARTICLE_DOCUMENTS_BUCKET)
    .download(path)

  if (error) throw error
  return data
}

export const storageService = {
  uploadArticleDocument,
  uploadArticleCover,
  getArticleDocumentUrl,
  getArticleCoverUrl,
  fetchDocumentText,
  downloadArticleDocument,
}
