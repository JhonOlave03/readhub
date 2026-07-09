import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface ArticleContentProps {
  title: string
  coverUrl?: string | null
  children: ReactNode
  className?: string
}

function ArticleContent({
  title,
  coverUrl,
  children,
  className,
}: ArticleContentProps) {
  return (
    <article className={cn("flex flex-col gap-4 sm:gap-6", className)}>
      {coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverUrl}
          alt={title}
          className="aspect-video w-full rounded-xl border border-border bg-muted object-cover"
        />
      )}
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
        {title}
      </h1>
      {children}
    </article>
  )
}

export { ArticleContent }
