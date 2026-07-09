import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { articleService } from "@readhub/services/article.service"
import { authService } from "@readhub/services/auth.service"
import { embeddingService } from "@readhub/services/embedding.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"

interface RouteParams {
  params: Promise<{ id: string }>
}

// Único punto de entrada alcanzable desde el navegador que ejecuta
// embedding.service.ts. Ese servicio depende de paquetes exclusivos de
// Node (mammoth, unpdf) y de SUPABASE_SERVICE_ROLE_KEY: no puede
// importarse desde código que corra en el navegador (hooks/useUpload.ts),
// así que ese hook dispara la indexación llamando a este endpoint en vez
// de invocar el servicio directamente (ver services/article-indexing.service.ts
// y el informe técnico de la fase de indexación automática para el
// análisis completo de alternativas).
//
// La autorización reutiliza exactamente el mismo criterio que PUT/DELETE
// en app/api/v1/articles/[id]/route.ts (autor del artículo), sin duplicar
// lógica de permisos ni políticas RLS nuevas.
export async function POST(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()

  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Debes iniciar sesión.")
  }

  const article = await articleService.getArticleById(id, supabase)
  if (!article) {
    return apiError(404, "NOT_FOUND", "El artículo no existe.")
  }
  if (article.author_id !== user.id) {
    return apiError(
      403,
      "FORBIDDEN",
      "No puedes indexar un artículo que no te pertenece."
    )
  }

  try {
    const result = await embeddingService.generateArticleEmbedding(id)
    return NextResponse.json({ success: true, data: result })
  } catch (err) {
    // La indexación es un proceso derivado de la publicación, no la
    // operación principal: si falla, el artículo ya se guardó
    // correctamente antes de llamar a este endpoint. Se responde 500 para
    // que quede registrado, pero el llamador (triggerReindex) lo trata
    // como best-effort y no revierte ni bloquea la acción del usuario.
    console.error(`[POST /api/v1/articles/${id}/reindex]`, getErrorMessage(err))
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}
