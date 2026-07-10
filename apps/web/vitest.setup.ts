import { afterEach } from "vitest"
import { cleanup } from "@testing-library/react"
import "@testing-library/jest-dom/vitest"

// Sin `test.globals` habilitado (los tests importan explícitamente desde
// "vitest"), Testing Library no detecta un `afterEach` global y no
// desmonta automáticamente entre tests.
afterEach(() => {
  cleanup()
})
