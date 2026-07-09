import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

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

  // Sin Tools/Resources/Prompts registradas todavía: cada función es un
  // no-op reservado para una fase posterior (ver src/{tools,resources,prompts}).
  registerTools(server);
  registerResources(server);
  registerPrompts(server);

  return server;
}

export { createServer };
