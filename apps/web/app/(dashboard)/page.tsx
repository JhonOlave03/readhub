"use client"

import { useArticles } from "@/hooks/useArticles"
import { ArticleGrid } from "@/components/articles/ArticleGrid"
import { ArticleCard } from "@/components/cards/ArticleCard"
import { ArticleCardSkeleton } from "@/components/cards/ArticleCardSkeleton"
import { Container } from "@/components/layout/Container"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { Button } from "@/components/ui/button"

const SKELETON_COUNT = 6

export default function DashboardPage() {
  const { articles, loading, error, refetch } = useArticles()

  return (
    <Container variant="shell" className="py-6 sm:py-8 lg:py-10">
      <div className="mb-6 flex flex-col gap-1 sm:mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Artículos
        </h1>
        <p className="text-sm text-muted-foreground">
          Descubre lo último publicado por la comunidad de ReadHub.
        </p>
      </div>

      {error && (
        <ErrorState
          message={error}
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      )}

      {!error && loading && (
        <ArticleGrid>
          {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
            <ArticleCardSkeleton key={index} />
          ))}
        </ArticleGrid>
      )}

      {!error && !loading && articles.length === 0 && (
        <EmptyState
          title="Todavía no hay artículos"
          description="Cuando se publique un artículo aparecerá aquí."
        />
      )}

      {!error && !loading && articles.length > 0 && (
        <ArticleGrid>
          {articles.map((article) => (
            <ArticleCard
              key={article.id}
              href={`/article/${article.id}`}
              title={article.title}
              summary={article.summary}
              coverUrl={article.coverUrl}
              author={article.author}
              publishedAt={article.publishedAt}
              views={article.views}
              likes={article.likes}
            />
          ))}
        </ArticleGrid>
      )}
    </Container>
  )
}
