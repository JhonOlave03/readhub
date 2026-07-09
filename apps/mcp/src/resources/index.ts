import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Punto de extensión reservado para las Resources de ReadHub (p. ej. exponer
// artículos publicados como recursos direccionables por URI). Deliberadamente
// sin implementación en esta fase — ver server.ts, que ya llama a esta
// función en el orden de inicialización.
function registerResources(_server: McpServer): void {}

export { registerResources };
