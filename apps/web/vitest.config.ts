import path from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import { readhubPackageAliases } from "../../vitest.shared"

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // Debe coincidir con el "@/*": ["./*"] de apps/web/tsconfig.json.
      { find: "@", replacement: path.resolve(__dirname, ".") },
      ...readhubPackageAliases,
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", "e2e/**"],
  },
})
