import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD } from "@readhub/config/ai";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { toolResult, toolError } from "../lib/tool-result.js";
import {
  articleSummarySchema,
  getArticleDetail,
  resolveArticlesOrMissing,
} from "../shared/article.js";
import { computeSimilarityMatrix } from "../shared/similarity.js";

const MIN_ARTICLES = 2;
const MAX_ARTICLES = 8;
// Por encima de este umbral se etiqueta el par como "muy similar". No hay
// una constante existente para este segundo escalón (VECTOR_SEARCH_DEFAULT_
// SIMILARITY_THRESHOLD ya cubre el corte "relacionado" de abajo) — es un
// umbral propio de esta Tool, documentado aquí, no una regla de negocio de
// ReadHub.
const HIGH_SIMILARITY_THRESHOLD = 0.6;

const inputSchema = {
  articleIds: z
    .array(z.string().uuid())
    .min(MIN_ARTICLES)
    .max(MAX_ARTICLES)
    .describe(`ids (UUID) de ${MIN_ARTICLES} a ${MAX_ARTICLES} artículos a comparar.`),
};

const relationEnum = z.enum(["muy_similar", "relacionado", "distinto"]);

const outputSchema = {
  articles: z.array(articleSummarySchema),
  pairs: z.array(
    z.object({
      articleIdA: z.string().uuid(),
      articleIdB: z.string().uuid(),
      similarity: z.number(),
      relation: relationEnum,
    })
  ),
};

function classifyRelation(similarity: number): z.infer<typeof relationEnum> {
  if (similarity >= HIGH_SIMILARITY_THRESHOLD) return "muy_similar";
  if (similarity >= VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD) return "relacionado";
  return "distinto";
}

// Cubre a la vez "comparar múltiples artículos" y "detectar similitudes y
// diferencias": ambas son, en el fondo, la misma computación (una matriz de
// similitud entre el conjunto dado) — separarlas en dos Tools distintas
// hubiera significado duplicar exactamente esta lógica. Reutiliza
// getArticleDetail para los metadatos y computeSimilarityMatrix
// (src/shared/similarity.ts) para las puntuaciones — ambos ya construidos
// sobre articleService/vectorSearchService existentes, sin ninguna consulta
// nueva.
function registerAnalyzeArticleSimilarityTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "analyze_article_similarity",
    {
      title: "Comparar y analizar similitud entre artículos",
      description:
        "Compara un conjunto de artículos de ReadHub (2 a 8) y calcula qué tan similares o " +
        "distintos son entre sí, usando la infraestructura de embeddings ya existente. Útil " +
        "tanto para comparar como para detectar relaciones/diferencias dentro del conjunto.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ articleIds }) => {
      const context = createContext();

      try {
        const { found, missingIds } = await resolveArticlesOrMissing(
          articleIds,
          getArticleDetail,
          context
        );
        if (missingIds.length > 0) {
          return toolError(`No existe ningún artículo con id ${missingIds.join(", ")}.`);
        }

        const pairsRaw = await computeSimilarityMatrix(found, context);
        const pairs = pairsRaw
          .map((pair) => ({ ...pair, relation: classifyRelation(pair.similarity) }))
          .sort((a, b) => b.similarity - a.similarity);

        const articles = found.map((article) => ({
          id: article.id,
          title: article.title,
          summary: article.summary,
          author: article.author,
          publishedAt: article.publishedAt,
        }));

        const titleById = new Map(articles.map((article) => [article.id, article.title]));
        const summaryLines = pairs.length
          ? pairs
              .map(
                (pair) =>
                  `- ${titleById.get(pair.articleIdA)} <-> ${titleById.get(pair.articleIdB)}: ` +
                  `${pair.relation} (similitud ${pair.similarity.toFixed(3)})`
              )
              .join("\n")
          : "No se encontraron pares comparables (¿los artículos están indexados?).";

        return toolResult(`Comparación de ${articles.length} artículo(s):\n${summaryLines}`, {
          articles,
          pairs,
        });
      } catch (error) {
        return toolError(
          `No se pudo analizar la similitud entre artículos: ${getErrorMessage(error)}`
        );
      }
    }
  );
}

export { registerAnalyzeArticleSimilarityTool };
