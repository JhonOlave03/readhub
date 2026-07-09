import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { authService } from "@readhub/services/auth.service"
import { apiError } from "@/lib/api-response"

export async function GET() {
  const supabase = await createClient()
  const user = await authService.getCurrentUser(supabase)

  if (!user) {
    return apiError(401, "UNAUTHORIZED", "No hay una sesión activa.")
  }

  return NextResponse.json({ id: user.id, email: user.email, role: user.role })
}
