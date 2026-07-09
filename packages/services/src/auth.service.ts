import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@readhub/database/client"
import type { Database } from "@readhub/types/database"
import type { UserRole } from "@readhub/types/user"

interface RegisterInput {
  email: string
  password: string
  birthDate: string
  phone: string
}

interface LoginInput {
  email: string
  password: string
}

interface AuthUser {
  id: string
  email: string
  role: UserRole
  birthDate: string | null
  phone: string | null
}

// Cada función acepta un cliente de Supabase ya instanciado (por defecto el
// de navegador, usado por los Hooks) para poder reutilizarse también desde
// los route handlers de `app/api/v1` con el cliente de servidor
// (`@/lib/supabase/server`), sin duplicar las consultas.
async function register(
  { email, password, birthDate, phone }: RegisterInput,
  supabase: SupabaseClient<Database> = createClient()
) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
  if (!data.user) throw new Error("No se pudo crear el usuario.")

  // El trigger `handle_new_user` ya insertó la fila en `profiles` (solo con
  // `id`, ver supabase/migrations); se completa aquí con los datos del
  // formulario de registro. Requiere sesión activa (RLS `profiles_update_own`
  // exige auth.uid() = id).
  //
  // ADVERTENCIA verificada en vivo contra el proyecto remoto: a pesar de que
  // supabase/config.toml (config LOCAL) tiene enable_confirmations = false,
  // el proyecto remoto tiene la confirmación de correo ACTIVADA. Cuando está
  // activada, `signUp` no devuelve sesión (`data.session` es null) hasta que
  // el usuario confirma el correo, por lo que este update queda bloqueado
  // por RLS (afecta 0 filas, sin lanzar error) y birth_date/phone no se
  // guardan. Ver resumen de verificación para la decisión pendiente.
  if (data.session) {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ birth_date: birthDate, phone })
      .eq("id", data.user.id)

    if (profileError) throw profileError
  }

  return data
}

async function login(
  { email, password }: LoginInput,
  supabase: SupabaseClient<Database> = createClient()
) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) throw error
  return data
}

async function logout(
  supabase: SupabaseClient<Database> = createClient()
): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

async function getCurrentUser(
  supabase: SupabaseClient<Database> = createClient()
): Promise<AuthUser | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, birth_date, phone")
    .eq("id", user.id)
    .maybeSingle()

  if (error) throw error

  return {
    id: user.id,
    email: user.email ?? "",
    role: (profile?.role as UserRole | undefined) ?? "reader",
    birthDate: profile?.birth_date ?? null,
    phone: profile?.phone ?? null,
  }
}

export const authService = {
  register,
  login,
  logout,
  getCurrentUser,
}

export type { AuthUser, RegisterInput, LoginInput }
