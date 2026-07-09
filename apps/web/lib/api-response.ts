import { NextResponse } from "next/server"

// Formato uniforme de error para la API REST (Sección 7 del laboratorio:
// "Respuesta de Error"). Los cuerpos de éxito replican literalmente el
// ejemplo documentado para cada endpoint (no todos usan el mismo sobre).
type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL_ERROR"

function apiError(status: number, code: ApiErrorCode, message: string) {
  return NextResponse.json(
    { success: false, error: { code, message } },
    { status }
  )
}

export { apiError }
export type { ApiErrorCode }
