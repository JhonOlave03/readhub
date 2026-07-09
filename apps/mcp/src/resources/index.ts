import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";

// Punto de extensión reservado para las Resources de ReadHub (p. ej. exponer
// artículos publicados como recursos direccionables por URI). Deliberadamente
// sin implementación en esta fase — misma firma que registerTools (recibe la
// fábrica de contexto) para que quede lista sin necesidad de retocarla
// cuando se implemente.
function registerResources(
  _server: McpServer,
  _createContext: () => McpContext
): void {}

export { registerResources };
