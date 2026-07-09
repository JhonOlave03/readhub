import { MessageCircle } from "lucide-react"

import { CommentItem } from "@/components/comments/CommentItem"
import { EmptyState } from "@/components/layout/EmptyState"
import { LoadingState } from "@/components/layout/LoadingState"

interface CommentListItem {
  id: string
  authorName: string
  authorAvatarUrl?: string | null
  createdAt: string
  content: string
}

interface CommentListProps {
  comments: CommentListItem[]
  loading?: boolean
}

function CommentList({ comments, loading = false }: CommentListProps) {
  if (loading) {
    return <LoadingState message="Cargando comentarios..." />
  }

  if (comments.length === 0) {
    return (
      <EmptyState
        icon={<MessageCircle className="size-5" />}
        title="Todavía no hay comentarios"
        description="Sé el primero en comentar este artículo."
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          authorName={comment.authorName}
          authorAvatarUrl={comment.authorAvatarUrl}
          createdAt={comment.createdAt}
          content={comment.content}
        />
      ))}
    </div>
  )
}

export { CommentList }
export type { CommentListItem }
