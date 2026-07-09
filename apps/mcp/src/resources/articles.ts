import {
  ResourceTemplate,
  type McpServer,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  McpError,
  ErrorCode,
} from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { toArticleSummary, getArticleDetail } from "../shared/article.js";

const ARTICLES_URI = "readhub://articles";
const ARTICLE_TEMPLATE_URI = "readhub://articles/{id}";

function registerArticlesResources(
  server: McpServer,
  createContext: () => McpContext
): void {
  // Colección completa — misma composición que la Tool list_articles (ver
  // src/tools/list-articles.ts), sin el límite defensivo: un Resource se
  // navega, no se "llama" con parámetros de paginación.
  server.registerResource(
    "readhub_articles",
    ARTICLES_URI,
    {
      title: "Artículos de ReadHub",
      description:
        "Listado completo de los artículos públicos de ReadHub, del más reciente al más antiguo.",
      mimeType: "application/json",
    },
    async (uri) => {
      const context = createContext();
      const rows = await context.services.article.listPublicArticles(
        context.supabase
      );
      const articles = await Promise.all(
        rows.map((article) => toArticleSummary(article, context))
      );

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ articles }, null, 2),
          },
        ],
      };
    }
  );

  // Artículo individual por id — misma composición que la Tool get_article
  // (ambos llaman a getArticleDetail en src/shared/article.ts). El callback
  // `list` del template enumera cada artículo público como entrada
  // navegable en resources/list, reutilizando la misma fuente de datos que
  // la colección de arriba (sin otra consulta).
  const articleTemplate = new ResourceTemplate(ARTICLE_TEMPLATE_URI, {
    list: async () => {
      // resources/list invoca este callback junto con el de
      // readhub_author para enumerar instancias concretas del template
      // (no solo el patrón — eso es resources/templates/list). Si falla
      // (p. ej. sin NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY
      // configuradas), NO debe tumbar todo resources/list: los demás
      // Resources (readhub://info, readhub://categories, etc.) deben
      // seguir siendo listables. Se degrada a "sin instancias" en vez de
      // propagar el error — mismo principio que ya aplican las Tools con
      // isError, adaptado a la forma de Resources (sin isError).
      try {
        const context = createContext();
        const rows = await context.services.article.listPublicArticles(
          context.supabase
        );

        return {
          resources: rows.map((article) => ({
            uri: `readhub://articles/${article.id}`,
            name: article.title,
            mimeType: "application/json",
          })),
        };
      } catch {
        return { resources: [] };
      }
    },
  });

  server.registerResource(
    "readhub_article",
    articleTemplate,
    {
      title: "Artículo de ReadHub",
      description:
        "Detalle de un artículo de ReadHub por id (título, resumen, autor, vistas, me gusta). " +
        "No cuenta una visualización.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const context = createContext();
      const id = Array.isArray(variables.id) ? variables.id[0] : variables.id;
      const article = id ? await getArticleDetail(id, context) : null;

      if (!article) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún artículo con id ${id ?? "(desconocido)"}.`
        );
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(article, null, 2),
          },
        ],
      };
    }
  );
}

export { registerArticlesResources };
