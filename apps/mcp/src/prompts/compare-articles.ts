import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { getArticleDetail, toEmbeddedArticleResource } from "../shared/article.js";

const argsSchema = {
  articleIdA: z.string().uuid().describe("id (UUID) del primer artículo a comparar."),
  articleIdB: z.string().uuid().describe("id (UUID) del segundo artículo a comparar."),
};

function registerCompareArticlesPrompt(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerPrompt(
    "compare_articles",
    {
      title: "Comparar artículos",
      description: "Compara y contrasta dos artículos de ReadHub a partir de sus ids.",
      argsSchema,
    },
    async ({ articleIdA, articleIdB }) => {
      const context = createContext();
      // Misma composición (getArticleDetail) que summarize_article/
      // explain_article, llamada dos veces — no una función nueva para
      // "comparar" en el shared layer, la lógica de comparar es del modelo.
      const [articleA, articleB] = await Promise.all([
        getArticleDetail(articleIdA, context),
        getArticleDetail(articleIdB, context),
      ]);

      const missing = [
        !articleA ? articleIdA : null,
        !articleB ? articleIdB : null,
      ].filter((id): id is string => id !== null);

      if (missing.length > 0) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún artículo con id ${missing.join(" ni ")}.`
        );
      }

      return {
        description: `Comparación entre "${articleA!.title}" y "${articleB!.title}"`,
        messages: [
          {
            role: "user" as const,
            content: toEmbeddedArticleResource(articleA!),
          },
          {
            role: "user" as const,
            content: toEmbeddedArticleResource(articleB!),
          },
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Compara y contrasta los dos artículos de arriba ("${articleA!.title}" y ` +
                `"${articleB!.title}"): qué tienen en común, en qué difieren, y para qué lector ` +
                "sería más útil cada uno. Si la información disponible no alcanza para comparar " +
                "con precisión, usa la tool semantic_search_articles o los resources " +
                `readhub://articles/${articleA!.id} y readhub://articles/${articleB!.id} para ` +
                "consultar más detalle antes de responder.",
            },
          },
        ],
      };
    }
  );
}

export { registerCompareArticlesPrompt };
