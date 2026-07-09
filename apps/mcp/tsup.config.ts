import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node18",
  outDir: "dist",
  clean: true,
  // Los paquetes @readhub/* del monorepo se distribuyen como TypeScript
  // fuente sin build propio (mismo motivo por el que apps/web los declara en
  // transpilePackages: solo existía un consumidor Next.js hasta ahora). Node
  // no puede ejecutar ese .ts directamente, así que aquí sí hay que
  // empaquetarlos explícitamente. El resto de dependencias (SDK de MCP,
  // Supabase) son paquetes npm reales publicados como JS — quedan fuera del
  // bundle, comportamiento por defecto de tsup para "dependencies".
  noExternal: [/^@readhub\//],
  // mammoth/unpdf (usadas transitivamente por @readhub/ai/document-extraction
  // -> @readhub/services/embedding.service, forzado a bundlearse arriba)
  // deben quedar externas: mammoth hace `require("fs")` en un patrón CJS que
  // esbuild no puede empaquetar en salida ESM ("Dynamic require of 'fs' is
  // not supported", verificado en un build real). Mismo tratamiento — y
  // misma justificación — que `serverExternalPackages` en
  // apps/web/next.config.ts.
  external: ["mammoth", "unpdf"],
});
