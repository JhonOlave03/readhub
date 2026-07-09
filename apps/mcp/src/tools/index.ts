import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { registerListArticlesTool } from "./list-articles.js";
import { registerGetArticleTool } from "./get-article.js";
import { registerSearchArticlesTool } from "./search-articles.js";
import { registerSemanticSearchArticlesTool } from "./semantic-search-articles.js";
import { registerAskReadhubTool } from "./ask-readhub.js";
import { registerAnalyzeArticleSimilarityTool } from "./analyze-article-similarity.js";
import { registerFindRelatedArticlesTool } from "./find-related-articles.js";
import { registerExtractMainThemesTool } from "./extract-main-themes.js";
import { registerGenerateGlobalSummaryTool } from "./generate-global-summary.js";
import { registerBuildResearchContextTool } from "./build-research-context.js";

// Cada Tool vive en su propio archivo (mismo principio que packages/services:
// un archivo por responsabilidad) y recibe la fábrica de contexto
// (createContext), no una instancia ya construida — el cliente Supabase se
// construye recién cuando el cliente MCP invoca la Tool, no al arrancar el
// servidor (ver context.ts y server.ts). Añadir una Tool nueva es agregar
// un archivo más y una línea aquí, sin tocar las demás.
function registerTools(server: McpServer, createContext: () => McpContext): void {
  // Consulta de información (fase anterior)
  registerListArticlesTool(server, createContext);
  registerGetArticleTool(server, createContext);
  registerSearchArticlesTool(server, createContext);
  registerSemanticSearchArticlesTool(server, createContext);
  registerAskReadhubTool(server, createContext);

  // Análisis avanzado (esta fase): comparación múltiple, relaciones entre
  // documentos, extracción de temas, síntesis global y construcción de
  // contexto de investigación — todas sobre la misma infraestructura RAG.
  registerAnalyzeArticleSimilarityTool(server, createContext);
  registerFindRelatedArticlesTool(server, createContext);
  registerExtractMainThemesTool(server, createContext);
  registerGenerateGlobalSummaryTool(server, createContext);
  registerBuildResearchContextTool(server, createContext);
}

export { registerTools };
