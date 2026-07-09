import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { getArticleDetail, toEmbeddedArticleResource } from "../shared/article.js";

const argsSchema = {
  articleId: z.string().uuid().describe("id (UUID) del artículo a explicar."),
  audience: z
    .string()
    .optional()
    .describe(
      'Público objetivo de la explicación (p. ej. "principiante", "experto"). Por defecto: público general.'
    ),
};

const DEFAULT_AUDIENCE = "una persona sin conocimiento previo del tema";

function registerExplainArticlePrompt(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerPrompt(
    "explain_article",
    {
      title: "Explicar artículo",
      description:
        "Explica el contenido de un artículo de ReadHub de forma didáctica, opcionalmente " +
        "adaptada a un público específico.",
      argsSchema,
    },
    async ({ articleId, audience }) => {
      const context = createContext();
      const article = await getArticleDetail(articleId, context);

      if (!article) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún artículo con id ${articleId}.`
        );
      }

      const targetAudience = audience?.trim() || DEFAULT_AUDIENCE;

      return {
        description: `Explicación de "${article.title}" para ${targetAudience}`,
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
                `Explica el artículo de arriba ("${article.title}") pensando en ${targetAudience}. ` +
                "Usa un lenguaje claro, evita jerga innecesaria y, si algún término técnico es " +
                "imprescindible, defínelo brevemente. Si la información disponible no alcanza para " +
                `explicarlo con precisión, usa la tool semantic_search_articles o el resource ` +
                `readhub://articles/${article.id} para consultar más detalle antes de responder.`,
            },
          },
        ],
      };
    }
  );
}

export { registerExplainArticlePrompt };
