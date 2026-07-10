import { describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

import { commentService } from "./comment.service"
import type { Database } from "@readhub/types/database"

function makeQueryBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {}
  for (const method of ["select", "eq", "order", "insert"]) {
    builder[method] = vi.fn(() => builder)
  }
  builder.single = vi.fn(() => Promise.resolve(result))
  ;(builder as unknown as { then: unknown }).then = (
    onFulfilled: (value: typeof result) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise.resolve(result).then(onFulfilled, onRejected)
  return builder
}

function makeSupabase(options: {
  user?: { id: string } | null
  from?: ReturnType<typeof vi.fn>
} = {}) {
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: options.user ?? null } }) },
    from: options.from ?? vi.fn(),
  } as unknown as SupabaseClient<Database>
}

describe("commentService.listComments", () => {
  it("consulta los comentarios de un artículo ordenados del más antiguo al más nuevo", async () => {
    const comments = [{ id: "c1" }, { id: "c2" }]
    const builder = makeQueryBuilder({ data: comments, error: null })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    const result = await commentService.listComments("article-1", supabase)

    expect(supabase.from).toHaveBeenCalledWith("comments")
    expect(builder.eq).toHaveBeenCalledWith("article_id", "article-1")
    expect(builder.order).toHaveBeenCalledWith("created_at", { ascending: true })
    expect(result).toBe(comments)
  })

  it("propaga el error de Supabase", async () => {
    const error = new Error("fallo de consulta")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ from: vi.fn(() => builder) })

    await expect(commentService.listComments("article-1", supabase)).rejects.toBe(error)
  })
})

describe("commentService.createComment", () => {
  it("lanza un error si no hay usuario autenticado", async () => {
    const supabase = makeSupabase({ user: null })

    await expect(commentService.createComment("article-1", "hola", supabase)).rejects.toThrow(
      "Debes iniciar sesión para comentar."
    )
  })

  it("inserta el comentario asociado al usuario autenticado", async () => {
    const created = { id: "c1", comment: "hola" }
    const builder = makeQueryBuilder({ data: created, error: null })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    const result = await commentService.createComment("article-1", "hola", supabase)

    expect(builder.insert).toHaveBeenCalledWith({
      article_id: "article-1",
      user_id: "user-1",
      comment: "hola",
    })
    expect(result).toBe(created)
  })

  it("propaga el error de inserción", async () => {
    const error = new Error("fallo al insertar")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await expect(commentService.createComment("article-1", "hola", supabase)).rejects.toBe(error)
  })
})
