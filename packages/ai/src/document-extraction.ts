import mammoth from "mammoth"
import { extractText, getDocumentProxy } from "unpdf"

// Extensiones soportadas por el formulario de publicación (ver
// lib/validators/article.ts -> ALLOWED_DOCUMENT_EXTENSIONS). Este módulo es
// el único lugar del proyecto que convierte esos formatos binarios en texto
// plano, para que embedding.service.ts (y cualquier proceso futuro que
// necesite leer el contenido de un artículo) no dependa de cómo se parsea
// cada formato.
async function extractPlainText(bytes: ArrayBuffer, extension: string): Promise<string> {
  const normalizedExtension = extension.toLowerCase()

  if (normalizedExtension === "txt") {
    return new TextDecoder("utf-8").decode(bytes)
  }

  if (normalizedExtension === "docx") {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) })
    return value
  }

  if (normalizedExtension === "pdf") {
    const pdf = await getDocumentProxy(new Uint8Array(bytes))
    const { text } = await extractText(pdf, { mergePages: true })
    return text
  }

  throw new Error(
    `Formato de documento no soportado para extracción de texto: ".${normalizedExtension}".`
  )
}

export { extractPlainText }
