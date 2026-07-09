import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { getArticleDetail, toEmbeddedArticleResource } from "../shared/article.js";

const argsSchema = {
  articleId: z.string().uuid().describe("id (UUID) del artículo a resumir."),
};

// Reutiliza getArticleDetail (src/shared/article.ts) — el mismo dato que ya
// exponen la Tool get_article y el Resource readhub://articles/{id} — y lo
// embebe como contenido `resource` del mensaje. No intenta obtener el texto
// completo del documento (no existe un servicio para eso fuera de la
// indexación de embeddings): si el resumen ya disponible no alcanza, la
// instrucción le pide al modelo usar semantic_search_articles, que sí
// reutiliza la infraestructura RAG existente para profundizar.
function registerSummarizeArticlePrompt(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerPrompt(
    "summarize_article",
    {
      title: "Resumir artículo",
      description: "Genera un resumen breve de un artículo de ReadHub a partir de su id.",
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
        description: `Resumen de "${article.title}"`,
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
                `Resume el artículo de arriba ("${article.title}") en un máximo de 5 puntos ` +
                "clave, en español y con un lenguaje claro. Si la información disponible no " +
                "alcanza para cubrir el contenido con precisión, usa la tool " +
                `semantic_search_articles o el resource readhub://articles/${article.id} para ` +
                "consultar más detalle antes de responder.",
            },
          },
        ],
      };
    }
  );
}

export { registerSummarizeArticlePrompt };
