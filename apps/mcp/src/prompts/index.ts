import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { registerSummarizeArticlePrompt } from "./summarize-article.js";
import { registerExplainArticlePrompt } from "./explain-article.js";
import { registerCompareArticlesPrompt } from "./compare-articles.js";
import { registerGenerateQuestionsPrompt } from "./generate-questions.js";
import { registerExtractKeyConceptsPrompt } from "./extract-key-concepts.js";

// Mismo principio que tools/index.ts y resources/index.ts: cada Prompt vive
// en su propio archivo y recibe la fábrica de contexto (createContext), no
// una instancia ya construida. Agregar un Prompt nuevo es un archivo más y
// una línea aquí, sin tocar los demás.
function registerPrompts(
  server: McpServer,
  createContext: () => McpContext
): void {
  registerSummarizeArticlePrompt(server, createContext);
  registerExplainArticlePrompt(server, createContext);
  registerCompareArticlesPrompt(server, createContext);
  registerGenerateQuestionsPrompt(server, createContext);
  registerExtractKeyConceptsPrompt(server, createContext);
}

export { registerPrompts };
