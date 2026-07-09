import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Punto de extensión reservado para las Tools de ReadHub (p. ej. búsqueda de
// artículos, publicación) sobre @readhub/services y @readhub/database.
// Deliberadamente sin implementación en esta fase — ver server.ts, que ya
// llama a esta función en el orden de inicialización.
function registerTools(_server: McpServer): void {}

export { registerTools };
