import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";

const CATEGORIES_URI = "readhub://categories";

// ReadHub no tiene categorías ni etiquetas en el modelo de datos hoy:
// `articles` no tiene columna `category`/`tags` (ver supabase/schema.sql).
// La única mención existente es en
// packages/ai/src/embeddings.ts::buildEmbeddingText, que ya acepta
// `category`/`tags` como opcionales "para que esta función no requiera
// cambios cuando se agreguen en una fase posterior" — pero esa fase no
// llegó todavía. En vez de inventar aquí una taxonomía nueva (lo que sería
// lógica de negocio nueva, no una reutilización de algo existente), este
// Resource devuelve una lista vacía con una nota explícita. Está registrado
// y con la misma forma que tendría con datos reales
// (`{ categories: [...] }`) para que, cuando `articles.category` exista,
// solo haya que cambiar el cuerpo de este archivo — no su registro ni su URI.
function registerCategoriesResource(
  server: McpServer,
  _createContext: () => McpContext
): void {
  server.registerResource(
    "readhub_categories",
    CATEGORIES_URI,
    {
      title: "Categorías de ReadHub",
      description:
        "Categorías/etiquetas de los artículos de ReadHub. Actualmente vacío: el modelo de " +
        "datos de ReadHub no tiene una taxonomía de categorías implementada todavía.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              categories: [],
              note:
                "ReadHub no tiene categorías/etiquetas implementadas en el modelo de datos " +
                "todavía (articles no tiene columna category/tags).",
            },
            null,
            2
          ),
        },
      ],
    })
  );
}

export { registerCategoriesResource };
