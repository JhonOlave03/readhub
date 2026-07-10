import path from "node:path"
import { fileURLToPath } from "node:url"

// Compartido por cada vitest.config.ts del monorepo (apps/web,
// packages/services, packages/ai, packages/shared). Cada paquete interno
// exporta su código fuente TypeScript sin build propio (ver
// "exports": { "./*": "./src/*.ts" } en packages/*/package.json), así que
// Vite/Vitest no puede resolverlos como si fueran dependencias compiladas
// normales de node_modules. Se mapean por alias directamente a su carpeta
// src/ para que el mismo transform de esbuild que procesa el código de la
// app procese también estos imports.
const repoRoot = path.dirname(fileURLToPath(import.meta.url))

const readhubPackageAliases = (
  ["types", "config", "database", "ai", "services", "shared"] as const
).map((name) => ({
  find: `@readhub/${name}`,
  replacement: path.join(repoRoot, "packages", name, "src"),
}))

export { readhubPackageAliases }
