import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { getArticleDetail } from "../shared/article.js";

const DEFAULT_TOP_K = 5;
const MAX_TOP_K = 15;

const inputSchema = {
  articleId: z
    .string()
    .uuid()
    .describe("id (UUID) del artículo a partir del cual buscar relacionados."),
  topK: z
    .number()
    .int()
    .positive()
    .max(MAX_TOP_K)
    .optional()
    .describe(`Cantidad máxima de artículos relacionados a devolver (por defecto ${DEFAULT_TOP_K}).`),
};

const relatedArticleSchema = z.object({
  articleId: z.string().uuid(),
  title: z.string(),
  similarity: z.number(),
});

const outputSchema = {
  articleId: z.string().uuid(),
  title: z.string(),
  related: z.array(relatedArticleSchema),
};

// "Identificar relaciones entre documentos": a diferencia de
// semantic_search_articles (consulta en lenguaje natural elegida por quien
// pregunta) o analyze_article_similarity (conjunto cerrado elegido por
// quien pregunta), esta Tool parte de UN artículo y busca en TODO el
// corpus qué más se le relaciona — "más como esto". Reutiliza
// vectorSearchService.searchArticles con el propio título del artículo
// como consulta (mismo mecanismo que getArticleContent/
// computeSimilarityMatrix), filtrando el propio artículo de los resultados.
function registerFindRelatedArticlesTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "find_related_articles",
    {
      title: "Encontrar artículos relacionados",
      description:
        "Dado un artículo de ReadHub, encuentra otros artículos del corpus semánticamente " +
        "relacionados con él (\"más como este\"), usando la infraestructura de embeddings ya " +
        "existente.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ articleId, topK }) => {
      const context = createContext();

      try {
        const article = await getArticleDetail(articleId, context);
        if (!article) {
          return {
            content: [
              {
                type: "text" as const,
                text: `No existe ningún artículo con id ${articleId}.`,
              },
            ],
            isError: true,
          };
        }

        const limit = topK ?? DEFAULT_TOP_K;
        const matches = await context.services.vectorSearch.searchArticles(
          article.title,
          { topK: limit + 1, similarityThreshold: -1 },
          context.supabase
        );

        const related = matches
          .filter((match) => match.articleId !== articleId)
          .slice(0, limit)
          .map((match) => ({
            articleId: match.articleId,
            title: match.article.title,
            similarity: match.similarity,
          }));

        return {
          content: [
            {
              type: "text" as const,
              text: related.length
                ? `Artículos relacionados con "${article.title}":\n${related
                    .map((r) => `- [${r.similarity.toFixed(3)}] ${r.title} (${r.articleId})`)
                    .join("\n")}`
                : `No se encontraron artículos relacionados con "${article.title}" ` +
                  "(¿el corpus indexado es muy pequeño, o el artículo no está indexado?).",
            },
          ],
          structuredContent: { articleId, title: article.title, related },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo buscar artículos relacionados: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerFindRelatedArticlesTool };
