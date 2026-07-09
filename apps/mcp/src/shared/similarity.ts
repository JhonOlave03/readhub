import type { McpContext } from "../context.js";
import type { ArticleDetail } from "./article.js";

interface ArticlePairSimilarity {
  articleIdA: string;
  articleIdB: string;
  similarity: number;
}

// Usado por analyze_article_similarity (comparación múltiple +
// detección de similitudes/diferencias) y find_related_articles. No
// existe un servicio "getEmbeddingByArticleId" ni "compareEmbeddings": se
// reutiliza vectorSearchService.searchArticles (ya existente) usando el
// título de cada artículo como consulta — el mismo mecanismo que
// getArticleContent (src/shared/article.ts) — y se conservan los
// resultados que caen dentro del conjunto de artículos de interés. Un par
// puede aparecer desde ambas direcciones de búsqueda (A->B y B->A); se
// promedia cuando ocurre, en vez de quedarse con una sola dirección
// arbitraria.
async function computeSimilarityMatrix(
  articles: ArticleDetail[],
  context: McpContext
): Promise<ArticlePairSimilarity[]> {
  const idsInSet = new Set(articles.map((article) => article.id));
  const scoresByPair = new Map<string, number[]>();

  await Promise.all(
    articles.map(async (article) => {
      try {
        const matches = await context.services.vectorSearch.searchArticles(
          article.title,
          { topK: articles.length + 5, similarityThreshold: -1 },
          context.supabase
        );

        for (const match of matches) {
          if (match.articleId === article.id) continue;
          if (!idsInSet.has(match.articleId)) continue;

          const pairKey = [article.id, match.articleId].sort().join("|");
          const scores = scoresByPair.get(pairKey) ?? [];
          scores.push(match.similarity);
          scoresByPair.set(pairKey, scores);
        }
      } catch {
        // Artículo sin embedding indexado, o proveedor de embeddings no
        // disponible: se omite su contribución al mapa de similitud en vez
        // de fallar todo el análisis (mismo criterio que getArticleContent).
      }
    })
  );

  return [...scoresByPair.entries()].map(([pairKey, scores]) => {
    const [articleIdA, articleIdB] = pairKey.split("|") as [string, string];
    const similarity = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return { articleIdA, articleIdB, similarity };
  });
}

export { computeSimilarityMatrix };
export type { ArticlePairSimilarity };
