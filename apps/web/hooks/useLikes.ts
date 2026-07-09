"use client"

import * as React from "react"

import { articleService } from "@readhub/services/article.service"
import { getErrorMessage } from "@/lib/utils"

function useLikes(articleId: string | null) {
  const [liked, setLiked] = React.useState(false)
  const [count, setCount] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [toggling, setToggling] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!articleId) {
      setLiked(false)
      setCount(0)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setError(null)

    Promise.all([
      articleService.hasUserLikedArticle(articleId),
      articleService.getLikesCount(articleId),
    ])
      .then(([hasLiked, likesCount]) => {
        if (!active) return
        setLiked(hasLiked)
        setCount(likesCount)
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
  }, [articleId])

  const toggle = React.useCallback(async () => {
    if (!articleId || toggling) return
    setToggling(true)
    setError(null)

    // Actualización optimista: el contador y el estado "liked" no pueden
    // releerse con una consulta barata tras el toggle (ver getLikesCount),
    // así que se refleja el cambio de inmediato y se revierte si falla.
    const previousLiked = liked
    const previousCount = count
    const nextLiked = !liked
    setLiked(nextLiked)
    setCount((current) => current + (nextLiked ? 1 : -1))

    try {
      const result = await articleService.toggleLike(articleId)
      setLiked(result)
    } catch (err) {
      setLiked(previousLiked)
      setCount(previousCount)
      setError(getErrorMessage(err))
      throw err
    } finally {
      setToggling(false)
    }
  }, [articleId, liked, count, toggling])

  return { liked, count, loading, toggling, error, toggle }
}

export { useLikes }
