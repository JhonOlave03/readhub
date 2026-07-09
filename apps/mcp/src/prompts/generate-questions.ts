import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { getArticleDetail, toEmbeddedArticleResource } from "../shared/article.js";

const DEFAULT_COUNT = 5;
const MIN_COUNT = 1;
const MAX_COUNT = 10;

const argsSchema = {
  articleId: z.string().uuid().describe("id (UUID) del artículo sobre el que generar preguntas."),
  // Los argumentos de un Prompt MCP siempre llegan como string (a
  // diferencia de los de una Tool) — se valida/interpreta acá, no en Zod.
  count: z
    .string()
    .optional()
    .describe(`Cantidad de preguntas a generar (${MIN_COUNT}-${MAX_COUNT}, por defecto ${DEFAULT_COUNT}).`),
};

function parseCount(count: string | undefined): number {
  const parsed = count ? Number.parseInt(count, 10) : DEFAULT_COUNT;
  if (!Number.isFinite(parsed)) return DEFAULT_COUNT;
  return Math.min(Math.max(parsed, MIN_COUNT), MAX_COUNT);
}

function registerGenerateQuestionsPrompt(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerPrompt(
    "generate_questions",
    {
      title: "Generar preguntas",
      description:
        "Genera preguntas de comprensión sobre un artículo de ReadHub, a partir de su id.",
      argsSchema,
    },
    async ({ articleId, count }) => {
      const context = createContext();
      const article = await getArticleDetail(articleId, context);

      if (!article) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún artículo con id ${articleId}.`
        );
      }

      const questionCount = parseCount(count);

      return {
        description: `${questionCount} pregunta(s) sobre "${article.title}"`,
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
                `Genera ${questionCount} preguntas de comprensión sobre el artículo de arriba ` +
                `("${article.title}"), en español, que evalúen si alguien entendió sus ideas ` +
                "principales (no preguntas triviales de sí/no). Si la información disponible no " +
                "alcanza para generar preguntas con precisión, usa la tool " +
                `semantic_search_articles o el resource readhub://articles/${article.id} para ` +
                "consultar más detalle antes de responder.",
            },
          },
        ],
      };
    }
  );
}

export { registerGenerateQuestionsPrompt };
