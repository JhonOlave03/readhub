import { describe, expect, it } from "vitest"

import {
  NO_SOURCES_NOTICE,
  RAG_SYSTEM_INSTRUCTIONS,
  buildRagPrompt,
  buildRagUserMessage,
} from "./prompts"
import type { ContextSource } from "@readhub/types/context"

function makeSource(overrides: Partial<ContextSource> = {}): ContextSource {
  return {
    position: 1,
    chunkId: "chunk-1",
    articleId: "article-1",
    title: "Título de prueba",
    similarity: 0.5,
    content: "Contenido de la fuente.",
    truncated: false,
    ...overrides,
  }
}

describe("buildRagUserMessage", () => {
  it("sin fuentes, incluye el aviso de 'sin fuentes' y la consulta", () => {
    const message = buildRagUserMessage("¿qué es X?", [])

    expect(message).toBe(`${NO_SOURCES_NOTICE}\n\nConsulta del usuario: ¿qué es X?`)
  })

  it("con una fuente, formatea el bloque con posición, título, artículo, similitud y contenido", () => {
    const source = makeSource({
      position: 1,
      title: "Guía de TypeScript",
      articleId: "article-42",
      similarity: 0.4567,
      content: "El contenido citado.",
    })

    const message = buildRagUserMessage("¿qué es TypeScript?", [source])

    expect(message).toBe(
      [
        "=== CONTEXTO RECUPERADO ===",
        [
          "[Fuente 1]",
          "Título: Guía de TypeScript",
          "Artículo: article-42",
          "Similitud: 0.457",
          "---",
          "El contenido citado.",
        ].join("\n"),
        "=== FIN DEL CONTEXTO ===",
        "Consulta del usuario: ¿qué es TypeScript?",
      ].join("\n\n")
    )
  })

  it("con varias fuentes, las separa con el delimitador '===' entre bloques", () => {
    const sources = [
      makeSource({ position: 1, chunkId: "a" }),
      makeSource({ position: 2, chunkId: "b" }),
    ]

    const message = buildRagUserMessage("consulta", sources)

    expect(message).toContain("[Fuente 1]")
    expect(message).toContain("[Fuente 2]")
    expect(message).toContain("\n\n===\n\n")
    expect(message.indexOf("[Fuente 1]")).toBeLessThan(message.indexOf("[Fuente 2]"))
  })

  it("la consulta del usuario queda siempre al final del mensaje", () => {
    const message = buildRagUserMessage("última línea", [makeSource()])

    expect(message.endsWith("Consulta del usuario: última línea")).toBe(true)
  })
})

describe("buildRagPrompt", () => {
  it("concatena las instrucciones del sistema con el mensaje de usuario", () => {
    const sources = [makeSource()]

    expect(buildRagPrompt("consulta", sources)).toBe(
      `${RAG_SYSTEM_INSTRUCTIONS}\n\n${buildRagUserMessage("consulta", sources)}`
    )
  })
})
