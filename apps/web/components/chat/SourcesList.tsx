import Link from "next/link"
import { ExternalLink } from "lucide-react"

import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { ContextSource } from "@readhub/types/context"

interface SourcesListProps {
  sources: ContextSource[]
  className?: string
}

// Cada fuente enlaza a /article/{articleId} en una pestaña nueva a
// propósito: el historial de la conversación vive únicamente en memoria
// (ver hooks/useChat.ts), así que navegar en la misma pestaña perdería la
// conversación completa al hacer clic en una fuente.
function SourcesList({ sources, className }: SourcesListProps) {
  if (sources.length === 0) return null

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="text-xs font-medium text-muted-foreground">
        Fuentes utilizadas
      </p>
      <ul className="flex flex-col gap-1.5">
        {sources.map((source) => (
          <li key={source.chunkId}>
            <Link
              href={`/article/${source.articleId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group block"
            >
              <Card className="gap-0 border-border/80 p-0 shadow-none transition-colors group-hover:border-foreground/20 group-hover:bg-muted/60">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[0.65rem] font-semibold text-muted-foreground">
                      {source.position}
                    </span>
                    <span className="truncate text-sm font-medium text-foreground">
                      {source.title}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge variant="secondary">
                      {Math.round(Math.max(0, source.similarity) * 100)}% relevante
                    </Badge>
                    <ExternalLink className="size-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </span>
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export { SourcesList }
