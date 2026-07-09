import { z } from "zod";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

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

// Usado por los Prompts (src/prompts/*) y por el Resource
// readhub://articles/{id}: ambos, a diferencia de las Tools (que devuelven
// isError: true), señalan "no encontrado" lanzando un McpError — es la
// convención correcta para Resources/Prompts, que no tienen un campo
// isError en su resultado. Los 4 Prompts de un solo artículo repetían
// exactamente este get-o-lanza por separado; se centraliza aquí.
async function requireArticleDetail(
  id: string,
  context: McpContext
): Promise<ArticleDetail> {
  const article = await getArticleDetail(id, context);
  if (!article) {
    throw new McpError(ErrorCode.InvalidParams, `No existe ningún artículo con id ${id}.`);
  }
  return article;
}

// Usado por las Tools de análisis avanzado (analyze_article_similarity,
// extract_main_themes, generate_global_summary): las tres recibían una
// lista de articleIds, resolvían cada uno con getArticleDetail o
// getArticleContent, y reportaban cuáles faltaban con el mismo texto
// exacto — se centraliza aquí, parametrizado por el fetcher, para no
// repetir esa lógica tres veces (Tools usan isError, no McpError, así que
// esto devuelve los ids faltantes en vez de lanzar).
async function resolveArticlesOrMissing<T>(
  ids: string[],
  fetch: (id: string, context: McpContext) => Promise<T | null>,
  context: McpContext
): Promise<{ found: T[]; missingIds: string[] }> {
  const uniqueIds = [...new Set(ids)];
  const results: (T | null)[] = await Promise.all(
    uniqueIds.map((id) => fetch(id, context))
  );
  const missingIds = uniqueIds.filter((_, index) => !results[index]);
  const found = results.filter((item): item is T => item !== null);
  return { found, missingIds };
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

interface ArticleContent {
  id: string;
  title: string;
  content: string;
  // true si `content` viene del fragmento ya indexado en
  // article_embeddings (más rico: título+resumen+documento, ver
  // buildEmbeddingText en packages/ai/src/embeddings.ts); false si el
  // artículo no está indexado y se usó título+resumen como resguardo (ver
  // "Known data gap" en CLAUDE.md — varios artículos sembrados nunca
  // tuvieron un documento real en Storage).
  indexed: boolean;
}

// Usado por las Tools de análisis avanzado (extract_main_themes,
// generate_global_summary, analyze_article_similarity) para obtener texto
// real sobre el que razonar. No existe un servicio "getEmbeddingByArticleId"
// que devuelva el fragmento indexado de un artículo conocido — se reutiliza
// vectorSearchService.searchArticles (ya existente) con el propio título
// del artículo como consulta, aceptando cualquier similitud
// (similarityThreshold: -1), y se toma el resultado cuyo articleId
// coincide. Es una reutilización, no una consulta nueva: es exactamente el
// mismo mecanismo que ya usan search_articles y semantic_search_articles,
// aplicado con el título del propio artículo en vez del texto de un
// usuario.
async function getArticleContent(
  id: string,
  context: McpContext
): Promise<ArticleContent | null> {
  const article = await getArticleDetail(id, context);
  if (!article) return null;

  try {
    const matches = await context.services.vectorSearch.searchArticles(
      article.title,
      { topK: 5, similarityThreshold: -1 },
      context.supabase
    );
    const own = matches.find((match) => match.articleId === id);
    if (own) {
      return { id: article.id, title: article.title, content: own.content, indexed: true };
    }
  } catch {
    // Sin HUGGINGFACEHUB_API_TOKEN configurada, o el proveedor de
    // embeddings falla: se degrada al resguardo de abajo en vez de
    // propagar el error — el título/resumen siguen siendo información
    // válida para el análisis, solo más limitada.
  }

  const fallbackContent =
    [article.title, article.summary].filter(Boolean).join(": ") || article.title;
  return { id: article.id, title: article.title, content: fallbackContent, indexed: false };
}

// Usado por extract_main_themes y generate_global_summary (ambas llaman a
// getArticleContent para cada artículo del conjunto y necesitan la misma
// forma de convertirlo en texto numerado para generateCompletion) — se
// centraliza aquí para que ninguna de las dos vuelva a escribir este
// formato por su cuenta.
function formatArticlesForAnalysis(articles: ArticleContent[]): string {
  return articles
    .map(
      (article, index) =>
        `[Artículo ${index + 1}] ${article.title}\n${article.content}`
    )
    .join("\n\n---\n\n");
}

export {
  articleSummarySchema,
  toArticleSummary,
  articleDetailSchema,
  getArticleDetail,
  requireArticleDetail,
  resolveArticlesOrMissing,
  toEmbeddedArticleResource,
  getArticleContent,
  formatArticlesForAnalysis,
};
export type { ArticleSummary, ArticleDetail, ArticleContent };
