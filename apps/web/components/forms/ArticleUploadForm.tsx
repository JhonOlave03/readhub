"use client"

import * as React from "react"

import { FormField } from "@/components/forms/FormField"
import { Input } from "@/components/ui/input"
import { FileInput } from "@/components/ui/file-input"
import { Button } from "@/components/ui/button"

interface ArticleUploadFormValues {
  title: string
  documentFile: File | null
  coverImage: File | null
}

interface ArticleUploadFormProps {
  onSubmit: (values: ArticleUploadFormValues) => void
  onCancel?: () => void
  loading?: boolean
  error?: string | null
  fieldErrors?: Partial<Record<"title" | "documentFile" | "coverImage", string>>
}

function ArticleUploadForm({
  onSubmit,
  onCancel,
  loading = false,
  error,
  fieldErrors,
}: ArticleUploadFormProps) {
  const [title, setTitle] = React.useState("")
  const [documentFile, setDocumentFile] = React.useState<File | null>(null)
  const [coverImage, setCoverImage] = React.useState<File | null>(null)

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ title, documentFile, coverImage })
      }}
    >
      <FormField
        id="article-title"
        label="Título"
        required
        error={fieldErrors?.title}
      >
        <Input
          id="article-title"
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Título del artículo"
        />
      </FormField>

      <FormField
        id="article-document"
        label="Documento (TXT, DOCX o PDF)"
        required
        error={fieldErrors?.documentFile}
      >
        <FileInput
          id="article-document"
          accept=".txt,.docx,.pdf"
          fileName={documentFile?.name}
          onFileChange={setDocumentFile}
          placeholder="Seleccionar documento"
        />
      </FormField>

      <FormField
        id="article-cover"
        label="Imagen de portada"
        required
        error={fieldErrors?.coverImage}
      >
        <FileInput
          id="article-cover"
          accept="image/*"
          fileName={coverImage?.name}
          onFileChange={setCoverImage}
          placeholder="Seleccionar imagen"
        />
      </FormField>

      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={loading}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? "Publicando..." : "Publicar"}
        </Button>
      </div>
    </form>
  )
}

export { ArticleUploadForm }
export type { ArticleUploadFormValues }
