import Link from "next/link"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArticleMeta } from "@/components/articles/ArticleMeta"
import { cn } from "@/lib/utils"

interface ArticleCardProps {
  href: string
  title: string
  summary?: string | null
  coverUrl?: string | null
  author: string
  publishedAt: string
  views: number
  likes: number
  className?: string
}

function ArticleCard({
  href,
  title,
  summary,
  coverUrl,
  author,
  publishedAt,
  views,
  likes,
  className,
}: ArticleCardProps) {
  return (
    <Link href={href} className="group block">
      <Card
        className={cn(
          "h-full overflow-hidden transition-shadow group-hover:shadow-elevated",
          className
        )}
      >
        <div className="aspect-video w-full overflow-hidden bg-muted">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt={title}
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
              ReadHub
            </div>
          )}
        </div>
        <CardHeader className="pt-5">
          <CardTitle className="line-clamp-2 text-base">{title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pb-5">
          {summary && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{summary}</p>
          )}
          <ArticleMeta
            author={author}
            publishedAt={publishedAt}
            views={views}
            likes={likes}
          />
        </CardContent>
      </Card>
    </Link>
  )
}

export { ArticleCard }
