import { describe, expect, it } from "vitest"

import { apiError, type ApiErrorCode } from "./api-response"

describe("apiError", () => {
  it("construye una respuesta JSON con el status, código y mensaje dados", async () => {
    const response = apiError(404, "NOT_FOUND", "Artículo no encontrado.")

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Artículo no encontrado." },
    })
  })

  const cases: Array<[ApiErrorCode, number]> = [
    ["VALIDATION_ERROR", 400],
    ["UNAUTHORIZED", 401],
    ["FORBIDDEN", 403],
    ["NOT_FOUND", 404],
    ["CONFLICT", 409],
    ["INTERNAL_ERROR", 500],
  ]

  it.each(cases)("propaga el status correcto para el código %s", async (code, status) => {
    const response = apiError(status, code, "mensaje")

    expect(response.status).toBe(status)
    const body = await response.json()
    expect(body).toEqual({ success: false, error: { code, message: "mensaje" } })
  })
})
