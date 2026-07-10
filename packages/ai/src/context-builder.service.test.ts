import { describe, expect, it } from "vitest"

import { contextBuilderService } from "./context-builder.service"
import { NO_SOURCES_NOTICE, RAG_SYSTEM_INSTRUCTIONS } from "./prompts"
import type { VectorSearchResult } from "@readhub/types/vector-search"

function makeResult(overrides: Partial<VectorSearchResult> = {}): VectorSearchResult {
  return {
    id: "chunk-1",
    articleId: "article-1",
    chunkIndex: 0,
    content: "Contenido suficientemente largo para superar el filtro de calidad.",
    similarity: 0.5,
    article: {
      id: "article-1",
      title: "Título de prueba",
      summary: null,
      authorId: "author-1",
      createdAt: "2026-01-01T00:00:00Z",
    },
    ...overrides,
  }
}

describe("contextBuilderService.buildContext", () => {
  it("lanza un error si la consulta está vacía o solo tiene espacios", () => {
    expect(() => contextBuilderService.buildContext("   ", [])).toThrow(
      "La consulta no puede estar vacía."
    )
  })

  it("sin resultados, no selecciona fuentes y el mensaje incluye el aviso de 'sin fuentes'", () => {
    const context = contextBuilderService.buildContext("¿qué es X?", [])

    expect(context.sources).toEqual([])
    expect(context.stats.candidateCount).toBe(0)
    expect(context.stats.selectedCount).toBe(0)
    expect(context.userMessage).toContain(NO_SOURCES_NOTICE)
    expect(context.prompt).toBe(`${RAG_SYSTEM_INSTRUCTIONS}\n\n${context.userMessage}`)
  })

  it("descarta resultados por debajo del umbral mínimo de similitud", () => {
    const results = [
      makeResult({ id: "a", articleId: "art-a", similarity: 0.2 }),
      makeResult({ id: "b", articleId: "art-b", similarity: 0.9 }),
    ]

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources).toHaveLength(1)
    expect(context.sources[0].chunkId).toBe("b")
    expect(context.stats.droppedForRelevance).toBe(1)
  })

  it("respeta un minSimilarity personalizado", () => {
    const results = [makeResult({ similarity: 0.5 })]

    const context = contextBuilderService.buildContext("consulta", results, {
      minSimilarity: 0.6,
    })

    expect(context.sources).toEqual([])
    expect(context.stats.droppedForRelevance).toBe(1)
  })

  it("descarta resultados con contenido demasiado corto (filtro de calidad)", () => {
    const results = [makeResult({ content: "corto" })]

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources).toEqual([])
    expect(context.stats.droppedForQuality).toBe(1)
  })

  it("conserva solo el fragmento de mayor similitud por artículo (redundancia)", () => {
    const results = [
      makeResult({ id: "chunk-low", articleId: "art-1", similarity: 0.5 }),
      makeResult({ id: "chunk-high", articleId: "art-1", similarity: 0.8 }),
    ]

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources).toHaveLength(1)
    expect(context.sources[0].chunkId).toBe("chunk-high")
    expect(context.sources[0].similarity).toBe(0.8)
    expect(context.stats.droppedForRedundancy).toBe(1)
  })

  it("ordena las fuentes finales por similitud descendente, sin importar el orden de entrada", () => {
    const results = [
      makeResult({ id: "a", articleId: "art-a", similarity: 0.4 }),
      makeResult({ id: "b", articleId: "art-b", similarity: 0.9 }),
      makeResult({ id: "c", articleId: "art-c", similarity: 0.6 }),
    ]

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources.map((s) => s.chunkId)).toEqual(["b", "c", "a"])
    expect(context.sources.map((s) => s.position)).toEqual([1, 2, 3])
  })

  it("limita la cantidad de fuentes a maxSources (por defecto 5)", () => {
    const similarities = [0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6]
    const results = similarities.map((similarity, i) =>
      makeResult({ id: `chunk-${i}`, articleId: `art-${i}`, similarity })
    )

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources).toHaveLength(5)
    expect(context.sources.map((s) => s.similarity)).toEqual([0.9, 0.85, 0.8, 0.75, 0.7])
    expect(context.stats.droppedForMaxSources).toBe(2)
  })

  it("respeta un maxSources personalizado", () => {
    const results = [
      makeResult({ id: "a", articleId: "art-a", similarity: 0.9 }),
      makeResult({ id: "b", articleId: "art-b", similarity: 0.8 }),
    ]

    const context = contextBuilderService.buildContext("consulta", results, { maxSources: 1 })

    expect(context.sources).toHaveLength(1)
    expect(context.stats.droppedForMaxSources).toBe(1)
  })

  it("incluye una fuente completa cuando cabe entera en el presupuesto de caracteres", () => {
    const results = [makeResult({ content: "Contenido corto que cabe entero." })]

    const context = contextBuilderService.buildContext("consulta", results, {
      maxContextChars: 1000,
    })

    expect(context.sources[0].truncated).toBe(false)
    expect(context.sources[0].content).toBe("Contenido corto que cabe entero.")
    expect(context.stats.contextTruncated).toBe(false)
  })

  it("trunca en el último espacio antes del límite para no cortar una palabra a la mitad", () => {
    const content = `${"A".repeat(240)} ${"B".repeat(50)}`
    const results = [makeResult({ content })]

    const context = contextBuilderService.buildContext("consulta", results, {
      maxContextChars: 250,
    })

    expect(context.sources).toHaveLength(1)
    expect(context.sources[0].truncated).toBe(true)
    expect(context.sources[0].content).toBe(`${"A".repeat(240)}…`)
    expect(context.stats.contextTruncated).toBe(true)
  })

  it("si no hay ningún espacio disponible, corta directamente en el límite duro", () => {
    const content = "X".repeat(300)
    const results = [makeResult({ content })]

    const context = contextBuilderService.buildContext("consulta", results, {
      maxContextChars: 250,
    })

    expect(context.sources[0].content).toBe(`${"X".repeat(250)}…`)
  })

  it("descarta por completo una fuente si el espacio restante es menor que el mínimo truncable", () => {
    const results = [makeResult({ content: "X".repeat(150) })]

    const context = contextBuilderService.buildContext("consulta", results, {
      maxContextChars: 100,
    })

    expect(context.sources).toEqual([])
    expect(context.stats.droppedForBudget).toBe(1)
    expect(context.stats.contextTruncated).toBe(true)
  })

  it("descarta las fuentes restantes cuando el presupuesto ya se agotó por completo", () => {
    const first = makeResult({
      id: "a",
      articleId: "art-a",
      similarity: 0.9,
      content: "X".repeat(50),
    })
    const second = makeResult({
      id: "b",
      articleId: "art-b",
      similarity: 0.8,
      content: "Y".repeat(50),
    })

    const context = contextBuilderService.buildContext("consulta", [first, second], {
      maxContextChars: 50,
    })

    expect(context.sources).toHaveLength(1)
    expect(context.sources[0].chunkId).toBe("a")
    expect(context.stats.droppedForBudget).toBe(1)
  })

  it("la posición de las fuentes es 1-based y consecutiva", () => {
    const results = [
      makeResult({ id: "a", articleId: "art-a", similarity: 0.9 }),
      makeResult({ id: "b", articleId: "art-b", similarity: 0.8 }),
    ]

    const context = contextBuilderService.buildContext("consulta", results)

    expect(context.sources.map((s) => s.position)).toEqual([1, 2])
  })
})
