import { afterEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

import { storageService } from "./storage.service"
import type { Database } from "@readhub/types/database"

function makeBucket(options: {
  uploadError?: unknown
  publicUrl?: string
  downloadResult?: { data: unknown; error: unknown }
} = {}) {
  return {
    upload: vi.fn().mockResolvedValue({ data: null, error: options.uploadError ?? null }),
    getPublicUrl: vi.fn(() => ({ data: { publicUrl: options.publicUrl ?? "" } })),
    download: vi
      .fn()
      .mockResolvedValue(options.downloadResult ?? { data: new Blob(["contenido"]), error: null }),
  }
}

function makeSupabase(buckets: { articles?: ReturnType<typeof makeBucket>; covers?: ReturnType<typeof makeBucket> }) {
  const from = vi.fn((bucket: string) => {
    if (bucket === "articles") return buckets.articles
    if (bucket === "covers") return buckets.covers
    throw new Error(`bucket inesperado: ${bucket}`)
  })
  return { storage: { from } } as unknown as SupabaseClient<Database>
}

function makeFile(name: string, content = "contenido"): File {
  return new File([content], name)
}

describe("storageService.uploadArticleDocument", () => {
  it("sube el archivo a la ruta {authorId}/{articleId}.{extensión}", async () => {
    const articles = makeBucket()
    const supabase = makeSupabase({ articles })

    const path = await storageService.uploadArticleDocument(
      makeFile("documento.pdf"),
      "author-1",
      "article-1",
      supabase
    )

    expect(path).toBe("author-1/article-1.pdf")
    expect(articles.upload).toHaveBeenCalledWith(
      "author-1/article-1.pdf",
      expect.any(File),
      { upsert: true }
    )
  })

  it("usa la última extensión cuando el nombre de archivo tiene varios puntos", async () => {
    const articles = makeBucket()
    const supabase = makeSupabase({ articles })

    const path = await storageService.uploadArticleDocument(
      makeFile("documento.final.docx"),
      "author-1",
      "article-1",
      supabase
    )

    expect(path).toBe("author-1/article-1.docx")
  })

  it("usa el nombre completo como 'extensión' cuando el archivo no tiene ningún punto", async () => {
    // split(".").pop() sobre un nombre sin punto devuelve el nombre entero,
    // no undefined; buildObjectPath no tiene un caso especial para esto.
    const articles = makeBucket()
    const supabase = makeSupabase({ articles })

    const path = await storageService.uploadArticleDocument(
      makeFile("documentosinextension"),
      "author-1",
      "article-1",
      supabase
    )

    expect(path).toBe("author-1/article-1.documentosinextension")
  })

  it("propaga el error de subida", async () => {
    const error = new Error("fallo al subir")
    const articles = makeBucket({ uploadError: error })
    const supabase = makeSupabase({ articles })

    await expect(
      storageService.uploadArticleDocument(makeFile("documento.pdf"), "author-1", "article-1", supabase)
    ).rejects.toBe(error)
  })
})

describe("storageService.uploadArticleCover", () => {
  it("sube la portada al bucket 'covers' con la misma convención de ruta", async () => {
    const covers = makeBucket()
    const supabase = makeSupabase({ covers })

    const path = await storageService.uploadArticleCover(
      makeFile("portada.png"),
      "author-1",
      "article-1",
      supabase
    )

    expect(path).toBe("author-1/article-1.png")
    expect(covers.upload).toHaveBeenCalledWith("author-1/article-1.png", expect.any(File), {
      upsert: true,
    })
  })
})

describe("storageService.getArticleDocumentUrl / getArticleCoverUrl", () => {
  it("devuelve la URL pública del bucket de documentos", () => {
    const articles = makeBucket({ publicUrl: "https://cdn.test/articles/x.pdf" })
    const supabase = makeSupabase({ articles })

    const url = storageService.getArticleDocumentUrl("author-1/article-1.pdf", supabase)

    expect(url).toBe("https://cdn.test/articles/x.pdf")
    expect(articles.getPublicUrl).toHaveBeenCalledWith("author-1/article-1.pdf")
  })

  it("devuelve la URL pública del bucket de portadas", () => {
    const covers = makeBucket({ publicUrl: "https://cdn.test/covers/x.png" })
    const supabase = makeSupabase({ covers })

    const url = storageService.getArticleCoverUrl("author-1/article-1.png", supabase)

    expect(url).toBe("https://cdn.test/covers/x.png")
  })
})

describe("storageService.downloadArticleDocument", () => {
  it("devuelve el blob descargado", async () => {
    const blob = new Blob(["contenido del documento"])
    const articles = makeBucket({ downloadResult: { data: blob, error: null } })
    const supabase = makeSupabase({ articles })

    const result = await storageService.downloadArticleDocument("author-1/article-1.pdf", supabase)

    expect(result).toBe(blob)
    expect(articles.download).toHaveBeenCalledWith("author-1/article-1.pdf")
  })

  it("propaga el error de descarga", async () => {
    const error = new Error("no encontrado")
    const articles = makeBucket({ downloadResult: { data: null, error } })
    const supabase = makeSupabase({ articles })

    await expect(
      storageService.downloadArticleDocument("author-1/article-1.pdf", supabase)
    ).rejects.toBe(error)
  })
})

describe("storageService.fetchDocumentText", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("devuelve el texto de la respuesta cuando la petición es exitosa", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve("contenido del documento") })
    )

    await expect(storageService.fetchDocumentText("https://cdn.test/doc.txt")).resolves.toBe(
      "contenido del documento"
    )
  })

  it("lanza un error cuando la respuesta no es exitosa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }))

    await expect(storageService.fetchDocumentText("https://cdn.test/doc.txt")).rejects.toThrow(
      "No se pudo obtener el documento."
    )
  })
})
