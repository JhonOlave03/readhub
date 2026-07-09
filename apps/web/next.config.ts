import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Monorepo: fija la raíz de rastreo de archivos a la raíz del repo
  // (dos niveles arriba de apps/web) para que Next.js no intente inferirla
  // a partir de otro lockfile que pueda existir más arriba en el
  // filesystem del usuario (fuera de este proyecto).
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // Paquetes internos del monorepo (packages/*): se distribuyen como
  // TypeScript fuente sin build propio, así que Next.js debe compilarlos
  // igual que al código de esta app (mismo mecanismo que ya usa para
  // cualquier archivo .ts/.tsx local).
  transpilePackages: [
    "@readhub/types",
    "@readhub/config",
    "@readhub/database",
    "@readhub/ai",
    "@readhub/services",
    "@readhub/shared",
  ],
  // mammoth/unpdf (lib/ai/document-extraction.ts, usadas por
  // services/embedding.service.ts) son paquetes exclusivos de servidor con
  // dependencias nativas/opcionales (p. ej. @napi-rs/canvas de unpdf, no
  // usada por extractText pero presente en su grafo de módulos). Se marcan
  // como externas para que el bundler de servidor no intente
  // empaquetarlas/analizarlas estáticamente, evitando fallos de build por
  // binarios nativos que no aplican a esta ruta de código.
  serverExternalPackages: ["mammoth", "unpdf"],
};

export default nextConfig;
