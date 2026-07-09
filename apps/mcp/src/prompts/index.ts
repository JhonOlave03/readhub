import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";

// Punto de extensión reservado para los Prompts de ReadHub (plantillas de
// conversación reutilizables, p. ej. para el flujo RAG). Deliberadamente sin
// implementación en esta fase — misma firma que registerTools (recibe la
// fábrica de contexto) para que quede lista sin necesidad de retocarla
// cuando se implemente.
function registerPrompts(
  _server: McpServer,
  _createContext: () => McpContext
): void {}

export { registerPrompts };
