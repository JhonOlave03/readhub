import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { formatDate, getInitials } from "@/lib/utils"

interface CommentItemProps {
  authorName: string
  authorAvatarUrl?: string | null
  createdAt: string
  content: string
}

function CommentItem({
  authorName,
  authorAvatarUrl,
  createdAt,
  content,
}: CommentItemProps) {
  return (
    <div className="flex gap-3">
      <Avatar className="size-8 shrink-0">
        <AvatarImage src={authorAvatarUrl ?? undefined} alt={authorName} />
        <AvatarFallback>{getInitials(authorName)}</AvatarFallback>
      </Avatar>
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-foreground">
            {authorName}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDate(createdAt, {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-foreground">{content}</p>
      </div>
    </div>
  )
}

export { CommentItem }
