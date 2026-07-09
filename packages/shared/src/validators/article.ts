// Reglas de validación de publicación de artículos (Flujo 6 / Sección
// Seguridad del laboratorio). Se comparte entre `hooks/useUpload.ts` (cliente)
// y el route handler `app/api/v1/articles/route.ts` (servidor) para no
// duplicar las reglas en dos lugares.
const ALLOWED_DOCUMENT_EXTENSIONS = ["txt", "docx", "pdf"]
// Deben coincidir con file_size_limit de los buckets `articles`/`covers`
// (ver supabase/migrations/20260704215056_create_storage_buckets.sql).
const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024

// Forma estructural compatible tanto con `File` del navegador como con el
// `File` de Node/Undici que entrega `request.formData()` en un route handler.
interface UploadedFileLike {
  name: string
  size: number
  type: string
}

interface ArticleUploadInput {
  title: string
  documentFile: UploadedFileLike | null
  coverImage: UploadedFileLike | null
}

type ArticleUploadFieldErrors = Partial<
  Record<"title" | "documentFile" | "coverImage", string>
>

function validateArticleUpload(
  values: ArticleUploadInput
): ArticleUploadFieldErrors {
  const errors: ArticleUploadFieldErrors = {}

  if (!values.title.trim()) {
    errors.title = "El título no puede estar vacío."
  }

  if (!values.documentFile) {
    errors.documentFile = "Debe seleccionarse un documento válido."
  } else {
    const extension = values.documentFile.name.split(".").pop()?.toLowerCase()
    if (!extension || !ALLOWED_DOCUMENT_EXTENSIONS.includes(extension)) {
      errors.documentFile = "El documento debe tener formato TXT, DOCX o PDF."
    } else if (values.documentFile.size > MAX_DOCUMENT_SIZE_BYTES) {
      errors.documentFile = "El documento no puede superar los 10 MB."
    }
  }

  if (!values.coverImage) {
    errors.coverImage = "Debe seleccionarse una imagen válida."
  } else if (!values.coverImage.type.startsWith("image/")) {
    errors.coverImage = "Debe seleccionarse una imagen válida."
  } else if (values.coverImage.size > MAX_IMAGE_SIZE_BYTES) {
    errors.coverImage = "La imagen no puede superar los 5 MB."
  }

  return errors
}

export {
  validateArticleUpload,
  ALLOWED_DOCUMENT_EXTENSIONS,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
}
export type { ArticleUploadInput, ArticleUploadFieldErrors, UploadedFileLike }
