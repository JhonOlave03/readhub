import { defineConfig } from "vitest/config"
import { readhubPackageAliases } from "../../vitest.shared"

export default defineConfig({
  resolve: {
    alias: readhubPackageAliases,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
})
