import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { articleSummarySchema, toArticleSummary } from "../shared/article.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const inputSchema = {
  query: z
    .string()
    .min(1)
    .describe("Texto a buscar en el título o el resumen de los artículos."),
  limit: z
    .number()
    .int()
    .positive()
    .max(MAX_LIMIT)
    .optional()
    .describe(
      `Cantidad máxima de artículos a devolver (por defecto ${DEFAULT_LIMIT}, máximo ${MAX_LIMIT}).`
    ),
};

const outputSchema = {
  articles: z.array(articleSummarySchema),
};

// No existe (ni se agrega aquí) un servicio de búsqueda por texto: esta
// Tool filtra en memoria sobre articleService.listPublicArticles (ya
// existente), sin ejecutar ninguna consulta nueva ni reimplementar nada.
// Es coincidencia literal de substring, sin relevancia ni sinónimos — para
// eso está semantic_search_articles, que sí usa la infraestructura de
// embeddings.
function registerSearchArticlesTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "search_articles",
    {
      title: "Buscar artículos por texto",
      description:
        "Busca artículos públicos de ReadHub cuyo título o resumen contiene el texto indicado " +
        "(coincidencia literal). Para búsqueda por significado/relevancia semántica usa " +
        "semantic_search_articles en su lugar.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, limit }) => {
      const context = createContext();

      try {
        const rows = await context.services.article.listPublicArticles(
          context.supabase
        );
        const needle = query.trim().toLowerCase();
        const matches = rows.filter(
          (article) =>
            article.title.toLowerCase().includes(needle) ||
            (article.summary ?? "").toLowerCase().includes(needle)
        );
        const limited = matches.slice(0, limit ?? DEFAULT_LIMIT);
        const articles = await Promise.all(
          limited.map((article) => toArticleSummary(article, context))
        );

        return {
          content: [
            {
              type: "text" as const,
              text: articles.length
                ? `${articles.length} resultado(s) para "${query}":\n${articles
                    .map((a) => `- [${a.id}] ${a.title} — ${a.author}`)
                    .join("\n")}`
                : `Sin resultados para "${query}".`,
            },
          ],
          structuredContent: { articles },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo buscar artículos: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerSearchArticlesTool };
