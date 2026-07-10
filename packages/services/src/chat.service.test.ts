import { afterEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

// Las tres dependencias externas del flujo RAG (búsqueda vectorial,
// construcción de contexto y el modelo de lenguaje) se mockean a nivel de
// módulo: chat.service.ts no debe pegarle ni a Supabase ni a ningún
// proveedor de IA en este test, solo orquestar sus resultados.
const { searchArticlesMock, buildContextMock, generateCompletionMock } = vi.hoisted(() => ({
  searchArticlesMock: vi.fn(),
  buildContextMock: vi.fn(),
  generateCompletionMock: vi.fn(),
}))

vi.mock("./vector-search.service", () => ({
  vectorSearchService: { searchArticles: searchArticlesMock },
}))

vi.mock("@readhub/ai/context-builder.service", () => ({
  contextBuilderService: { buildContext: buildContextMock },
}))

vi.mock("@readhub/ai/completion", () => ({
  generateCompletion: generateCompletionMock,
}))

import { chatService } from "./chat.service"
import { RAG_SYSTEM_INSTRUCTIONS } from "@readhub/ai/prompts"
import type { Database } from "@readhub/types/database"
import type { ContextSource } from "@readhub/types/context"
import type { VectorSearchResult } from "@readhub/types/vector-search"

const fakeSupabase = {} as unknown as SupabaseClient<Database>

function makeSearchResult(overrides: Partial<VectorSearchResult> = {}): VectorSearchResult {
  return {
    id: "chunk-1",
    articleId: "article-1",
    chunkIndex: 0,
    content: "contenido",
    similarity: 0.5,
    article: {
      id: "article-1",
      title: "Título",
      summary: null,
      authorId: "author-1",
      createdAt: "2026-01-01T00:00:00Z",
    },
    ...overrides,
  }
}

function makeSource(overrides: Partial<ContextSource> = {}): ContextSource {
  return {
    position: 1,
    chunkId: "chunk-1",
    articleId: "article-1",
    title: "Título",
    similarity: 0.5,
    content: "contenido",
    truncated: false,
    ...overrides,
  }
}

function makeBuiltContext(sources: ContextSource[], contextTruncated = false) {
  return {
    query: "consulta",
    prompt: "prompt completo",
    userMessage: "mensaje de usuario",
    sources,
    stats: {
      candidateCount: sources.length,
      selectedCount: sources.length,
      droppedForRedundancy: 0,
      droppedForRelevance: 0,
      droppedForQuality: 0,
      droppedForMaxSources: 0,
      droppedForBudget: 0,
      contextTruncated,
    },
  }
}

describe("chatService.ask", () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it("rechaza una consulta vacía o compuesta solo por espacios sin llamar a ninguna dependencia", async () => {
    await expect(chatService.ask("   ", {}, fakeSupabase)).rejects.toThrow(
      "La consulta no puede estar vacía."
    )

    expect(searchArticlesMock).not.toHaveBeenCalled()
    expect(buildContextMock).not.toHaveBeenCalled()
    expect(generateCompletionMock).not.toHaveBeenCalled()
  })

  it("orquesta búsqueda -> contexto -> completion y arma el ChatResult final", async () => {
    const searchResults = [makeSearchResult()]
    const sources = [makeSource()]
    searchArticlesMock.mockResolvedValue(searchResults)
    buildContextMock.mockReturnValue(makeBuiltContext(sources))
    generateCompletionMock.mockResolvedValue({
      text: "Respuesta generada.",
      model: "modelo-test",
      stopReason: "stop",
    })

    const result = await chatService.ask("  ¿qué es X?  ", {}, fakeSupabase)

    expect(searchArticlesMock).toHaveBeenCalledWith(
      "¿qué es X?",
      { topK: undefined, similarityThreshold: undefined },
      fakeSupabase
    )
    expect(buildContextMock).toHaveBeenCalledWith("¿qué es X?", searchResults, {
      maxSources: undefined,
      minSimilarity: undefined,
      maxContextChars: undefined,
    })
    expect(generateCompletionMock).toHaveBeenCalledWith(
      RAG_SYSTEM_INSTRUCTIONS,
      "mensaje de usuario"
    )

    expect(result).toEqual({
      query: "¿qué es X?",
      answer: "Respuesta generada.",
      hasRelevantContext: true,
      sources,
      metadata: {
        model: "modelo-test",
        stopReason: "stop",
        retrievedCount: 1,
        usedSourceCount: 1,
        contextTruncated: false,
      },
    })
  })

  it("reporta hasRelevantContext=false cuando el context builder no seleccionó ninguna fuente", async () => {
    searchArticlesMock.mockResolvedValue([])
    buildContextMock.mockReturnValue(makeBuiltContext([]))
    generateCompletionMock.mockResolvedValue({
      text: "No hay información suficiente.",
      model: "modelo-test",
      stopReason: "stop",
    })

    const result = await chatService.ask("consulta sin resultados", {}, fakeSupabase)

    expect(result.hasRelevantContext).toBe(false)
    expect(result.sources).toEqual([])
    expect(result.metadata.retrievedCount).toBe(0)
    expect(result.metadata.usedSourceCount).toBe(0)
  })

  it("reenvía las opciones de búsqueda y de construcción de contexto a cada servicio", async () => {
    searchArticlesMock.mockResolvedValue([])
    buildContextMock.mockReturnValue(makeBuiltContext([]))
    generateCompletionMock.mockResolvedValue({ text: "ok", model: "m", stopReason: null })

    await chatService.ask(
      "consulta",
      {
        topK: 3,
        similarityThreshold: 0.5,
        maxSources: 2,
        minSimilarity: 0.4,
        maxContextChars: 500,
      },
      fakeSupabase
    )

    expect(searchArticlesMock).toHaveBeenCalledWith(
      "consulta",
      { topK: 3, similarityThreshold: 0.5 },
      fakeSupabase
    )
    expect(buildContextMock).toHaveBeenCalledWith("consulta", [], {
      maxSources: 2,
      minSimilarity: 0.4,
      maxContextChars: 500,
    })
  })

  it("refleja contextTruncated proveniente de las estadísticas del context builder", async () => {
    searchArticlesMock.mockResolvedValue([makeSearchResult()])
    buildContextMock.mockReturnValue(makeBuiltContext([makeSource()], true))
    generateCompletionMock.mockResolvedValue({ text: "ok", model: "m", stopReason: null })

    const result = await chatService.ask("consulta", {}, fakeSupabase)

    expect(result.metadata.contextTruncated).toBe(true)
  })

  it("propaga un error si la búsqueda vectorial falla", async () => {
    searchArticlesMock.mockRejectedValue(new Error("fallo de búsqueda"))

    await expect(chatService.ask("consulta", {}, fakeSupabase)).rejects.toThrow(
      "fallo de búsqueda"
    )
    expect(buildContextMock).not.toHaveBeenCalled()
    expect(generateCompletionMock).not.toHaveBeenCalled()
  })

  it("propaga un error si la generación de la respuesta falla", async () => {
    searchArticlesMock.mockResolvedValue([])
    buildContextMock.mockReturnValue(makeBuiltContext([]))
    generateCompletionMock.mockRejectedValue(new Error("proveedor no disponible"))

    await expect(chatService.ask("consulta", {}, fakeSupabase)).rejects.toThrow(
      "proveedor no disponible"
    )
  })
})
