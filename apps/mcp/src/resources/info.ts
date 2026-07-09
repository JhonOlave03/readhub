import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";

const INFO_URI = "readhub://info";

// Información general y estática de la plataforma: no hay ningún servicio
// que "consultar" aquí (es descripción del producto, no un dato derivado de
// Supabase), así que no depende del contexto — disponible incluso sin
// credenciales configuradas. La lista de Resources se mantiene a mano
// porque es, literalmente, el índice de este mismo archivo de registro
// (resources/index.ts); no hay una fuente de verdad de la que derivarla.
const README_INFO = {
  name: "ReadHub",
  description:
    "Plataforma de publicación y lectura de artículos con un asistente " +
    "conversacional RAG (Retrieval-Augmented Generation) que responde " +
    "preguntas usando únicamente el contenido publicado en la plataforma.",
  capabilities: [
    "Publicación de artículos (texto, DOCX, PDF)",
    "Comentarios y \"me gusta\"",
    "Búsqueda semántica sobre el contenido publicado (pgvector)",
    "Asistente conversacional RAG con fuentes citadas",
  ],
  mcpServer: {
    name: "readhub-mcp",
    resources: [
      "readhub://info",
      "readhub://articles",
      "readhub://articles/{id}",
      "readhub://authors",
      "readhub://authors/{authorId}",
      "readhub://categories",
      "readhub://stats",
    ],
  },
};

function registerInfoResource(
  server: McpServer,
  _createContext: () => McpContext
): void {
  server.registerResource(
    "readhub_info",
    INFO_URI,
    {
      title: "Información general de ReadHub",
      description:
        "Qué es ReadHub, sus capacidades principales, y los Resources disponibles en este servidor MCP.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(README_INFO, null, 2),
        },
      ],
    })
  );
}

export { registerInfoResource };
