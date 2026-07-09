import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createServer } from "./server.js";
import { createMcpContext } from "./context.js";

// El transporte STDIO usa stdout exclusivamente para mensajes JSON-RPC del
// protocolo MCP: cualquier log de diagnóstico debe ir a stderr
// (console.error), nunca a stdout (console.log), o corrompe el canal.
async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Prueba en tiempo de ejecución (no solo de compilación) de que los
  // paquetes compartidos del monorepo (@readhub/services, @readhub/database,
  // @readhub/shared, @readhub/types) se importan y empaquetan
  // correctamente. Deliberadamente NO se invoca createMcpContext(): hacerlo
  // construiría un cliente Supabase real (requiere
  // NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY, todavía sin
  // configurar para esta app) — las Tools de una fase futura sí la
  // invocarán bajo demanda.
  console.error(
    `[readhub-mcp] Servidor MCP listo (transporte stdio). Contexto compartido disponible: ${typeof createMcpContext === "function"}.`
  );
}

main().catch((error: unknown) => {
  console.error("[readhub-mcp] No se pudo iniciar el servidor:", error);
  process.exit(1);
});
