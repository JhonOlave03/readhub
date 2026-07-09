import { Calendar, Eye, Heart } from "lucide-react"

import { cn, formatDate } from "@/lib/utils"

interface ArticleMetaProps {
  author: string
  publishedAt: string
  views: number
  likes: number
  className?: string
}

function ArticleMeta({
  author,
  publishedAt,
  views,
  likes,
  className,
}: ArticleMetaProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground",
        className
      )}
    >
      <span className="font-medium text-foreground">{author}</span>
      <span className="flex items-center gap-1">
        <Calendar className="size-3.5" />
        {formatDate(publishedAt)}
      </span>
      <span className="flex items-center gap-1">
        <Eye className="size-3.5" />
        {views}
      </span>
      <span className="flex items-center gap-1">
        <Heart className="size-3.5" />
        {likes}
      </span>
    </div>
  )
}

export { ArticleMeta }
