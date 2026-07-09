import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { registerInfoResource } from "./info.js";
import { registerArticlesResources } from "./articles.js";
import { registerAuthorsResources } from "./authors.js";
import { registerCategoriesResource } from "./categories.js";
import { registerStatsResource } from "./stats.js";

// Mismo principio que tools/index.ts: cada área de Resources vive en su
// propio archivo y recibe la fábrica de contexto (createContext), no una
// instancia ya construida. Agregar un Resource nuevo es un archivo más y
// una línea aquí, sin tocar los demás.
function registerResources(
  server: McpServer,
  createContext: () => McpContext
): void {
  registerInfoResource(server, createContext);
  registerArticlesResources(server, createContext);
  registerAuthorsResources(server, createContext);
  registerCategoriesResource(server, createContext);
  registerStatsResource(server, createContext);
}

export { registerResources };
