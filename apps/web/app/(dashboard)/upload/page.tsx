"use client"

import { useRouter } from "next/navigation"

import { useUpload } from "@/hooks/useUpload"
import {
  ArticleUploadForm,
  type ArticleUploadFormValues,
} from "@/components/forms/ArticleUploadForm"
import { Container } from "@/components/layout/Container"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function UploadPage() {
  const router = useRouter()
  const { publish, loading, error, fieldErrors } = useUpload()

  async function handleSubmit(values: ArticleUploadFormValues) {
    const article = await publish(values).catch(() => null)
    if (!article) return

    // El listado del Home vuelve a consultar Supabase al montarse, así que
    // no hace falta invalidar ningún caché: basta con navegar hacia allí.
    router.push("/")
  }

  return (
    <Container variant="content" className="py-6 sm:py-8 lg:py-10">
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl sm:text-2xl">
            Publicar artículo
          </CardTitle>
          <CardDescription>
            Comparte un nuevo artículo con la comunidad de ReadHub.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ArticleUploadForm
            onSubmit={handleSubmit}
            onCancel={() => router.push("/")}
            loading={loading}
            error={error}
            fieldErrors={fieldErrors}
          />
        </CardContent>
      </Card>
    </Container>
  )
}
