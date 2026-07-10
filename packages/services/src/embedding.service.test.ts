import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

// Las tres dependencias de I/O (descarga de Storage, extracción del
// documento y el proveedor de embeddings) se mockean a nivel de módulo:
// este test nunca debe pegarle a Supabase Storage ni a Hugging Face.
const {
  downloadArticleDocumentMock,
  extractPlainTextMock,
  buildEmbeddingTextMock,
  generateEmbeddingMock,
} = vi.hoisted(() => ({
  downloadArticleDocumentMock: vi.fn(),
  extractPlainTextMock: vi.fn(),
  buildEmbeddingTextMock: vi.fn(),
  generateEmbeddingMock: vi.fn(),
}))

vi.mock("./storage.service", () => ({
  storageService: { downloadArticleDocument: downloadArticleDocumentMock },
}))

vi.mock("@readhub/ai/document-extraction", () => ({
  extractPlainText: extractPlainTextMock,
}))

vi.mock("@readhub/ai/embeddings", () => ({
  buildEmbeddingText: buildEmbeddingTextMock,
  generateEmbedding: generateEmbeddingMock,
}))

import { embeddingService } from "./embedding.service"
import { EMBEDDING_DIMENSIONS } from "@readhub/config/ai"
import type { Database } from "@readhub/types/database"

function makeEmbedding(length = EMBEDDING_DIMENSIONS): number[] {
  return Array.from({ length }, () => 0.1)
}

function makeArticlesBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {}
  builder.select = vi.fn(() => builder)
  builder.eq = vi.fn(() => builder)
  builder.single = vi.fn(() => Promise.resolve(result))
  return builder
}

function makeEmbeddingsBuilder(result: { error: unknown }) {
  return { upsert: vi.fn().mockResolvedValue(result) }
}

function makeSupabase(options: {
  articleResult: { data: unknown; error: unknown }
  upsertResult?: { error: unknown }
}) {
  const articlesBuilder = makeArticlesBuilder(options.articleResult)
  const embeddingsBuilder = makeEmbeddingsBuilder(options.upsertResult ?? { error: null })
  const from = vi.fn((table: string) =>
    table === "articles" ? articlesBuilder : embeddingsBuilder
  )
  return {
    supabase: { from } as unknown as SupabaseClient<Database>,
    articlesBuilder,
    embeddingsBuilder,
  }
}

function makeBlob() {
  return { arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)) }
}

describe("embeddingService.generateArticleEmbedding", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("propaga el error al consultar el artículo", async () => {
    const error = new Error("fallo de consulta")
    const { supabase } = makeSupabase({ articleResult: { data: null, error } })

    await expect(embeddingService.generateArticleEmbedding("article-1", supabase)).rejects.toBe(
      error
    )
  })

  it("lanza un error si el artículo no existe", async () => {
    const { supabase } = makeSupabase({ articleResult: { data: null, error: null } })

    await expect(
      embeddingService.generateArticleEmbedding("article-1", supabase)
    ).rejects.toThrow("Artículo article-1 no encontrado.")
  })

  it("no descarga ningún documento cuando el artículo no tiene document_path", async () => {
    const { supabase } = makeSupabase({
      articleResult: {
        data: { id: "article-1", title: "T", summary: null, document_path: null },
        error: null,
      },
    })
    buildEmbeddingTextMock.mockReturnValue({ text: "Título: T", truncated: false })
    generateEmbeddingMock.mockResolvedValue({ embedding: makeEmbedding(), model: "modelo-test" })

    await embeddingService.generateArticleEmbedding("article-1", supabase)

    expect(downloadArticleDocumentMock).not.toHaveBeenCalled()
    expect(buildEmbeddingTextMock).toHaveBeenCalledWith({
      title: "T",
      summary: null,
      content: "",
    })
  })

  it("descarga y extrae el texto del documento usando la extensión de document_path", async () => {
    const { supabase } = makeSupabase({
      articleResult: {
        data: {
          id: "article-1",
          title: "T",
          summary: "S",
          document_path: "author-1/article-1.pdf",
        },
        error: null,
      },
    })
    downloadArticleDocumentMock.mockResolvedValue(makeBlob())
    extractPlainTextMock.mockResolvedValue("texto extraído del pdf")
    buildEmbeddingTextMock.mockReturnValue({ text: "Título: T", truncated: false })
    generateEmbeddingMock.mockResolvedValue({ embedding: makeEmbedding(), model: "modelo-test" })

    await embeddingService.generateArticleEmbedding("article-1", supabase)

    expect(downloadArticleDocumentMock).toHaveBeenCalledWith("author-1/article-1.pdf", supabase)
    expect(extractPlainTextMock).toHaveBeenCalledWith(expect.any(ArrayBuffer), "pdf")
    expect(buildEmbeddingTextMock).toHaveBeenCalledWith({
      title: "T",
      summary: "S",
      content: "texto extraído del pdf",
    })
  })

  it("lanza un error si el texto compuesto queda vacío, sin llamar al proveedor de embeddings", async () => {
    const { supabase } = makeSupabase({
      articleResult: {
        data: { id: "article-1", title: "   ", summary: null, document_path: null },
        error: null,
      },
    })
    buildEmbeddingTextMock.mockReturnValue({ text: "", truncated: false })

    await expect(
      embeddingService.generateArticleEmbedding("article-1", supabase)
    ).rejects.toThrow("no tiene contenido indexable")
    expect(generateEmbeddingMock).not.toHaveBeenCalled()
  })

  it("lanza un error si la dimensión del embedding generado no coincide con la esperada", async () => {
    const { supabase, embeddingsBuilder } = makeSupabase({
      articleResult: {
        data: { id: "article-1", title: "T", summary: null, document_path: null },
        error: null,
      },
    })
    buildEmbeddingTextMock.mockReturnValue({ text: "Título: T", truncated: false })
    generateEmbeddingMock.mockResolvedValue({ embedding: makeEmbedding(10), model: "modelo-test" })

    await expect(
      embeddingService.generateArticleEmbedding("article-1", supabase)
    ).rejects.toThrow(/Dimensión de embedding inesperada/)
    expect(embeddingsBuilder.upsert).not.toHaveBeenCalled()
  })

  it("guarda el embedding con chunk_index 0 y la metadata del proveedor", async () => {
    const embedding = makeEmbedding()
    const { supabase, embeddingsBuilder } = makeSupabase({
      articleResult: {
        data: { id: "article-1", title: "T", summary: null, document_path: null },
        error: null,
      },
    })
    buildEmbeddingTextMock.mockReturnValue({ text: "Título: T", truncated: false })
    generateEmbeddingMock.mockResolvedValue({ embedding, model: "modelo-test" })

    const result = await embeddingService.generateArticleEmbedding("article-1", supabase)

    expect(embeddingsBuilder.upsert).toHaveBeenCalledWith(
      {
        article_id: "article-1",
        chunk_index: 0,
        content: "Título: T",
        embedding: JSON.stringify(embedding),
        metadata: { model: "modelo-test", truncated: false },
      },
      { onConflict: "article_id,chunk_index" }
    )
    expect(result).toEqual({ articleId: "article-1", chunkIndex: 0, dimensions: embedding.length })
  })

  it("propaga el error del upsert", async () => {
    const upsertError = new Error("fallo al guardar el embedding")
    const { supabase } = makeSupabase({
      articleResult: {
        data: { id: "article-1", title: "T", summary: null, document_path: null },
        error: null,
      },
      upsertResult: { error: upsertError },
    })
    buildEmbeddingTextMock.mockReturnValue({ text: "Título: T", truncated: false })
    generateEmbeddingMock.mockResolvedValue({ embedding: makeEmbedding(), model: "modelo-test" })

    await expect(
      embeddingService.generateArticleEmbedding("article-1", supabase)
    ).rejects.toBe(upsertError)
  })
})
