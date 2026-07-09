import {
  ResourceTemplate,
  type McpServer,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { safeOrEmpty } from "../lib/safe.js";
import { toArticleSummary, requireArticleDetail } from "../shared/article.js";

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
  // (ambos llaman a requireArticleDetail en src/shared/article.ts). El
  // callback `list` del template enumera cada artículo público como entrada
  // navegable en resources/list, reutilizando la misma fuente de datos que
  // la colección de arriba (sin otra consulta).
  const articleTemplate = new ResourceTemplate(ARTICLE_TEMPLATE_URI, {
    list: async () => {
      // resources/list invoca este callback junto con el de
      // readhub_author para enumerar instancias concretas del template (no
      // solo el patrón — eso es resources/templates/list). safeOrEmpty
      // (src/lib/safe.ts) evita que un fallo aquí (p. ej. sin
      // NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY configuradas)
      // tumbe todo resources/list: los demás Resources (readhub://info,
      // readhub://categories, etc.) deben seguir siendo listables.
      // createContext() debe ir DENTRO del callback protegido: también
      // puede lanzar (createAdminClient valida las credenciales al
      // construirse), no solo la consulta a Supabase.
      const rows = await safeOrEmpty(() => {
        const context = createContext();
        return context.services.article.listPublicArticles(context.supabase);
      });

      return {
        resources: rows.map((article) => ({
          uri: `readhub://articles/${article.id}`,
          name: article.title,
          mimeType: "application/json",
        })),
      };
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
      // Guardia explícita antes de tocar Supabase: un id vacío/ausente no es
      // "no encontrado" (requireArticleDetail asume un id ya bien formado),
      // es una URI mal formada — se distingue con su propio mensaje en vez
      // de dejar que una consulta con id="" llegue a Supabase.
      if (!id) {
        throw new McpError(ErrorCode.InvalidParams, "La URI no incluye un id de artículo válido.");
      }
      const article = await requireArticleDetail(id, context);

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
