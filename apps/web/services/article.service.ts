import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import type { Database } from "@readhub/types/database"
import type { Article } from "@readhub/types/article"

interface CreateArticleInput {
  id?: string
  title: string
  summary?: string | null
  documentPath: string
  imagePath: string
}

// Cada función acepta un cliente de Supabase ya instanciado (por defecto el
// de navegador, usado por los Hooks) para poder reutilizarse también desde
// los route handlers de `app/api/v1` con el cliente de servidor
// (`@/lib/supabase/server`), sin duplicar las consultas.
async function listPublicArticles(
  supabase: SupabaseClient<Database> = createClient()
): Promise<Article[]> {
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false })

  if (error) throw error
  return data
}

// Usado por vector-search.service.ts para enriquecer los resultados de
// match_article_embeddings (que solo conoce article_id) con los datos del
// artículo necesarios para construir contexto/citas en una fase posterior.
async function getArticlesByIds(
  ids: string[],
  supabase: SupabaseClient<Database> = createClient()
): Promise<Article[]> {
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("is_public", true)
    .in("id", ids)

  if (error) throw error
  return data
}

async function getArticleById(
  id: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Article | null> {
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("id", id)
    .maybeSingle()

  if (error) throw error
  return data
}

async function createArticle(
  { id, title, summary, documentPath, imagePath }: CreateArticleInput,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Article> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Debes iniciar sesión para publicar un artículo.")

  const { data, error } = await supabase
    .from("articles")
    .insert({
      // El id se genera antes de subir los archivos a Storage, ya que las
      // rutas usadas por storage.service.ts incluyen el article_id
      // (`{author_id}/{article_id}.ext`). Si no se provee, usa el default
      // de la columna (gen_random_uuid()).
      ...(id ? { id } : {}),
      author_id: user.id,
      title,
      summary: summary ?? null,
      document_path: documentPath,
      image_path: imagePath,
    })
    .select()
    .single()

  if (error) throw error
  return data
}

async function updateArticleTitle(
  id: string,
  title: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Article> {
  const { data, error } = await supabase
    .from("articles")
    .update({ title })
    .eq("id", id)
    .select()
    .single()

  if (error) throw error
  return data
}

async function deleteArticle(
  id: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<void> {
  const { error } = await supabase.from("articles").delete().eq("id", id)
  if (error) throw error
}

async function registerView(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const { error } = await supabase
    .from("views")
    .insert({ article_id: articleId, user_id: user.id })

  if (error) throw error
}

async function getViewsCount(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<number> {
  // `views` solo permite SELECT directo al autor/admin (ver
  // supabase/policies.sql). Se usa la función get_article_views_count
  // (migración add_public_aggregate_functions) para exponer el conteo a
  // cualquier autenticado sin tocar esa política.
  const { data, error } = await supabase.rpc("get_article_views_count", {
    p_article_id: articleId,
  })

  if (error) throw error
  return data ?? 0
}

async function toggleLike(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Debes iniciar sesión para dar Me gusta.")

  const { error: insertError } = await supabase
    .from("likes")
    .insert({ article_id: articleId, user_id: user.id })

  if (!insertError) return true

  // 23505 = violación de la restricción unique(article_id, user_id): el
  // usuario ya había dado "Me gusta", así que este toggle lo retira.
  if (insertError.code !== "23505") throw insertError

  const { error: deleteError } = await supabase
    .from("likes")
    .delete()
    .eq("article_id", articleId)
    .eq("user_id", user.id)

  if (deleteError) throw deleteError
  return false
}

async function getLikesCount(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<number> {
  // `likes` no tiene ninguna política RLS de SELECT (decisión explícita
  // documentada en supabase/policies.sql). Se usa la función
  // get_article_likes_count (migración add_public_aggregate_functions) para
  // exponer solo el conteo, sin abrir lectura de las filas.
  const { data, error } = await supabase.rpc("get_article_likes_count", {
    p_article_id: articleId,
  })

  if (error) throw error
  return data ?? 0
}

async function hasUserLikedArticle(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_user_liked_article", {
    p_article_id: articleId,
  })

  if (error) throw error
  return data ?? false
}

async function getAuthorDisplayName(
  authorId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<string> {
  // `profiles` solo permite SELECT de la fila propia y no tiene columna de
  // nombre; el email vive en `auth.users`, fuera del schema expuesto por la
  // API. get_author_display_name deriva un nombre a mostrar a partir del
  // email sin exponer la tabla auth.users.
  const { data, error } = await supabase.rpc("get_author_display_name", {
    p_author_id: authorId,
  })

  if (error) throw error
  return data ?? "Autor desconocido"
}

export const articleService = {
  listPublicArticles,
  getArticleById,
  getArticlesByIds,
  createArticle,
  updateArticleTitle,
  deleteArticle,
  registerView,
  getViewsCount,
  toggleLike,
  getLikesCount,
  hasUserLikedArticle,
  getAuthorDisplayName,
}

export type { CreateArticleInput }
