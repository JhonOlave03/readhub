import { afterEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

// generateEmbedding (Hugging Face) nunca se llama de verdad: se mockea a
// nivel de módulo para que searchArticles sea determinista y no dependa de
// una API externa.
const { generateEmbeddingMock } = vi.hoisted(() => ({
  generateEmbeddingMock: vi.fn(),
}))

vi.mock("@readhub/ai/embeddings", () => ({
  generateEmbedding: generateEmbeddingMock,
}))

import { vectorSearchService } from "./vector-search.service"
import { articleService } from "./article.service"
import {
  EMBEDDING_DIMENSIONS,
  VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD,
  VECTOR_SEARCH_DEFAULT_TOP_K,
  VECTOR_SEARCH_MAX_TOP_K,
} from "@readhub/config/ai"
import type { Database } from "@readhub/types/database"
import type { Article } from "@readhub/types/article"

function makeEmbedding(value = 0.1): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value)
}

// Supabase tampoco se llama de verdad: solo se necesita `.rpc`, ya que
// articleService.getArticlesByIds (la otra dependencia de este servicio) se
// espía directamente más abajo.
function makeSupabase(rpcResult: { data: unknown; error: unknown }) {
  return { rpc: vi.fn().mockResolvedValue(rpcResult) } as unknown as SupabaseClient<Database>
}

function makeMatch(overrides: Record<string, unknown> = {}) {
  return {
    id: "chunk-1",
    article_id: "article-1",
    chunk_index: 0,
    content: "contenido",
    similarity: 0.5,
    ...overrides,
  }
}

function makeArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: "article-1",
    title: "Título",
    summary: "Resumen",
    author_id: "author-1",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  } as unknown as Article
}

describe("vectorSearchService.searchArticlesByEmbedding", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("rechaza un embedding con una dimensión distinta a la esperada", async () => {
    const supabase = makeSupabase({ data: null, error: null })

    await expect(
      vectorSearchService.searchArticlesByEmbedding([0.1, 0.2], {}, supabase)
    ).rejects.toThrow(/Dimensión de embedding de consulta inesperada/)
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it("propaga el error del RPC", async () => {
    const rpcError = new Error("fallo de base de datos")
    const supabase = makeSupabase({ data: null, error: rpcError })

    await expect(
      vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), {}, supabase)
    ).rejects.toBe(rpcError)
  })

  it("retorna un arreglo vacío sin consultar artículos cuando el RPC no encuentra coincidencias", async () => {
    const spy = vi.spyOn(articleService, "getArticlesByIds")
    const supabase = makeSupabase({ data: [], error: null })

    const results = await vectorSearchService.searchArticlesByEmbedding(
      makeEmbedding(),
      {},
      supabase
    )

    expect(results).toEqual([])
    expect(spy).not.toHaveBeenCalled()
  })

  it("deduplica los article_id antes de pedir los artículos", async () => {
    const matches = [
      makeMatch({ id: "c1", article_id: "art-1", similarity: 0.9 }),
      makeMatch({ id: "c2", article_id: "art-1", similarity: 0.8 }),
      makeMatch({ id: "c3", article_id: "art-2", similarity: 0.7 }),
    ]
    const supabase = makeSupabase({ data: matches, error: null })
    const spy = vi
      .spyOn(articleService, "getArticlesByIds")
      .mockResolvedValue([makeArticle({ id: "art-1" }), makeArticle({ id: "art-2" })])

    await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), {}, supabase)

    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(["art-1", "art-2"], supabase)
  })

  it("preserva el orden de relevancia devuelto por el RPC, no el de los artículos", async () => {
    const matches = [
      makeMatch({ id: "c1", article_id: "art-1", similarity: 0.9 }),
      makeMatch({ id: "c2", article_id: "art-2", similarity: 0.8 }),
    ]
    const supabase = makeSupabase({ data: matches, error: null })
    // Los artículos vienen en orden inverso al de los matches.
    vi.spyOn(articleService, "getArticlesByIds").mockResolvedValue([
      makeArticle({ id: "art-2", title: "Segundo" }),
      makeArticle({ id: "art-1", title: "Primero" }),
    ])

    const results = await vectorSearchService.searchArticlesByEmbedding(
      makeEmbedding(),
      {},
      supabase
    )

    expect(results.map((r) => r.articleId)).toEqual(["art-1", "art-2"])
  })

  it("descarta resultados cuyo artículo ya no está disponible (eliminado o vuelto privado)", async () => {
    const matches = [
      makeMatch({ id: "c1", article_id: "art-1" }),
      makeMatch({ id: "c2", article_id: "art-2" }),
    ]
    const supabase = makeSupabase({ data: matches, error: null })
    vi.spyOn(articleService, "getArticlesByIds").mockResolvedValue([makeArticle({ id: "art-1" })])

    const results = await vectorSearchService.searchArticlesByEmbedding(
      makeEmbedding(),
      {},
      supabase
    )

    expect(results).toHaveLength(1)
    expect(results[0].articleId).toBe("art-1")
  })

  it("mapea correctamente cada resultado, incluyendo los datos del artículo", async () => {
    const matches = [
      makeMatch({
        id: "chunk-9",
        article_id: "art-9",
        chunk_index: 2,
        content: "texto citado",
        similarity: 0.77,
      }),
    ]
    const supabase = makeSupabase({ data: matches, error: null })
    vi.spyOn(articleService, "getArticlesByIds").mockResolvedValue([
      makeArticle({
        id: "art-9",
        title: "Artículo 9",
        summary: "Resumen 9",
        author_id: "author-9",
        created_at: "2026-02-02T00:00:00Z",
      }),
    ])

    const [result] = await vectorSearchService.searchArticlesByEmbedding(
      makeEmbedding(),
      {},
      supabase
    )

    expect(result).toEqual({
      id: "chunk-9",
      articleId: "art-9",
      chunkIndex: 2,
      content: "texto citado",
      similarity: 0.77,
      article: {
        id: "art-9",
        title: "Artículo 9",
        summary: "Resumen 9",
        authorId: "author-9",
        createdAt: "2026-02-02T00:00:00Z",
      },
    })
  })

  describe("resolveTopK (a través de match_count enviado al RPC)", () => {
    it("usa VECTOR_SEARCH_DEFAULT_TOP_K cuando no se especifica topK", async () => {
      const supabase = makeSupabase({ data: [], error: null })
      await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), {}, supabase)
      expect(supabase.rpc).toHaveBeenCalledWith(
        "match_article_embeddings",
        expect.objectContaining({ match_count: VECTOR_SEARCH_DEFAULT_TOP_K })
      )
    })

    it("recorta valores por debajo de 1 hacia 1", async () => {
      const supabase = makeSupabase({ data: [], error: null })
      await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), { topK: -5 }, supabase)
      expect(supabase.rpc).toHaveBeenCalledWith(
        "match_article_embeddings",
        expect.objectContaining({ match_count: 1 })
      )
    })

    it("recorta valores por encima de VECTOR_SEARCH_MAX_TOP_K", async () => {
      const supabase = makeSupabase({ data: [], error: null })
      await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), { topK: 999 }, supabase)
      expect(supabase.rpc).toHaveBeenCalledWith(
        "match_article_embeddings",
        expect.objectContaining({ match_count: VECTOR_SEARCH_MAX_TOP_K })
      )
    })

    it("trunca valores no enteros", async () => {
      const supabase = makeSupabase({ data: [], error: null })
      await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), { topK: 2.9 }, supabase)
      expect(supabase.rpc).toHaveBeenCalledWith(
        "match_article_embeddings",
        expect.objectContaining({ match_count: 2 })
      )
    })
  })

  it("usa VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD por defecto y permite sobrescribirlo", async () => {
    const supabase = makeSupabase({ data: [], error: null })

    await vectorSearchService.searchArticlesByEmbedding(makeEmbedding(), {}, supabase)
    expect(supabase.rpc).toHaveBeenLastCalledWith(
      "match_article_embeddings",
      expect.objectContaining({
        similarity_threshold: VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD,
      })
    )

    await vectorSearchService.searchArticlesByEmbedding(
      makeEmbedding(),
      { similarityThreshold: 0.7 },
      supabase
    )
    expect(supabase.rpc).toHaveBeenLastCalledWith(
      "match_article_embeddings",
      expect.objectContaining({ similarity_threshold: 0.7 })
    )
  })

  it("serializa el embedding como JSON antes de enviarlo al RPC", async () => {
    const supabase = makeSupabase({ data: [], error: null })
    const embedding = makeEmbedding(0.25)

    await vectorSearchService.searchArticlesByEmbedding(embedding, {}, supabase)

    expect(supabase.rpc).toHaveBeenCalledWith(
      "match_article_embeddings",
      expect.objectContaining({ query_embedding: JSON.stringify(embedding) })
    )
  })
})

describe("vectorSearchService.searchArticles", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    generateEmbeddingMock.mockReset()
  })

  it("rechaza una consulta vacía o compuesta solo por espacios, sin llamar a generateEmbedding", async () => {
    const supabase = makeSupabase({ data: [], error: null })

    await expect(vectorSearchService.searchArticles("   ", {}, supabase)).rejects.toThrow(
      "La consulta de búsqueda no puede estar vacía."
    )
    expect(generateEmbeddingMock).not.toHaveBeenCalled()
  })

  it("recorta la consulta, genera su embedding y delega en la búsqueda por embedding", async () => {
    const embedding = makeEmbedding(0.3)
    generateEmbeddingMock.mockResolvedValue({ embedding, model: "modelo-test" })
    const supabase = makeSupabase({ data: [], error: null })

    await vectorSearchService.searchArticles("  ¿qué es X?  ", { topK: 3 }, supabase)

    expect(generateEmbeddingMock).toHaveBeenCalledWith("¿qué es X?")
    expect(supabase.rpc).toHaveBeenCalledWith(
      "match_article_embeddings",
      expect.objectContaining({ query_embedding: JSON.stringify(embedding), match_count: 3 })
    )
  })
})
