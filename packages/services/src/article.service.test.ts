import { describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

import { articleService } from "./article.service"
import type { Database } from "@readhub/types/database"

// Builder encadenable mínimo para el query builder de supabase-js: cada
// método devuelve el propio builder (igual que PostgrestFilterBuilder) y
// `.then` lo hace "awaitable", resolviendo siempre al mismo { data, error }
// con el que se creó. `.single()`/`.maybeSingle()` devuelven ese resultado
// directamente. No reimplementa RLS, filtros reales ni ninguna otra lógica
// de Supabase — solo permite verificar qué llamó el servicio y con qué
// argumentos.
function makeQueryBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {}
  for (const method of ["select", "eq", "in", "order", "insert", "update", "delete"]) {
    builder[method] = vi.fn(() => builder)
  }
  builder.single = vi.fn(() => Promise.resolve(result))
  builder.maybeSingle = vi.fn(() => Promise.resolve(result))
  ;(builder as unknown as { then: unknown }).then = (
    onFulfilled: (value: typeof result) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise.resolve(result).then(onFulfilled, onRejected)
  return builder
}

function makeSupabase(options: {
  user?: { id: string } | null
  from?: ReturnType<typeof vi.fn>
  rpcResult?: { data: unknown; error: unknown }
} = {}) {
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: options.user ?? null } }) },
    from: options.from ?? vi.fn(),
    rpc: vi.fn().mockResolvedValue(options.rpcResult ?? { data: null, error: null }),
  } as unknown as SupabaseClient<Database>
}

describe("articleService.listPublicArticles", () => {
  it("consulta artículos públicos ordenados por fecha de creación descendente", async () => {
    const articles = [{ id: "a1" }, { id: "a2" }]
    const builder = makeQueryBuilder({ data: articles, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    const result = await articleService.listPublicArticles(supabase)

    expect(supabase.from).toHaveBeenCalledWith("articles")
    expect(builder.select).toHaveBeenCalledWith("*")
    expect(builder.eq).toHaveBeenCalledWith("is_public", true)
    expect(builder.order).toHaveBeenCalledWith("created_at", { ascending: false })
    expect(result).toBe(articles)
  })

  it("propaga el error de Supabase", async () => {
    const error = new Error("fallo de consulta")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(articleService.listPublicArticles(supabase)).rejects.toBe(error)
  })
})

describe("articleService.getArticlesByIds", () => {
  it("devuelve un arreglo vacío sin consultar Supabase cuando no se pasan ids", async () => {
    const from = vi.fn()
    const supabase = makeSupabase({ from })

    const result = await articleService.getArticlesByIds([], supabase)

    expect(result).toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it("filtra por is_public y por los ids dados", async () => {
    const articles = [{ id: "a1" }]
    const builder = makeQueryBuilder({ data: articles, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    const result = await articleService.getArticlesByIds(["a1", "a2"], supabase)

    expect(builder.eq).toHaveBeenCalledWith("is_public", true)
    expect(builder.in).toHaveBeenCalledWith("id", ["a1", "a2"])
    expect(result).toBe(articles)
  })
})

describe("articleService.getArticleById", () => {
  it("devuelve null cuando no existe el artículo", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    const result = await articleService.getArticleById("missing", supabase)

    expect(builder.eq).toHaveBeenCalledWith("id", "missing")
    expect(result).toBeNull()
  })

  it("propaga el error de Supabase", async () => {
    const error = new Error("fallo")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(articleService.getArticleById("a1", supabase)).rejects.toBe(error)
  })
})

describe("articleService.createArticle", () => {
  it("lanza un error si no hay usuario autenticado", async () => {
    const supabase = makeSupabase({ user: null })

    await expect(
      articleService.createArticle(
        { title: "T", documentPath: "doc", imagePath: "img" },
        supabase
      )
    ).rejects.toThrow("Debes iniciar sesión para publicar un artículo.")
  })

  it("inserta el artículo con el author_id del usuario autenticado, sin id explícito", async () => {
    const created = { id: "generated-id", title: "T" }
    const builder = makeQueryBuilder({ data: created, error: null })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    const result = await articleService.createArticle(
      { title: "T", documentPath: "doc/path", imagePath: "img/path" },
      supabase
    )

    expect(builder.insert).toHaveBeenCalledWith({
      author_id: "user-1",
      title: "T",
      summary: null,
      document_path: "doc/path",
      image_path: "img/path",
    })
    expect(result).toBe(created)
  })

  it("incluye el id explícito cuando se provee", async () => {
    const builder = makeQueryBuilder({ data: { id: "given-id" }, error: null })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await articleService.createArticle(
      {
        id: "given-id",
        title: "T",
        summary: "Resumen",
        documentPath: "doc/path",
        imagePath: "img/path",
      },
      supabase
    )

    expect(builder.insert).toHaveBeenCalledWith({
      id: "given-id",
      author_id: "user-1",
      title: "T",
      summary: "Resumen",
      document_path: "doc/path",
      image_path: "img/path",
    })
  })

  it("propaga el error de inserción", async () => {
    const error = new Error("insert falló")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await expect(
      articleService.createArticle(
        { title: "T", documentPath: "doc", imagePath: "img" },
        supabase
      )
    ).rejects.toBe(error)
  })
})

describe("articleService.updateArticleTitle", () => {
  it("actualiza el título y devuelve el artículo actualizado", async () => {
    const updated = { id: "a1", title: "Nuevo título" }
    const builder = makeQueryBuilder({ data: updated, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    const result = await articleService.updateArticleTitle("a1", "Nuevo título", supabase)

    expect(builder.update).toHaveBeenCalledWith({ title: "Nuevo título" })
    expect(builder.eq).toHaveBeenCalledWith("id", "a1")
    expect(result).toBe(updated)
  })

  it("propaga el error de Supabase", async () => {
    const error = new Error("fallo")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(articleService.updateArticleTitle("a1", "T", supabase)).rejects.toBe(error)
  })
})

describe("articleService.deleteArticle", () => {
  it("elimina el artículo por id", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(articleService.deleteArticle("a1", supabase)).resolves.toBeUndefined()
    expect(builder.delete).toHaveBeenCalled()
    expect(builder.eq).toHaveBeenCalledWith("id", "a1")
  })

  it("propaga el error de Supabase", async () => {
    const error = new Error("fallo")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(articleService.deleteArticle("a1", supabase)).rejects.toBe(error)
  })
})

describe("articleService.registerView", () => {
  it("no hace nada si no hay usuario autenticado", async () => {
    const from = vi.fn()
    const supabase = makeSupabase({ user: null, from })

    await expect(articleService.registerView("a1", supabase)).resolves.toBeUndefined()
    expect(from).not.toHaveBeenCalled()
  })

  it("registra la vista del usuario autenticado", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await articleService.registerView("a1", supabase)

    expect(builder.insert).toHaveBeenCalledWith({ article_id: "a1", user_id: "user-1" })
  })

  it("propaga el error de inserción", async () => {
    const error = new Error("fallo")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await expect(articleService.registerView("a1", supabase)).rejects.toBe(error)
  })
})

describe("articleService.getViewsCount / getLikesCount / hasUserLikedArticle", () => {
  it("getViewsCount devuelve 0 cuando el RPC retorna null", async () => {
    const supabase = makeSupabase({ rpcResult: { data: null, error: null } })

    const result = await articleService.getViewsCount("a1", supabase)

    expect(supabase.rpc).toHaveBeenCalledWith("get_article_views_count", { p_article_id: "a1" })
    expect(result).toBe(0)
  })

  it("getViewsCount propaga el error del RPC", async () => {
    const error = new Error("fallo")
    const supabase = makeSupabase({ rpcResult: { data: null, error } })

    await expect(articleService.getViewsCount("a1", supabase)).rejects.toBe(error)
  })

  it("getLikesCount devuelve 0 cuando el RPC retorna null y el valor real cuando lo hay", async () => {
    const supabaseNull = makeSupabase({ rpcResult: { data: null, error: null } })
    await expect(articleService.getLikesCount("a1", supabaseNull)).resolves.toBe(0)

    const supabaseWithValue = makeSupabase({ rpcResult: { data: 7, error: null } })
    await expect(articleService.getLikesCount("a1", supabaseWithValue)).resolves.toBe(7)
  })

  it("hasUserLikedArticle devuelve false cuando el RPC retorna null", async () => {
    const supabase = makeSupabase({ rpcResult: { data: null, error: null } })

    await expect(articleService.hasUserLikedArticle("a1", supabase)).resolves.toBe(false)
  })

  it("hasUserLikedArticle propaga el error del RPC", async () => {
    const error = new Error("fallo")
    const supabase = makeSupabase({ rpcResult: { data: null, error } })

    await expect(articleService.hasUserLikedArticle("a1", supabase)).rejects.toBe(error)
  })
})

describe("articleService.toggleLike", () => {
  it("lanza un error si no hay usuario autenticado", async () => {
    const supabase = makeSupabase({ user: null })

    await expect(articleService.toggleLike("a1", supabase)).rejects.toThrow(
      "Debes iniciar sesión para dar Me gusta."
    )
  })

  it("devuelve true cuando el insert tiene éxito (primer 'me gusta')", async () => {
    const insertBuilder = makeQueryBuilder({ data: null, error: null })
    const from = vi.fn(() => insertBuilder)
    const supabase = makeSupabase({ user: { id: "user-1" }, from })

    const result = await articleService.toggleLike("a1", supabase)

    expect(result).toBe(true)
    expect(insertBuilder.insert).toHaveBeenCalledWith({ article_id: "a1", user_id: "user-1" })
  })

  it("retira el 'me gusta' (devuelve false) cuando el insert falla por duplicado (23505)", async () => {
    const insertBuilder = makeQueryBuilder({ data: null, error: { code: "23505" } })
    const deleteBuilder = makeQueryBuilder({ data: null, error: null })
    const from = vi.fn().mockReturnValueOnce(insertBuilder).mockReturnValueOnce(deleteBuilder)
    const supabase = makeSupabase({ user: { id: "user-1" }, from })

    const result = await articleService.toggleLike("a1", supabase)

    expect(result).toBe(false)
    expect(deleteBuilder.delete).toHaveBeenCalled()
    expect(deleteBuilder.eq).toHaveBeenCalledWith("article_id", "a1")
    expect(deleteBuilder.eq).toHaveBeenCalledWith("user_id", "user-1")
  })

  it("propaga cualquier error de insert que no sea el código de duplicado", async () => {
    const error = { code: "OTHER", message: "fallo" }
    const insertBuilder = makeQueryBuilder({ data: null, error })
    const from = vi.fn(() => insertBuilder)
    const supabase = makeSupabase({ user: { id: "user-1" }, from })

    await expect(articleService.toggleLike("a1", supabase)).rejects.toBe(error)
    expect(from).toHaveBeenCalledTimes(1)
  })

  it("propaga el error de delete si también falla al retirar el 'me gusta'", async () => {
    const deleteError = new Error("fallo al eliminar")
    const insertBuilder = makeQueryBuilder({ data: null, error: { code: "23505" } })
    const deleteBuilder = makeQueryBuilder({ data: null, error: deleteError })
    const from = vi.fn().mockReturnValueOnce(insertBuilder).mockReturnValueOnce(deleteBuilder)
    const supabase = makeSupabase({ user: { id: "user-1" }, from })

    await expect(articleService.toggleLike("a1", supabase)).rejects.toBe(deleteError)
  })
})

describe("articleService.getAuthorDisplayName", () => {
  it("devuelve un nombre por defecto cuando el RPC retorna null", async () => {
    const supabase = makeSupabase({ rpcResult: { data: null, error: null } })

    const result = await articleService.getAuthorDisplayName("author-1", supabase)

    expect(supabase.rpc).toHaveBeenCalledWith("get_author_display_name", {
      p_author_id: "author-1",
    })
    expect(result).toBe("Autor desconocido")
  })

  it("devuelve el nombre resuelto por el RPC cuando existe", async () => {
    const supabase = makeSupabase({ rpcResult: { data: "Ana Pérez", error: null } })

    await expect(articleService.getAuthorDisplayName("author-1", supabase)).resolves.toBe(
      "Ana Pérez"
    )
  })

  it("propaga el error del RPC", async () => {
    const error = new Error("fallo")
    const supabase = makeSupabase({ rpcResult: { data: null, error } })

    await expect(articleService.getAuthorDisplayName("author-1", supabase)).rejects.toBe(error)
  })
})
