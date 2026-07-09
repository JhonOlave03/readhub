import { z } from "zod";

import type { Article } from "@readhub/types/article";

import type { McpContext } from "../context.js";

// Forma de salida compartida entre list_articles y search_articles (ambas
// devuelven un listado de artículos con la misma información resumida).
// get_article usa una forma propia más detallada (incluye vistas/likes),
// así que no reutiliza este schema.
const articleSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  author: z.string(),
  publishedAt: z.string(),
});

type ArticleSummary = z.infer<typeof articleSummarySchema>;

// Reutiliza articleService.getAuthorDisplayName (ya existente) en vez de
// duplicar la resolución de nombre de autor en cada Tool.
async function toArticleSummary(
  article: Article,
  context: McpContext
): Promise<ArticleSummary> {
  const author = await context.services.article.getAuthorDisplayName(
    article.author_id,
    context.supabase
  );

  return {
    id: article.id,
    title: article.title,
    summary: article.summary,
    author,
    publishedAt: article.created_at,
  };
}

export { articleSummarySchema, toArticleSummary };
export type { ArticleSummary };
