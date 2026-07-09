import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";

const inputSchema = {
  query: z.string().min(1).describe("Consulta en lenguaje natural."),
  topK: z
    .number()
    .int()
    .positive()
    .max(20)
    .optional()
    .describe("Cantidad máxima de fragmentos a recuperar (por defecto 5)."),
  similarityThreshold: z
    .number()
    .min(-1)
    .max(1)
    .optional()
    .describe(
      "Similitud coseno mínima (0-1) para considerar un resultado relevante (por defecto 0.3)."
    ),
};

const resultSchema = z.object({
  chunkId: z.string().uuid(),
  articleId: z.string().uuid(),
  title: z.string(),
  similarity: z.number(),
  content: z.string(),
});

const outputSchema = {
  results: z.array(resultSchema),
};

// Reutiliza vectorSearchService.searchArticles tal cual: genera el
// embedding de la consulta y ejecuta match_article_embeddings — la misma
// infraestructura vectorial que ya usa el chat RAG (ver ask-readhub.ts).
function registerSemanticSearchArticlesTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "semantic_search_articles",
    {
      title: "Búsqueda semántica de artículos",
      description:
        "Busca fragmentos de artículos de ReadHub relacionados por significado con una consulta " +
        "en lenguaje natural (no por coincidencia literal de texto), usando la infraestructura de " +
        "embeddings vectoriales ya existente.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, topK, similarityThreshold }) => {
      const context = createContext();

      try {
        const matches = await context.services.vectorSearch.searchArticles(
          query,
          { topK, similarityThreshold },
          context.supabase
        );

        const results = matches.map((match) => ({
          chunkId: match.id,
          articleId: match.articleId,
          title: match.article.title,
          similarity: match.similarity,
          content: match.content,
        }));

        return {
          content: [
            {
              type: "text" as const,
              text: results.length
                ? results
                    .map(
                      (r) =>
                        `[${r.similarity.toFixed(3)}] ${r.title} (${r.articleId})\n${r.content}`
                    )
                    .join("\n\n---\n\n")
                : `No se encontraron artículos relevantes para "${query}".`,
            },
          ],
          structuredContent: { results },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo realizar la búsqueda semántica: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerSemanticSearchArticlesTool };
