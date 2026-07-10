import { defineConfig } from "vitest/config"
import { readhubPackageAliases } from "../../vitest.shared"

export default defineConfig({
  resolve: {
    alias: readhubPackageAliases,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    server: {
      deps: {
        // mammoth/unpdf tienen dependencias nativas/opcionales que no deben
        // analizarse estáticamente (mismo motivo por el que
        // apps/web/next.config.ts las lista en serverExternalPackages).
        external: ["mammoth", "unpdf"],
      },
    },
  },
})
