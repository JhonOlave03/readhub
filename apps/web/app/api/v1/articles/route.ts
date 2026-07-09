import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { articleService } from "@readhub/services/article.service"
import { storageService } from "@readhub/services/storage.service"
import { authService } from "@readhub/services/auth.service"
import { embeddingService } from "@readhub/services/embedding.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"
import { validateArticleUpload } from "@readhub/shared/validators/article"

export async function GET() {
  const supabase = await createClient()

  // Todas las rutas privadas requieren autenticación (Flujo 1 / Reglas
  // Generales de Navegación): ningún dato se muestra antes de iniciar sesión,
  // igual que en el resto de la app. Además, las funciones RPC usadas abajo
  // (get_article_views_count, get_article_likes_count,
  // get_author_display_name) solo tienen EXECUTE concedido al rol
  // `authenticated` (ver migración restrict_aggregate_functions_execute).
  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Debes iniciar sesión.")
  }

  try {
    const rows = await articleService.listPublicArticles(supabase)
    const articles = await Promise.all(
      rows.map(async (row) => {
        const [author, views, likes] = await Promise.all([
          articleService.getAuthorDisplayName(row.author_id, supabase),
          articleService.getViewsCount(row.id, supabase),
          articleService.getLikesCount(row.id, supabase),
        ])

        return {
          id: row.id,
          title: row.title,
          summary: row.summary,
          image: row.image_path
            ? storageService.getArticleCoverUrl(row.image_path, supabase)
            : null,
          author,
          views,
          likes,
        }
      })
    )

    return NextResponse.json(articles)
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()

  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(
      401,
      "UNAUTHORIZED",
      "Debes iniciar sesión para publicar un artículo."
    )
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "La solicitud debe ser multipart/form-data."
    )
  }

  const title = formData.get("title")
  const documentFile = formData.get("document")
  const coverImage = formData.get("image")

  const validationErrors = validateArticleUpload({
    title: typeof title === "string" ? title : "",
    documentFile: documentFile instanceof File ? documentFile : null,
    coverImage: coverImage instanceof File ? coverImage : null,
  })

  if (Object.keys(validationErrors).length > 0) {
    const message = Object.values(validationErrors)[0] ?? "Datos inválidos."
    return apiError(422, "VALIDATION_ERROR", message)
  }

  try {
    const articleId = crypto.randomUUID()

    const [documentPath, imagePath] = await Promise.all([
      storageService.uploadArticleDocument(
        documentFile as File,
        user.id,
        articleId,
        supabase
      ),
      storageService.uploadArticleCover(
        coverImage as File,
        user.id,
        articleId,
        supabase
      ),
    ])

    const article = await articleService.createArticle(
      {
        id: articleId,
        title: (title as string).trim(),
        documentPath,
        imagePath,
      },
      supabase
    )

    // Ya se ejecuta en servidor: se llama a embedding.service.ts
    // directamente (sin el salto HTTP que sí necesita hooks/useUpload.ts
    // desde el navegador — ver services/article-indexing.service.ts).
    // Best-effort: un fallo de indexación no debe deshacer una publicación
    // que ya se guardó correctamente.
    embeddingService.generateArticleEmbedding(article.id).catch((err) => {
      console.error(
        `[POST /api/v1/articles] Falló la indexación del artículo ${article.id}:`,
        getErrorMessage(err)
      )
    })
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }

  return NextResponse.json(
    { message: "Artículo publicado correctamente." },
    { status: 201 }
  )
}
