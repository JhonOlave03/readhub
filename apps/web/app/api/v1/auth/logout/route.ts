import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { authService } from "@readhub/services/auth.service"
import { apiError } from "@/lib/api-response"
import { getErrorMessage } from "@/lib/utils"

export async function POST() {
  const supabase = await createClient()

  try {
    await authService.logout(supabase)
  } catch (err) {
    return apiError(500, "INTERNAL_ERROR", getErrorMessage(err))
  }

  return NextResponse.json({ message: "Sesión cerrada correctamente." })
}
