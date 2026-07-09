import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Punto de extensión reservado para los Prompts de ReadHub (plantillas de
// conversación reutilizables, p. ej. para el flujo RAG). Deliberadamente sin
// implementación en esta fase — ver server.ts, que ya llama a esta función
// en el orden de inicialización.
function registerPrompts(_server: McpServer): void {}

export { registerPrompts };
