import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// La respuesta de featureExtraction se controla por test a través de este
// mock compartido; @huggingface/inference nunca se llama de verdad (evita
// pegarle a la API real de Hugging Face desde los tests).
const { featureExtractionMock } = vi.hoisted(() => ({
  featureExtractionMock: vi.fn(),
}))

vi.mock("@huggingface/inference", () => ({
  // Debe ser invocable con `new` (embeddings.ts hace `new InferenceClient(...)`),
  // por eso una función normal en vez de un arrow function.
  InferenceClient: vi.fn().mockImplementation(function InferenceClientMock() {
    return { featureExtraction: featureExtractionMock }
  }),
}))

import { buildEmbeddingText, generateEmbedding } from "./embeddings"
import { EMBEDDING_MODEL_DEFAULT, MAX_EMBEDDING_INPUT_CHARS } from "@readhub/config/ai"

describe("buildEmbeddingText", () => {
  it("incluye solo el título cuando es lo único disponible", () => {
    const result = buildEmbeddingText({ title: "Mi artículo" })
    expect(result).toEqual({ text: "Título: Mi artículo", truncated: false })
  })

  it("combina título, resumen, categoría, etiquetas y contenido en ese orden", () => {
    const result = buildEmbeddingText({
      title: "T",
      summary: "S",
      category: "C",
      tags: ["uno", "dos"],
      content: "Contenido",
    })

    expect(result.text).toBe(
      [
        "Título: T",
        "Resumen: S",
        "Categoría: C",
        "Etiquetas: uno, dos",
        "Contenido:\nContenido",
      ].join("\n\n")
    )
    expect(result.truncated).toBe(false)
  })

  it("omite las secciones ausentes sin dejar líneas vacías", () => {
    const result = buildEmbeddingText({ title: "T", content: "C" })
    expect(result.text).toBe("Título: T\n\nContenido:\nC")
  })

  it("normaliza CRLF, espacios/tabs repetidos y más de 2 saltos de línea seguidos en el contenido", () => {
    const result = buildEmbeddingText({
      title: "T",
      content: "línea uno\r\nlínea   dos\tcon tab\n\n\n\nlínea tres",
    })

    expect(result.text).toBe("Título: T\n\nContenido:\nlínea uno\nlínea dos con tab\n\nlínea tres")
  })

  it("trata un título compuesto solo por espacios como ausente", () => {
    const result = buildEmbeddingText({ title: "   " })
    expect(result).toEqual({ text: "", truncated: false })
  })

  it("no trunca cuando el texto cabe exactamente en el límite", () => {
    const title = "A".repeat(MAX_EMBEDDING_INPUT_CHARS - "Título: ".length)
    const result = buildEmbeddingText({ title })

    expect(result.text.length).toBe(MAX_EMBEDDING_INPUT_CHARS)
    expect(result.truncated).toBe(false)
  })

  it("trunca cuando el texto supera el límite en un carácter", () => {
    const title = "A".repeat(MAX_EMBEDDING_INPUT_CHARS - "Título: ".length + 1)
    const result = buildEmbeddingText({ title })

    expect(result.text.length).toBe(MAX_EMBEDDING_INPUT_CHARS)
    expect(result.truncated).toBe(true)
  })
})

describe("generateEmbedding", () => {
  beforeEach(() => {
    featureExtractionMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("lanza un error si HUGGINGFACEHUB_API_TOKEN no está configurada", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "")

    await expect(generateEmbedding("texto")).rejects.toThrow(
      "HUGGINGFACEHUB_API_TOKEN no está configurada"
    )
    expect(featureExtractionMock).not.toHaveBeenCalled()
  })

  it("retorna el embedding cuando el proveedor responde un vector numérico plano", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "test-token")
    featureExtractionMock.mockResolvedValueOnce([0.1, 0.2, 0.3])

    const result = await generateEmbedding("texto de prueba")

    expect(result).toEqual({ embedding: [0.1, 0.2, 0.3], model: EMBEDDING_MODEL_DEFAULT })
    expect(featureExtractionMock).toHaveBeenCalledWith({
      model: EMBEDDING_MODEL_DEFAULT,
      inputs: "texto de prueba",
    })
  })

  it("usa HUGGINGFACE_EMBEDDING_MODEL en vez del modelo por defecto cuando está configurada", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "test-token")
    vi.stubEnv("HUGGINGFACE_EMBEDDING_MODEL", "otro-modelo")
    featureExtractionMock.mockResolvedValueOnce([0.1])

    const result = await generateEmbedding("texto")

    expect(result.model).toBe("otro-modelo")
    expect(featureExtractionMock).toHaveBeenCalledWith({ model: "otro-modelo", inputs: "texto" })
  })

  it("rechaza cuando la respuesta no es un arreglo", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "test-token")
    featureExtractionMock.mockResolvedValueOnce({ not: "an array" })

    await expect(generateEmbedding("texto")).rejects.toThrow(
      "Respuesta inválida del proveedor de embeddings"
    )
  })

  it("rechaza cuando la respuesta es un arreglo de arreglos (embeddings por token, no por oración)", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "test-token")
    featureExtractionMock.mockResolvedValueOnce([
      [0.1, 0.2],
      [0.3, 0.4],
    ])

    await expect(generateEmbedding("texto")).rejects.toThrow(
      "Respuesta inválida del proveedor de embeddings"
    )
  })

  it("rechaza cuando el arreglo contiene valores no numéricos", async () => {
    vi.stubEnv("HUGGINGFACEHUB_API_TOKEN", "test-token")
    featureExtractionMock.mockResolvedValueOnce([0.1, "no-numero", 0.3])

    await expect(generateEmbedding("texto")).rejects.toThrow(
      "Respuesta inválida del proveedor de embeddings"
    )
  })
})
