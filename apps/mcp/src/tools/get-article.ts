import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { articleDetailSchema, getArticleDetail } from "../shared/article.js";

const inputSchema = {
  id: z.string().uuid().describe("id (UUID) del artículo a consultar."),
};

// Misma forma de salida que el Resource readhub://articles/{id} — ambos
// llaman a getArticleDetail (src/shared/article.ts), así que reutilizan
// también el mismo schema en vez de declararlo dos veces.
const outputSchema = articleDetailSchema.shape;

// Reutiliza getArticleDetail (src/shared/article.ts), que a su vez reutiliza
// articleService.{getArticleById,getAuthorDisplayName,getViewsCount,
// getLikesCount} — la misma composición que ya arma
// apps/web/app/api/v1/articles/[id]/route.ts para el detalle de un
// artículo. Deliberadamente NO cuenta una visualización: esta Tool es de
// solo lectura para un cliente MCP, no la apertura real del artículo por un
// usuario.
function registerGetArticleTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "get_article",
    {
      title: "Obtener artículo por ID",
      description:
        "Devuelve los metadatos de un artículo de ReadHub (título, resumen, autor, vistas, " +
        "me gusta) a partir de su id.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      const context = createContext();

      try {
        const article = await getArticleDetail(id, context);

        if (!article) {
          return {
            content: [
              {
                type: "text" as const,
                text: `No existe ningún artículo con id ${id}.`,
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text:
                `${article.title} — por ${article.author} ` +
                `(${article.views} vistas, ${article.likes} me gusta)` +
                (article.summary ? `\n\n${article.summary}` : ""),
            },
          ],
          structuredContent: article,
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo obtener el artículo: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerGetArticleTool };
