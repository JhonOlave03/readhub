import { z } from "zod";

import type { Article } from "@readhub/types/article";

import type { McpContext } from "../context.js";

// Helpers de formateo de artículo compartidos entre Tools (src/tools/*) y
// Resources (src/resources/*) — ninguno de los dos vuelve a componer estos
// campos por su cuenta, ambos llaman a las mismas funciones de aquí.

// Forma resumida: usada por list_articles, search_articles y por el
// contenido del Resource readhub://articles (listado completo) y
// readhub://authors/{authorId} (artículos de un autor).
const articleSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  author: z.string(),
  publishedAt: z.string(),
});

type ArticleSummary = z.infer<typeof articleSummarySchema>;

// Reutiliza articleService.getAuthorDisplayName (ya existente) en vez de
// duplicar la resolución de nombre de autor en cada Tool/Resource.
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

// Forma detallada: usada por la Tool get_article y por el Resource
// readhub://articles/{id} — exactamente el mismo dato para ambos, solo
// cambia cómo se transporta (resultado de Tool vs. contenido de Resource).
const articleDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  author: z.string(),
  publishedAt: z.string(),
  isPublic: z.boolean(),
  views: z.number().int(),
  likes: z.number().int(),
});

type ArticleDetail = z.infer<typeof articleDetailSchema>;

// Reutiliza articleService.{getArticleById,getAuthorDisplayName,
// getViewsCount,getLikesCount} — la misma composición que ya arma
// apps/web/app/api/v1/articles/[id]/route.ts para el detalle de un
// artículo. Deliberadamente NO llama a registerView: tanto la Tool como el
// Resource son de solo lectura para un cliente MCP, no la apertura real del
// artículo por un usuario — no debe contarse una visualización cada vez que
// un LLM los invoca para razonar. Devuelve null si el artículo no existe
// (o no es visible según RLS), para que cada caller decida cómo reportarlo.
async function getArticleDetail(
  id: string,
  context: McpContext
): Promise<ArticleDetail | null> {
  const article = await context.services.article.getArticleById(
    id,
    context.supabase
  );
  if (!article) return null;

  const [author, views, likes] = await Promise.all([
    context.services.article.getAuthorDisplayName(
      article.author_id,
      context.supabase
    ),
    context.services.article.getViewsCount(article.id, context.supabase),
    context.services.article.getLikesCount(article.id, context.supabase),
  ]);

  return {
    id: article.id,
    title: article.title,
    summary: article.summary,
    author,
    publishedAt: article.created_at,
    isPublic: article.is_public,
    views,
    likes,
  };
}

// Usado por los Prompts (src/prompts/*): embebe el detalle de un artículo
// como contenido `resource` dentro de un mensaje, en vez de que cada Prompt
// vuelva a serializar el artículo por su cuenta o de que el Prompt intente
// reobtener el contenido completo del documento (no existe un servicio
// dedicado para eso fuera de la indexación de embeddings) — el mismo
// getArticleDetail ya reutilizado por la Tool get_article y el Resource
// readhub://articles/{id} es también la fuente de verdad aquí.
function toEmbeddedArticleResource(article: ArticleDetail) {
  return {
    type: "resource" as const,
    resource: {
      uri: `readhub://articles/${article.id}`,
      mimeType: "application/json",
      text: JSON.stringify(article, null, 2),
    },
  };
}

export {
  articleSummarySchema,
  toArticleSummary,
  articleDetailSchema,
  getArticleDetail,
  toEmbeddedArticleResource,
};
export type { ArticleSummary, ArticleDetail };
