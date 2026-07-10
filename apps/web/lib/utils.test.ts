import { describe, expect, it } from "vitest"

import { cn, formatDate, getErrorMessage, getInitials } from "./utils"

describe("cn", () => {
  it("une varias clases en un solo string", () => {
    expect(cn("a", "b")).toBe("a b")
  })

  it("ignora valores falsy (condicionales)", () => {
    const active = false
    expect(cn("base", active && "activo")).toBe("base")
  })

  it("resuelve clases de Tailwind en conflicto quedándose con la última", () => {
    expect(cn("p-2", "p-4")).toBe("p-4")
  })
})

describe("getErrorMessage", () => {
  it("extrae el mensaje de una instancia de Error", () => {
    expect(getErrorMessage(new Error("algo falló"))).toBe("algo falló")
  })

  it("devuelve el string tal cual si el error ya es un string", () => {
    expect(getErrorMessage("mensaje plano")).toBe("mensaje plano")
  })

  it("usa un mensaje genérico para cualquier otro tipo de valor", () => {
    expect(getErrorMessage(undefined)).toBe("Ha ocurrido un error inesperado.")
    expect(getErrorMessage(null)).toBe("Ha ocurrido un error inesperado.")
    expect(getErrorMessage(42)).toBe("Ha ocurrido un error inesperado.")
    expect(getErrorMessage({ message: "no es un Error real" })).toBe(
      "Ha ocurrido un error inesperado."
    )
  })
})

describe("getInitials", () => {
  it("toma la primera letra de las dos primeras palabras", () => {
    expect(getInitials("Juan Pérez")).toBe("JP")
  })

  it("usa una sola letra cuando solo hay una palabra", () => {
    expect(getInitials("Juan")).toBe("J")
  })

  it("ignora palabras más allá de la segunda", () => {
    expect(getInitials("Juan Carlos Pérez")).toBe("JC")
  })

  it("ignora espacios repetidos entre palabras", () => {
    expect(getInitials("Juan   Pérez")).toBe("JP")
  })

  it("devuelve un string vacío para una entrada vacía", () => {
    expect(getInitials("")).toBe("")
  })
})

describe("formatDate", () => {
  it("devuelve el valor original si la fecha no es válida", () => {
    expect(formatDate("no-es-una-fecha")).toBe("no-es-una-fecha")
  })

  it("formatea una fecha válida usando las opciones dadas", () => {
    expect(formatDate("2026-07-10T12:00:00Z", { year: "numeric" })).toBe("2026")
  })

  it("con las opciones por defecto, produce un texto distinto del ISO crudo", () => {
    const result = formatDate("2026-07-10T12:00:00Z")
    expect(result).not.toBe("2026-07-10T12:00:00Z")
    expect(result).toContain("2026")
  })
})
