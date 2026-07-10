import { describe, expect, it } from "vitest"

import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  validateArticleUpload,
  type ArticleUploadInput,
} from "./article"

function validInput(overrides: Partial<ArticleUploadInput> = {}): ArticleUploadInput {
  return {
    title: "Un título válido",
    documentFile: { name: "documento.pdf", size: 1024, type: "application/pdf" },
    coverImage: { name: "portada.png", size: 1024, type: "image/png" },
    ...overrides,
  }
}

describe("validateArticleUpload", () => {
  it("no devuelve errores para una entrada completamente válida", () => {
    expect(validateArticleUpload(validInput())).toEqual({})
  })

  describe("title", () => {
    it("rechaza un título vacío", () => {
      const errors = validateArticleUpload(validInput({ title: "" }))
      expect(errors.title).toBe("El título no puede estar vacío.")
    })

    it("rechaza un título compuesto solo por espacios", () => {
      const errors = validateArticleUpload(validInput({ title: "   " }))
      expect(errors.title).toBe("El título no puede estar vacío.")
    })
  })

  describe("documentFile", () => {
    it("rechaza cuando no se seleccionó ningún documento", () => {
      const errors = validateArticleUpload(validInput({ documentFile: null }))
      expect(errors.documentFile).toBe("Debe seleccionarse un documento válido.")
    })

    it("acepta cada extensión permitida (sin distinguir mayúsculas/minúsculas)", () => {
      for (const extension of ALLOWED_DOCUMENT_EXTENSIONS) {
        const errors = validateArticleUpload(
          validInput({
            documentFile: { name: `documento.${extension.toUpperCase()}`, size: 100, type: "" },
          })
        )
        expect(errors.documentFile).toBeUndefined()
      }
    })

    it("rechaza una extensión no permitida", () => {
      const errors = validateArticleUpload(
        validInput({ documentFile: { name: "documento.exe", size: 100, type: "" } })
      )
      expect(errors.documentFile).toBe("El documento debe tener formato TXT, DOCX o PDF.")
    })

    it("rechaza un archivo sin extensión (nombre sin punto)", () => {
      const errors = validateArticleUpload(
        validInput({ documentFile: { name: "documento", size: 100, type: "" } })
      )
      expect(errors.documentFile).toBe("El documento debe tener formato TXT, DOCX o PDF.")
    })

    it("acepta un documento exactamente en el límite de tamaño", () => {
      const errors = validateArticleUpload(
        validInput({
          documentFile: { name: "documento.pdf", size: MAX_DOCUMENT_SIZE_BYTES, type: "" },
        })
      )
      expect(errors.documentFile).toBeUndefined()
    })

    it("rechaza un documento que supera el límite de tamaño en 1 byte", () => {
      const errors = validateArticleUpload(
        validInput({
          documentFile: { name: "documento.pdf", size: MAX_DOCUMENT_SIZE_BYTES + 1, type: "" },
        })
      )
      expect(errors.documentFile).toBe("El documento no puede superar los 10 MB.")
    })

    it("usa la última extensión cuando el nombre tiene varios puntos", () => {
      const errors = validateArticleUpload(
        validInput({ documentFile: { name: "archivo.final.pdf", size: 100, type: "" } })
      )
      expect(errors.documentFile).toBeUndefined()
    })
  })

  describe("coverImage", () => {
    it("rechaza cuando no se seleccionó ninguna imagen", () => {
      const errors = validateArticleUpload(validInput({ coverImage: null }))
      expect(errors.coverImage).toBe("Debe seleccionarse una imagen válida.")
    })

    it("rechaza un archivo cuyo tipo MIME no empieza con image/", () => {
      const errors = validateArticleUpload(
        validInput({ coverImage: { name: "portada.pdf", size: 100, type: "application/pdf" } })
      )
      expect(errors.coverImage).toBe("Debe seleccionarse una imagen válida.")
    })

    it("acepta una imagen exactamente en el límite de tamaño", () => {
      const errors = validateArticleUpload(
        validInput({ coverImage: { name: "portada.png", size: MAX_IMAGE_SIZE_BYTES, type: "image/png" } })
      )
      expect(errors.coverImage).toBeUndefined()
    })

    it("rechaza una imagen que supera el límite de tamaño en 1 byte", () => {
      const errors = validateArticleUpload(
        validInput({
          coverImage: { name: "portada.png", size: MAX_IMAGE_SIZE_BYTES + 1, type: "image/png" },
        })
      )
      expect(errors.coverImage).toBe("La imagen no puede superar los 5 MB.")
    })
  })

  it("acumula los tres errores a la vez cuando todos los campos son inválidos", () => {
    const errors = validateArticleUpload({
      title: "",
      documentFile: null,
      coverImage: null,
    })

    expect(errors).toEqual({
      title: "El título no puede estar vacío.",
      documentFile: "Debe seleccionarse un documento válido.",
      coverImage: "Debe seleccionarse una imagen válida.",
    })
  })
})
