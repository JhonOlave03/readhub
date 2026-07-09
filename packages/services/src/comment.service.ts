import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import type { Database } from "@readhub/types/database"
import type { Comment } from "@readhub/types/comment"

// Cada función acepta un cliente de Supabase ya instanciado (por defecto el
// de navegador, usado por los Hooks) para poder reutilizarse también desde
// los route handlers de `app/api/v1` con el cliente de servidor
// (`@/lib/supabase/server`), sin duplicar las consultas.
async function listComments(
  articleId: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Comment[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("*")
    .eq("article_id", articleId)
    .order("created_at", { ascending: true })

  if (error) throw error
  return data
}

async function createComment(
  articleId: string,
  content: string,
  supabase: SupabaseClient<Database> = createClient()
): Promise<Comment> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Debes iniciar sesión para comentar.")

  const { data, error } = await supabase
    .from("comments")
    .insert({ article_id: articleId, user_id: user.id, comment: content })
    .select()
    .single()

  if (error) throw error
  return data
}

export const commentService = {
  listComments,
  createComment,
}
