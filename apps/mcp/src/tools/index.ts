import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { registerListArticlesTool } from "./list-articles.js";
import { registerGetArticleTool } from "./get-article.js";
import { registerSearchArticlesTool } from "./search-articles.js";
import { registerSemanticSearchArticlesTool } from "./semantic-search-articles.js";
import { registerAskReadhubTool } from "./ask-readhub.js";

// Cada Tool vive en su propio archivo (mismo principio que packages/services:
// un archivo por responsabilidad) y recibe la fábrica de contexto
// (createContext), no una instancia ya construida — el cliente Supabase se
// construye recién cuando el cliente MCP invoca la Tool, no al arrancar el
// servidor (ver context.ts y server.ts). Añadir una Tool nueva es agregar
// un archivo más y una línea aquí, sin tocar las demás.
function registerTools(server: McpServer, createContext: () => McpContext): void {
  registerListArticlesTool(server, createContext);
  registerGetArticleTool(server, createContext);
  registerSearchArticlesTool(server, createContext);
  registerSemanticSearchArticlesTool(server, createContext);
  registerAskReadhubTool(server, createContext);
}

export { registerTools };
