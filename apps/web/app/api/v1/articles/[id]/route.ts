import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { articleService } from "@readhub/services/article.service"
import { commentService } from "@readhub/services/comment.service"
import { storageService } from "@readhub/services/storage.service"
import { authService } from "@readhub/services/auth.service"
import { embeddingService } from "@readhub/services/embedding.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()

  // Ninguna pantalla es accesible sin sesión (Flujo 1); además las funciones
  // RPC usadas abajo solo conceden EXECUTE a `authenticated`.
  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Debes iniciar sesión.")
  }

  try {
    const article = await articleService.getArticleById(id, supabase)
    if (!article) {
      return apiError(404, "NOT_FOUND", "El artículo no existe.")
    }

    // Registrar visualización (Flujo 5); no debe bloquear la respuesta si falla.
    articleService.registerView(id, supabase).catch(() => {})

    const [author, views, likes, commentRows] = await Promise.all([
      articleService.getAuthorDisplayName(article.author_id, supabase),
      articleService.getViewsCount(id, supabase),
      articleService.getLikesCount(id, supabase),
      commentService.listComments(id, supabase),
    ])

    const comments = await Promise.all(
      commentRows.map(async (comment) => ({
        id: comment.id,
        author: await articleService.getAuthorDisplayName(
          comment.user_id,
          supabase
        ),
        comment: comment.comment,
        created_at: comment.created_at,
      }))
    )

    return NextResponse.json({
      id: article.id,
      title: article.title,
      summary: article.summary,
      // El documento se sirve como archivo (TXT/PDF/DOCX) en Storage, no como
      // texto en la base de datos; se expone la URL pública para descargarlo
      // o previsualizarlo según su formato.
      content: article.document_path
        ? storageService.getArticleDocumentUrl(article.document_path, supabase)
        : null,
      image: article.image_path
        ? storageService.getArticleCoverUrl(article.image_path, supabase)
        : null,
      author,
      comments,
      likes,
      views,
    })
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params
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

  const { title } = (body ?? {}) as Record<string, unknown>
  if (typeof title !== "string" || !title.trim()) {
    return apiError(422, "VALIDATION_ERROR", "El título no puede estar vacío.")
  }

  const existing = await articleService.getArticleById(id, supabase)
  if (!existing) {
    return apiError(404, "NOT_FOUND", "El artículo no existe.")
  }
  if (existing.author_id !== user.id) {
    return apiError(
      403,
      "FORBIDDEN",
      "No puedes editar un artículo que no te pertenece."
    )
  }

  try {
    const updated = await articleService.updateArticleTitle(
      id,
      title.trim(),
      supabase
    )

    // El título forma parte del texto vectorizado (ver
    // lib/ai/embeddings.ts::buildEmbeddingText), así que cambiarlo vuelve
    // obsoleto el embedding existente. Ya se ejecuta en servidor: se llama
    // a embedding.service.ts directamente (sin el salto HTTP que sí
    // necesita hooks/useUpload.ts desde el navegador). Best-effort: un
    // fallo de indexación no debe deshacer una edición que ya se guardó
    // correctamente.
    embeddingService.generateArticleEmbedding(id).catch((err) => {
      console.error(
        `[PUT /api/v1/articles/${id}] Falló la reindexación:`,
        getErrorMessage(err)
      )
    })

    return NextResponse.json({ success: true, data: updated })
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()

  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Debes iniciar sesión.")
  }

  const existing = await articleService.getArticleById(id, supabase)
  if (!existing) {
    return apiError(404, "NOT_FOUND", "El artículo no existe.")
  }
  if (existing.author_id !== user.id) {
    return apiError(
      403,
      "FORBIDDEN",
      "No puedes eliminar un artículo que no te pertenece."
    )
  }

  try {
    // No se dispara ninguna limpieza de embeddings aquí a propósito:
    // article_embeddings.article_id tiene "on delete cascade" (ver
    // supabase/migrations/20260708120010_create_article_embeddings.sql),
    // así que Postgres borra sus filas de embeddings dentro de la misma
    // transacción del DELETE. Es una garantía más fuerte que cualquier
    // llamada desde application code: no puede quedar un registro
    // huérfano por un fallo de red o un error no manejado a mitad de
    // camino.
    await articleService.deleteArticle(id, supabase)
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}
