import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createServer } from "./server.js";

// El transporte STDIO usa stdout exclusivamente para mensajes JSON-RPC del
// protocolo MCP: cualquier log de diagnóstico debe ir a stderr
// (console.error), nunca a stdout (console.log), o corrompe el canal.
async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[readhub-mcp] Servidor MCP listo (transporte stdio).");
}

main().catch((error: unknown) => {
  console.error("[readhub-mcp] No se pudo iniciar el servidor:", error);
  process.exit(1);
});
