import type { McpContext } from "../context.js";

interface ReadHubStats {
  totalArticles: number;
  totalAuthors: number;
  totalViews: number;
  totalLikes: number;
}

// No existe (ni se agrega aquí) ninguna función agregada "global" en
// article.service.ts — getViewsCount/getLikesCount ya existentes son por
// artículo. Se componen aquí sobre articleService.listPublicArticles,
// sumando el resultado de esas dos funciones para cada artículo público.
// Nota de escala: esto es O(N) llamadas por cada lectura del Resource —
// aceptable al tamaño actual de ReadHub, mismo tipo de simplificación
// "provisional, a recalibrar con datos reales" que ya documentan otras
// partes del proyecto (ver VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD en
// packages/config/src/ai.ts). Si el volumen de artículos crece, esto debería
// convertirse en una función agregada SECURITY DEFINER como
// get_article_views_count, no reescribirse aquí.
async function getReadHubStats(context: McpContext): Promise<ReadHubStats> {
  const articles = await context.services.article.listPublicArticles(
    context.supabase
  );

  const authorIds = new Set(articles.map((article) => article.author_id));

  const counts = await Promise.all(
    articles.map((article) =>
      Promise.all([
        context.services.article.getViewsCount(article.id, context.supabase),
        context.services.article.getLikesCount(article.id, context.supabase),
      ])
    )
  );

  const totalViews = counts.reduce((sum, [views]) => sum + views, 0);
  const totalLikes = counts.reduce((sum, [, likes]) => sum + likes, 0);

  return {
    totalArticles: articles.length,
    totalAuthors: authorIds.size,
    totalViews,
    totalLikes,
  };
}

export { getReadHubStats };
export type { ReadHubStats };
