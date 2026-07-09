import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface ArticleGridProps {
  children: ReactNode
  className?: string
}

function ArticleGrid({ children, className }: ArticleGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-8",
        className
      )}
    >
      {children}
    </div>
  )
}

export { ArticleGrid }
