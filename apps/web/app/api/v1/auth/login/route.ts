import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { authService } from "@readhub/services/auth.service"
import { apiError } from "@/lib/api-response"

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "El cuerpo de la solicitud debe ser JSON válido."
    )
  }

  const { email, password } = (body ?? {}) as Record<string, unknown>

  if (typeof email !== "string" || !email || typeof password !== "string" || !password) {
    return apiError(422, "VALIDATION_ERROR", "email y password son obligatorios.")
  }

  const supabase = await createClient()

  try {
    await authService.login({ email, password }, supabase)
  } catch {
    return apiError(
      401,
      "UNAUTHORIZED",
      "Correo electrónico o contraseña incorrectos."
    )
  }

  const user = await authService.getCurrentUser(supabase)
  if (!user) {
    return apiError(
      401,
      "UNAUTHORIZED",
      "Correo electrónico o contraseña incorrectos."
    )
  }

  return NextResponse.json({
    message: "Inicio de sesión exitoso.",
    user: { id: user.id, email: user.email, role: user.role },
  })
}
