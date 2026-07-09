import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createServer } from "./server.js";

// El transporte STDIO usa stdout EXCLUSIVAMENTE para mensajes JSON-RPC del
// protocolo MCP: cualquier otra escritura ahí corrompe el canal. Verificado
// en un test real contra Supabase/Hugging Face: @huggingface/inference (usada
// transitivamente por @readhub/ai/embeddings, vía las Tools que hacen
// búsqueda semántica/chat) escribe líneas informativas ("Defaulting to
// 'auto'...") directo a stdout con console.log — no algo que este proyecto
// controle. Se redirige console.log/info/debug a stderr para todo el
// proceso, antes de conectar el transporte, como defensa general contra
// esta clase de problema en cualquier dependencia (no solo este caso
// puntual) — práctica recomendada para servidores MCP sobre stdio.
console.log = console.error;
console.info = console.error;
console.debug = console.error;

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
