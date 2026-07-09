"use client"

import * as React from "react"

import { articleService } from "@readhub/services/article.service"
import { storageService } from "@readhub/services/storage.service"
import { authService } from "@readhub/services/auth.service"
import { articleIndexingService } from "@/services/article-indexing.service"
import { getErrorMessage } from "@/lib/utils"
import {
  validateArticleUpload,
  type ArticleUploadFieldErrors,
} from "@readhub/shared/validators/article"
import type { Article } from "@readhub/types/article"

interface ArticleUploadValues {
  title: string
  documentFile: File | null
  coverImage: File | null
}

function useUpload() {
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = React.useState<ArticleUploadFieldErrors>(
    {}
  )

  const publish = React.useCallback(
    async (values: ArticleUploadValues): Promise<Article | null> => {
      const validationErrors = validateArticleUpload(values)
      setFieldErrors(validationErrors)

      if (Object.keys(validationErrors).length > 0) {
        return null
      }

      setLoading(true)
      setError(null)

      try {
        const user = await authService.getCurrentUser()
        if (!user) {
          throw new Error("Debes iniciar sesión para publicar un artículo.")
        }

        // Se genera antes de subir los archivos porque las rutas de Storage
        // incluyen el article_id (ver storage.service.ts / article.service.ts).
        const articleId = crypto.randomUUID()

        const [documentPath, imagePath] = await Promise.all([
          storageService.uploadArticleDocument(
            values.documentFile as File,
            user.id,
            articleId
          ),
          storageService.uploadArticleCover(
            values.coverImage as File,
            user.id,
            articleId
          ),
        ])

        const article = await articleService.createArticle({
          id: articleId,
          title: values.title.trim(),
          documentPath,
          imagePath,
        })

        // Best-effort: no se awaitea ni bloquea la redirección del usuario
        // por la generación del embedding (ver article-indexing.service.ts).
        articleIndexingService.triggerReindex(article.id)

        return article
      } catch (err) {
        setError(getErrorMessage(err))
        throw err
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const reset = React.useCallback(() => {
    setError(null)
    setFieldErrors({})
  }, [])

  return { publish, loading, error, fieldErrors, reset }
}

export { useUpload }
export type { ArticleUploadValues }
