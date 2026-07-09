"use client"

import * as React from "react"

import { commentService } from "@readhub/services/comment.service"
import { articleService } from "@readhub/services/article.service"
import { getErrorMessage } from "@/lib/utils"
import type { Comment } from "@readhub/types/comment"

interface CommentItem {
  id: string
  authorName: string
  createdAt: string
  content: string
}

async function enrichComment(comment: Comment): Promise<CommentItem> {
  const authorName = await articleService.getAuthorDisplayName(comment.user_id)

  return {
    id: comment.id,
    authorName,
    createdAt: comment.created_at,
    content: comment.comment,
  }
}

function useComments(articleId: string | null) {
  const [comments, setComments] = React.useState<CommentItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const fetchComments = React.useCallback(async () => {
    if (!articleId) {
      setComments([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const rows = await commentService.listComments(articleId)
      const enriched = await Promise.all(rows.map(enrichComment))
      setComments(enriched)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [articleId])

  React.useEffect(() => {
    fetchComments()
  }, [fetchComments])

  const addComment = React.useCallback(
    async (content: string) => {
      if (!articleId) return
      setSubmitting(true)
      setError(null)
      try {
        const created = await commentService.createComment(articleId, content)
        const enriched = await enrichComment(created)
        setComments((previous) => [...previous, enriched])
      } catch (err) {
        setError(getErrorMessage(err))
        throw err
      } finally {
        setSubmitting(false)
      }
    },
    [articleId]
  )

  return {
    comments,
    loading,
    submitting,
    error,
    addComment,
    refetch: fetchComments,
  }
}

export { useComments }
export type { CommentItem }
