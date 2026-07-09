import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";

const inputSchema = {
  id: z.string().uuid().describe("id (UUID) del artículo a consultar."),
};

const outputSchema = {
  id: z.string().uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  author: z.string(),
  publishedAt: z.string(),
  isPublic: z.boolean(),
  views: z.number().int(),
  likes: z.number().int(),
};

// Reutiliza articleService.{getArticleById,getAuthorDisplayName,
// getViewsCount,getLikesCount} — la misma composición que ya arma
// apps/web/app/api/v1/articles/[id]/route.ts para el detalle de un
// artículo. Deliberadamente NO llama a registerView: esta Tool es de solo
// lectura para un cliente MCP, no la apertura real del artículo por un
// usuario — no debe tener el efecto secundario de contar una visualización
// cada vez que un LLM la invoca para razonar.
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
        const article = await context.services.article.getArticleById(
          id,
          context.supabase
        );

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

        const [author, views, likes] = await Promise.all([
          context.services.article.getAuthorDisplayName(
            article.author_id,
            context.supabase
          ),
          context.services.article.getViewsCount(article.id, context.supabase),
          context.services.article.getLikesCount(article.id, context.supabase),
        ]);

        const result = {
          id: article.id,
          title: article.title,
          summary: article.summary,
          author,
          publishedAt: article.created_at,
          isPublic: article.is_public,
          views,
          likes,
        };

        return {
          content: [
            {
              type: "text" as const,
              text:
                `${result.title} — por ${result.author} ` +
                `(${result.views} vistas, ${result.likes} me gusta)` +
                (result.summary ? `\n\n${result.summary}` : ""),
            },
          ],
          structuredContent: result,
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
