import {
  ResourceTemplate,
  type McpServer,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  McpError,
  ErrorCode,
} from "@modelcontextprotocol/sdk/types.js";

import type { McpContext } from "../context.js";
import { safeOrEmpty } from "../lib/safe.js";
import { listAuthors, getAuthorDetail } from "../shared/authors.js";

const AUTHORS_URI = "readhub://authors";
const AUTHOR_TEMPLATE_URI = "readhub://authors/{authorId}";

function registerAuthorsResources(
  server: McpServer,
  createContext: () => McpContext
): void {
  // Colección: autores derivados de los artículos públicos existentes (ver
  // src/shared/authors.ts — no existe un servicio para listar perfiles).
  server.registerResource(
    "readhub_authors",
    AUTHORS_URI,
    {
      title: "Autores de ReadHub",
      description:
        "Autores con al menos un artículo público en ReadHub, con su cantidad de artículos.",
      mimeType: "application/json",
    },
    async (uri) => {
      const context = createContext();
      const authors = await listAuthors(context);

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ authors }, null, 2),
          },
        ],
      };
    }
  );

  // Autor individual: nombre + sus artículos públicos.
  const authorTemplate = new ResourceTemplate(AUTHOR_TEMPLATE_URI, {
    list: async () => {
      // Ver el comentario equivalente en resources/articles.ts: safeOrEmpty
      // (src/lib/safe.ts) evita que un fallo aquí tumbe todo resources/list
      // — se degrada a "sin instancias". createContext() va DENTRO del
      // callback protegido: también puede lanzar por sí sola.
      const authors = await safeOrEmpty(() => listAuthors(createContext()));

      return {
        resources: authors.map((author) => ({
          uri: `readhub://authors/${author.authorId}`,
          name: author.name,
          mimeType: "application/json",
        })),
      };
    },
  });

  server.registerResource(
    "readhub_author",
    authorTemplate,
    {
      title: "Autor de ReadHub",
      description: "Nombre y artículos públicos de un autor de ReadHub por id.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const context = createContext();
      const authorId = Array.isArray(variables.authorId)
        ? variables.authorId[0]
        : variables.authorId;
      const author = authorId ? await getAuthorDetail(authorId, context) : null;

      if (!author) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `No existe ningún autor con artículos públicos e id ${authorId ?? "(desconocido)"}.`
        );
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(author, null, 2),
          },
        ],
      };
    }
  );
}

export { registerAuthorsResources };
