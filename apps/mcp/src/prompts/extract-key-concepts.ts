import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { getArticleDetail, toEmbeddedArticleResource } from "../shared/article.js";

const argsSchema = {
  articleId: z
    .string()
    .uuid()
    .describe("id (UUID) del artículo del que extraer los conceptos clave."),
};

function registerExtractKeyConceptsPrompt(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerPrompt(
    "extract_key_concepts",
    {
      title: "Extraer conceptos clave",
      description:
        "Extrae los conceptos y términos clave de un artículo de ReadHub, a partir de su id.",
      argsSchema,
    },
    async ({ articleId }) => {
      const context = createContext();
      const article = await getArticleDetail(articleId, context);

      if (!article) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún artículo con id ${articleId}.`
        );
      }

      return {
        description: `Conceptos clave de "${article.title}"`,
        messages: [
          {
            role: "user" as const,
            content: toEmbeddedArticleResource(article),
          },
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Extrae los conceptos y términos clave del artículo de arriba ("${article.title}"), ` +
                "en español, como una lista con una definición breve de una línea para cada uno. " +
                "Si la información disponible no alcanza para identificarlos con precisión, usa la " +
                `tool semantic_search_articles o el resource readhub://articles/${article.id} para ` +
                "consultar más detalle antes de responder.",
            },
          },
        ],
      };
    }
  );
}

export { registerExtractKeyConceptsPrompt };
