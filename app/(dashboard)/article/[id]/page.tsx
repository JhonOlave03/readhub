"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { useArticle, useDocumentText } from "@/hooks/useArticles"
import { useComments } from "@/hooks/useComments"
import { useLikes } from "@/hooks/useLikes"
import { ArticleContent } from "@/components/articles/ArticleContent"
import { ArticleMeta } from "@/components/articles/ArticleMeta"
import { LikeButton } from "@/components/articles/LikeButton"
import { CommentForm } from "@/components/comments/CommentForm"
import { CommentList } from "@/components/comments/CommentList"
import { Container } from "@/components/layout/Container"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingState } from "@/components/layout/LoadingState"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"

// Los artículos solo soportan texto plano (TXT), PDF o DOCX (ver Flujo 6).
// El navegador puede mostrar TXT como texto y PDF con su visor nativo; DOCX
// no tiene previsualización nativa, así que se ofrece como descarga.
function DocumentBody({ documentUrl }: { documentUrl: string | null }) {
  const extension = documentUrl?.split(".").pop()?.toLowerCase() ?? null
  const { text, loading, error } = useDocumentText(
    documentUrl,
    extension === "txt"
  )

  if (!documentUrl) {
    return (
      <EmptyState
        title="Documento no disponible"
        description="Este artículo todavía no tiene un documento asociado."
      />
    )
  }

  if (extension === "txt") {
    if (loading) return <LoadingState message="Cargando documento..." />
    if (error) return <ErrorState message={error} />
    return (
      <div className="whitespace-pre-wrap text-base leading-relaxed text-foreground">
        {text}
      </div>
    )
  }

  if (extension === "pdf") {
    return (
      <iframe
        src={documentUrl}
        title="Documento del artículo"
        className="h-[60vh] w-full rounded-xl border border-border sm:h-[70vh] lg:h-[75vh]"
      />
    )
  }

  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-6">
      <p className="text-sm text-muted-foreground">
        Este documento no se puede previsualizar directamente en el navegador.
      </p>
      <Button asChild variant="outline">
        <a href={documentUrl} download>
          Descargar documento
        </a>
      </Button>
    </div>
  )
}

export default function ArticlePage() {
  const params = useParams<{ id: string }>()
  const articleId = typeof params.id === "string" ? params.id : null
  const router = useRouter()

  const { article, loading, error } = useArticle(articleId)
  const {
    comments,
    loading: commentsLoading,
    submitting,
    error: commentsError,
    addComment,
  } = useComments(articleId)
  const { liked, count: likesCount, toggling, toggle } = useLikes(articleId)

  if (loading) {
    return (
      <Container variant="content" className="py-6 sm:py-8 lg:py-10">
        <LoadingState message="Cargando artículo..." />
      </Container>
    )
  }

  if (error || !article) {
    return (
      <Container variant="content" className="py-6 sm:py-8 lg:py-10">
        <ErrorState
          message={error ?? "No se encontró el artículo."}
          action={
            <Button variant="outline" onClick={() => router.push("/")}>
              Volver al inicio
            </Button>
          }
        />
      </Container>
    )
  }

  return (
    <Container
      variant="content"
      className="flex flex-col gap-6 py-6 sm:gap-8 sm:py-8 lg:py-10"
    >
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Volver al inicio
      </Link>

      <ArticleContent title={article.title} coverUrl={article.coverUrl}>
        <ArticleMeta
          author={article.author}
          publishedAt={article.publishedAt}
          views={article.views}
          likes={likesCount}
        />
        <DocumentBody documentUrl={article.documentUrl} />
      </ArticleContent>

      <LikeButton
        liked={liked}
        count={likesCount}
        onToggle={() => {
          toggle().catch(() => {})
        }}
        disabled={toggling}
        className="w-fit"
      />

      <Separator />

      <section className="flex flex-col gap-5">
        <h2 className="text-lg font-semibold text-foreground">Comentarios</h2>
        <CommentForm
          onSubmit={(content) => {
            addComment(content).catch(() => {})
          }}
          loading={submitting}
        />
        {commentsError && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {commentsError}
          </p>
        )}
        <CommentList comments={comments} loading={commentsLoading} />
      </section>
    </Container>
  )
}
