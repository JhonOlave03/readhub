import {
  EMBEDDING_MODEL_DEFAULT,
  MAX_EMBEDDING_INPUT_CHARS,
} from "@readhub/config/ai"

// ============================================================================
// Composición del texto a vectorizar
// ============================================================================
// Estrategia (ver informe técnico para la justificación completa): se
// concatenan las secciones disponibles del artículo, cada una precedida por
// una etiqueta corta, en orden de mayor a menor densidad semántica y de
// menor a mayor longitud esperada — título primero, contenido completo al
// final. Así, si el texto excede MAX_EMBEDDING_INPUT_CHARS, el recorte
// (al final) nunca afecta título/resumen/categoría/etiquetas, que son las
// señales más compactas y de mayor valor para la búsqueda semántica.
//
// `category`/`tags` no existen todavía como columnas de `articles`; se
// aceptan como opcionales para que esta función no requiera cambios cuando
// se agreguen en una fase posterior (ver ReadHub_sesion4.md, "categoría y
// etiquetas, si existen").
interface ArticleEmbeddingSource {
  title: string
  summary?: string | null
  content?: string | null
  category?: string | null
  tags?: string[] | null
}

interface EmbeddingTextResult {
  text: string
  truncated: boolean
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function buildEmbeddingText(source: ArticleEmbeddingSource): EmbeddingTextResult {
  const sections: string[] = []

  const title = source.title?.trim()
  if (title) sections.push(`Título: ${title}`)

  const summary = source.summary?.trim()
  if (summary) sections.push(`Resumen: ${summary}`)

  const category = source.category?.trim()
  if (category) sections.push(`Categoría: ${category}`)

  if (source.tags && source.tags.length > 0) {
    sections.push(`Etiquetas: ${source.tags.join(", ")}`)
  }

  const content = source.content?.trim()
  if (content) sections.push(`Contenido:\n${normalizeWhitespace(content)}`)

  const fullText = sections.join("\n\n")

  if (fullText.length <= MAX_EMBEDDING_INPUT_CHARS) {
    return { text: fullText, truncated: false }
  }

  return { text: fullText.slice(0, MAX_EMBEDDING_INPUT_CHARS), truncated: true }
}

// ============================================================================
// Comunicación con el proveedor de embeddings
// ============================================================================
// Único punto del proyecto que conoce la API concreta del proveedor.
// Cualquier módulo que necesite un embedding llama a `generateEmbedding(text)`
// sin conocer el proveedor — ver embedding.service.ts / vector-search.service.ts,
// ninguno de los dos cambió al hacer este swap.

// INACTIVO — implementación original con OpenAI (text-embedding-3-small,
// 1536 dims). Conservada comentada para revertir sin reescribirla: para
// reactivarla, descomentar este bloque, volver a comentar el bloque de
// Hugging Face de abajo, y restaurar EMBEDDING_DIMENSIONS = 1536 /
// EMBEDDING_MODEL_DEFAULT = "text-embedding-3-small" /
// MAX_EMBEDDING_INPUT_CHARS = 20000 en lib/constants/ai.ts.
//
// const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings"
//
// async function generateEmbedding(text: string): Promise<GenerateEmbeddingResult> {
//   const apiKey = process.env.OPENAI_API_KEY
//   if (!apiKey) {
//     throw new Error(
//       "OPENAI_API_KEY no está configurada. Es requerida para generar embeddings."
//     )
//   }
//
//   const model = process.env.OPENAI_EMBEDDING_MODEL || EMBEDDING_MODEL_DEFAULT
//
//   const response = await fetch(OPENAI_EMBEDDINGS_URL, {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${apiKey}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({ model, input: text }),
//   })
//
//   if (!response.ok) {
//     const errorBody = await response.text()
//     throw new Error(
//       `Error del proveedor de embeddings (HTTP ${response.status}): ${errorBody}`
//     )
//   }
//
//   const payload = await response.json()
//   const embedding = payload?.data?.[0]?.embedding
//
//   if (!Array.isArray(embedding) || embedding.some((value) => typeof value !== "number")) {
//     throw new Error(
//       "Respuesta inválida del proveedor de embeddings: no se encontró un vector numérico."
//     )
//   }
//
//   return { embedding, model }
// }

// ACTIVO — Hugging Face Inference Providers, vía el paquete oficial
// @huggingface/inference. A diferencia de chat completions (ver
// lib/ai/completion.ts), Hugging Face documenta explícitamente que
// feature-extraction NO está disponible en su endpoint REST
// OpenAI-compatible — solo a través de sus clientes oficiales, que
// resuelven por debajo qué proveedor concreto sirve cada modelo (para
// all-MiniLM-L6-v2: "hf-inference"). Por eso este archivo, a diferencia de
// lib/ai/embeddings.ts hacia OpenAI (fetch directo) y de
// lib/ai/completion.ts hacia Hugging Face (también fetch directo, sí
// soportado ahí), es el único punto de todo el proyecto que usa un SDK en
// vez de fetch — justificado por la propia documentación del proveedor, no
// por preferencia.
import { InferenceClient } from "@huggingface/inference"

interface GenerateEmbeddingResult {
  embedding: number[]
  model: string
}

let client: InferenceClient | null = null

function getClient(apiKey: string): InferenceClient {
  if (client) return client
  client = new InferenceClient(apiKey)
  return client
}

async function generateEmbedding(text: string): Promise<GenerateEmbeddingResult> {
  const apiKey = process.env.HUGGINGFACEHUB_API_TOKEN
  if (!apiKey) {
    throw new Error(
      "HUGGINGFACEHUB_API_TOKEN no está configurada. Es requerida para generar embeddings."
    )
  }

  const model = process.env.HUGGINGFACE_EMBEDDING_MODEL || EMBEDDING_MODEL_DEFAULT

  const result = await getClient(apiKey).featureExtraction({ model, inputs: text })

  // all-MiniLM-L6-v2 devuelve el vector de oración ya agregado (number[],
  // confirmado empíricamente: longitud 384). Si algún modelo alternativo
  // configurado vía HUGGINGFACE_EMBEDDING_MODEL devolviera embeddings por
  // token (number[][]) en su lugar, se rechaza explícitamente en vez de
  // insertar una forma incorrecta en article_embeddings (columna
  // vector(384), un solo vector por fragmento).
  if (!Array.isArray(result) || result.some((value) => typeof value !== "number")) {
    throw new Error(
      "Respuesta inválida del proveedor de embeddings: se esperaba un vector numérico plano."
    )
  }

  return { embedding: result as number[], model }
}

export { buildEmbeddingText, generateEmbedding }
export type { ArticleEmbeddingSource, EmbeddingTextResult, GenerateEmbeddingResult }
