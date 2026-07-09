import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { articleSummarySchema, toArticleSummary } from "../shared/article.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const inputSchema = {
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

// Reutiliza articleService.listPublicArticles tal cual — sin lógica de
// negocio propia, solo el límite defensivo de tamaño de resultado (una
// decisión de la Tool, no del servicio).
function registerListArticlesTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "list_articles",
    {
      title: "Listar artículos",
      description:
        "Lista los artículos públicos publicados en ReadHub, del más reciente al más antiguo.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit }) => {
      const context = createContext();

      try {
        const rows = await context.services.article.listPublicArticles(
          context.supabase
        );
        const limited = rows.slice(0, limit ?? DEFAULT_LIMIT);
        const articles = await Promise.all(
          limited.map((article) => toArticleSummary(article, context))
        );

        return {
          content: [
            {
              type: "text" as const,
              text: articles.length
                ? `${articles.length} artículo(s):\n${articles
                    .map((a) => `- [${a.id}] ${a.title} — ${a.author}`)
                    .join("\n")}`
                : "No hay artículos publicados todavía.",
            },
          ],
          structuredContent: { articles },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo listar los artículos: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerListArticlesTool };
