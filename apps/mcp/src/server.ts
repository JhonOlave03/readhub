import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { createMcpContext } from "./context.js";
import { registerTools } from "./tools/index.js";
import { registerResources } from "./resources/index.js";
import { registerPrompts } from "./prompts/index.js";

const SERVER_NAME = "readhub-mcp";
const SERVER_VERSION = "0.0.1";

// Fábrica del servidor MCP de ReadHub. Separada de index.ts para que crear
// el servidor (esta función) esté desacoplado de conectarlo a un transporte
// concreto (index.ts) — mismo desacoplamiento que ya usa el resto del
// monorepo entre "construir algo" y "cómo se expone".
function createServer(): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  // Se pasa la fábrica de contexto (createMcpContext), no el resultado de
  // invocarla: el cliente Supabase se construye recién cuando el cliente
  // MCP invoca una Tool, no al arrancar el servidor — así el servidor
  // arranca correctamente incluso sin NEXT_PUBLIC_SUPABASE_URL/
  // SUPABASE_SERVICE_ROLE_KEY configuradas, y solo falla (de forma
  // controlada, dentro del handler de la Tool) si de verdad se invoca una
  // capacidad que necesita Supabase.
  registerTools(server, createMcpContext);
  registerResources(server, createMcpContext);
  registerPrompts(server, createMcpContext);

  return server;
}

export { createServer };
