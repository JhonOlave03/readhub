import type { McpContext } from "../context.js";
import type { ArticleSummary } from "./article.js";

interface AuthorSummary {
  authorId: string;
  name: string;
  articleCount: number;
}

// No existe (ni se agrega aquí) un servicio para listar autores: `profiles`
// no tiene política RLS de SELECT pública y no hay ninguna función agregada
// para enumerarla (a diferencia de get_author_display_name, que sí resuelve
// un id ya conocido — ver supabase/policies.sql). Se derivan los autores
// distintos a partir de articleService.listPublicArticles (ya existente):
// es la única forma de listar autores consistente con las mismas reglas de
// visibilidad que ya aplica el resto de la app — solo aparecen autores con
// al menos un artículo público.
async function listAuthors(context: McpContext): Promise<AuthorSummary[]> {
  const articles = await context.services.article.listPublicArticles(
    context.supabase
  );

  const countByAuthor = new Map<string, number>();
  for (const article of articles) {
    countByAuthor.set(
      article.author_id,
      (countByAuthor.get(article.author_id) ?? 0) + 1
    );
  }

  const authorIds = [...countByAuthor.keys()];
  const names = await Promise.all(
    authorIds.map((authorId) =>
      context.services.article.getAuthorDisplayName(
        authorId,
        context.supabase
      )
    )
  );

  return authorIds.map((authorId, index) => ({
    authorId,
    name: names[index] ?? "Autor desconocido",
    articleCount: countByAuthor.get(authorId) ?? 0,
  }));
}

interface AuthorDetail {
  authorId: string;
  name: string;
  articles: ArticleSummary[];
}

// Igual que listAuthors: no hay servicio "getArticlesByAuthor", así que se
// filtra el listado completo (ya existente) por author_id. Devuelve null si
// el autor no tiene ningún artículo público — no se distingue de "el id no
// existe": mismo criterio de privacidad que el resto de la app (nunca se
// confirma la existencia de un perfil por fuera de sus artículos públicos).
async function getAuthorDetail(
  authorId: string,
  context: McpContext
): Promise<AuthorDetail | null> {
  const articles = await context.services.article.listPublicArticles(
    context.supabase
  );
  const authorArticles = articles.filter(
    (article) => article.author_id === authorId
  );
  if (authorArticles.length === 0) return null;

  const name = await context.services.article.getAuthorDisplayName(
    authorId,
    context.supabase
  );

  return {
    authorId,
    name,
    articles: authorArticles.map((article) => ({
      id: article.id,
      title: article.title,
      summary: article.summary,
      author: name,
      publishedAt: article.created_at,
    })),
  };
}

export { listAuthors, getAuthorDetail };
export type { AuthorSummary, AuthorDetail };
