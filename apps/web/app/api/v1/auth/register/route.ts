import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { authService } from "@readhub/services/auth.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"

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

  const { email, birth_date, phone, password } = (body ?? {}) as Record<
    string,
    unknown
  >

  if (
    typeof email !== "string" ||
    !email ||
    typeof birth_date !== "string" ||
    !birth_date ||
    typeof phone !== "string" ||
    !phone ||
    typeof password !== "string" ||
    !password
  ) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "email, birth_date, phone y password son obligatorios."
    )
  }

  const supabase = await createClient()

  try {
    await authService.register(
      { email, password, birthDate: birth_date, phone },
      supabase
    )
  } catch (err) {
    const message = getErrorMessage(err)
    if (message.toLowerCase().includes("already registered")) {
      return apiError(
        409,
        "CONFLICT",
        "El correo electrónico ya se encuentra registrado."
      )
    }
    return apiError(422, "VALIDATION_ERROR", message)
  }

  return NextResponse.json(
    { message: "Usuario registrado correctamente." },
    { status: 201 }
  )
}
