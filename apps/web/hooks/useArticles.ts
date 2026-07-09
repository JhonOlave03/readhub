"use client"

import * as React from "react"

import { articleService } from "@readhub/services/article.service"
import { storageService } from "@readhub/services/storage.service"
import { getErrorMessage } from "@/lib/utils"
import type { Article } from "@readhub/types/article"

interface ArticleListItem {
  id: string
  title: string
  summary: string | null
  coverUrl: string | null
  author: string
  publishedAt: string
  views: number
  likes: number
}

interface ArticleDetail extends ArticleListItem {
  authorId: string
  documentUrl: string | null
}

async function enrichArticle(article: Article): Promise<ArticleListItem> {
  const [author, views, likes] = await Promise.all([
    articleService.getAuthorDisplayName(article.author_id),
    articleService.getViewsCount(article.id),
    articleService.getLikesCount(article.id),
  ])

  return {
    id: article.id,
    title: article.title,
    summary: article.summary,
    coverUrl: article.image_path
      ? storageService.getArticleCoverUrl(article.image_path)
      : null,
    author,
    publishedAt: article.created_at,
    views,
    likes,
  }
}

function useArticles() {
  const [articles, setArticles] = React.useState<ArticleListItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const fetchArticles = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const rows = await articleService.listPublicArticles()
      const enriched = await Promise.all(rows.map(enrichArticle))
      setArticles(enriched)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    fetchArticles()
  }, [fetchArticles])

  return { articles, loading, error, refetch: fetchArticles }
}

function useArticle(articleId: string | null) {
  const [article, setArticle] = React.useState<ArticleDetail | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!articleId) {
      setArticle(null)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setError(null)

    async function load(id: string) {
      try {
        const row = await articleService.getArticleById(id)
        if (!row) {
          if (active) setArticle(null)
          return
        }

        const enriched = await enrichArticle(row)
        if (!active) return

        setArticle({
          ...enriched,
          authorId: row.author_id,
          documentUrl: row.document_path
            ? storageService.getArticleDocumentUrl(row.document_path)
            : null,
        })

        // El registro de la visualización (Flujo 5) no debe bloquear ni
        // condicionar la lectura del artículo si falla.
        articleService.registerView(id).catch(() => {})
      } catch (err) {
        if (active) setError(getErrorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    }

    load(articleId)

    return () => {
      active = false
    }
  }, [articleId])

  return { article, loading, error }
}

function useDocumentText(documentUrl: string | null, enabled: boolean) {
  const [text, setText] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!documentUrl || !enabled) {
      setText(null)
      return
    }

    let active = true
    setLoading(true)
    setError(null)

    storageService
      .fetchDocumentText(documentUrl)
      .then((value) => {
        if (active) setText(value)
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [documentUrl, enabled])

  return { text, loading, error }
}

export { useArticles, useArticle, useDocumentText }
export type { ArticleListItem, ArticleDetail }
