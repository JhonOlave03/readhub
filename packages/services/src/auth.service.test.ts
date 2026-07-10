import { describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

import { authService } from "./auth.service"
import type { Database } from "@readhub/types/database"

function makeQueryBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {}
  for (const method of ["select", "eq", "update"]) {
    builder[method] = vi.fn(() => builder)
  }
  builder.maybeSingle = vi.fn(() => Promise.resolve(result))
  ;(builder as unknown as { then: unknown }).then = (
    onFulfilled: (value: typeof result) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise.resolve(result).then(onFulfilled, onRejected)
  return builder
}

function makeSupabase(options: {
  signUp?: { data: { user: unknown; session: unknown }; error: unknown }
  signIn?: { data: unknown; error: unknown }
  signOut?: { error: unknown }
  user?: { id: string; email?: string } | null
  from?: ReturnType<typeof vi.fn>
} = {}) {
  return {
    auth: {
      signUp: vi.fn().mockResolvedValue(
        options.signUp ?? { data: { user: null, session: null }, error: null }
      ),
      signInWithPassword: vi.fn().mockResolvedValue(options.signIn ?? { data: {}, error: null }),
      signOut: vi.fn().mockResolvedValue(options.signOut ?? { error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: options.user ?? null } }),
    },
    from: options.from ?? vi.fn(),
  } as unknown as SupabaseClient<Database>
}

const registerInput = {
  email: "user@example.com",
  password: "supersecreta",
  birthDate: "2000-01-01",
  phone: "+57 300 0000000",
}

describe("authService.register", () => {
  it("propaga el error de signUp", async () => {
    const error = new Error("correo ya registrado")
    const supabase = makeSupabase({ signUp: { data: { user: null, session: null }, error } })

    await expect(authService.register(registerInput, supabase)).rejects.toBe(error)
  })

  it("lanza un error si signUp no devuelve usuario", async () => {
    const supabase = makeSupabase({ signUp: { data: { user: null, session: null }, error: null } })

    await expect(authService.register(registerInput, supabase)).rejects.toThrow(
      "No se pudo crear el usuario."
    )
  })

  it("cuando hay sesión activa, completa el perfil con fecha de nacimiento y teléfono", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({
      signUp: {
        data: { user: { id: "user-1" }, session: { access_token: "t" } },
        error: null,
      },
      from: vi.fn(() => builder),
    })

    await authService.register(registerInput, supabase)

    expect(supabase.from).toHaveBeenCalledWith("profiles")
    expect(builder.update).toHaveBeenCalledWith({
      birth_date: registerInput.birthDate,
      phone: registerInput.phone,
    })
    expect(builder.eq).toHaveBeenCalledWith("id", "user-1")
  })

  it("propaga el error al actualizar el perfil", async () => {
    const profileError = new Error("RLS bloqueó la actualización")
    const builder = makeQueryBuilder({ data: null, error: profileError })
    const supabase = makeSupabase({
      signUp: { data: { user: { id: "user-1" }, session: { access_token: "t" } }, error: null },
      from: vi.fn(() => builder),
    })

    await expect(authService.register(registerInput, supabase)).rejects.toBe(profileError)
  })

  it("sin sesión activa (confirmación de correo pendiente), no intenta completar el perfil", async () => {
    const from = vi.fn()
    const supabase = makeSupabase({
      signUp: { data: { user: { id: "user-1" }, session: null }, error: null },
      from,
    })

    const result = await authService.register(registerInput, supabase)

    expect(from).not.toHaveBeenCalled()
    expect(result).toEqual({ user: { id: "user-1" }, session: null })
  })
})

describe("authService.login", () => {
  it("propaga el error de signInWithPassword", async () => {
    const error = new Error("credenciales inválidas")
    const supabase = makeSupabase({ signIn: { data: null, error } })

    await expect(
      authService.login({ email: "a@a.com", password: "x" }, supabase)
    ).rejects.toBe(error)
  })

  it("devuelve los datos de la sesión iniciada", async () => {
    const sessionData = { user: { id: "user-1" }, session: { access_token: "t" } }
    const supabase = makeSupabase({ signIn: { data: sessionData, error: null } })

    await expect(
      authService.login({ email: "a@a.com", password: "x" }, supabase)
    ).resolves.toBe(sessionData)
  })
})

describe("authService.logout", () => {
  it("propaga el error de signOut", async () => {
    const error = new Error("fallo al cerrar sesión")
    const supabase = makeSupabase({ signOut: { error } })

    await expect(authService.logout(supabase)).rejects.toBe(error)
  })

  it("resuelve sin valor cuando signOut tiene éxito", async () => {
    const supabase = makeSupabase({ signOut: { error: null } })

    await expect(authService.logout(supabase)).resolves.toBeUndefined()
  })
})

describe("authService.getCurrentUser", () => {
  it("devuelve null sin consultar el perfil cuando no hay usuario autenticado", async () => {
    const from = vi.fn()
    const supabase = makeSupabase({ user: null, from })

    const result = await authService.getCurrentUser(supabase)

    expect(result).toBeNull()
    expect(from).not.toHaveBeenCalled()
  })

  it("propaga el error al consultar el perfil", async () => {
    const error = new Error("fallo")
    const builder = makeQueryBuilder({ data: null, error })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    await expect(authService.getCurrentUser(supabase)).rejects.toBe(error)
  })

  it("mapea el perfil encontrado a AuthUser", async () => {
    const builder = makeQueryBuilder({
      data: { role: "author", birth_date: "1990-05-05", phone: "+57 300" },
      error: null,
    })
    const supabase = makeSupabase({
      user: { id: "user-1", email: "user@example.com" },
      from: vi.fn(() => builder),
    })

    const result = await authService.getCurrentUser(supabase)

    expect(result).toEqual({
      id: "user-1",
      email: "user@example.com",
      role: "author",
      birthDate: "1990-05-05",
      phone: "+57 300",
    })
  })

  it("usa 'reader' como rol por defecto cuando el perfil no tiene rol", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({ user: { id: "user-1" }, from: vi.fn(() => builder) })

    const result = await authService.getCurrentUser(supabase)

    expect(result?.role).toBe("reader")
    expect(result?.birthDate).toBeNull()
    expect(result?.phone).toBeNull()
  })

  it("usa un string vacío cuando el usuario de auth no tiene email", async () => {
    const builder = makeQueryBuilder({ data: null, error: null })
    const supabase = makeSupabase({ user: { id: "user-1", email: undefined }, from: vi.fn(() => builder) })

    const result = await authService.getCurrentUser(supabase)

    expect(result?.email).toBe("")
  })
})
