import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { CHAT_QUERY_MAX_CHARS } from "@readhub/config/ai";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";

const inputSchema = {
  query: z
    .string()
    .min(1)
    .max(CHAT_QUERY_MAX_CHARS)
    .describe("Pregunta en lenguaje natural sobre el contenido publicado en ReadHub."),
};

const sourceSchema = z.object({
  position: z.number().int(),
  articleId: z.string().uuid(),
  title: z.string(),
  similarity: z.number(),
});

const outputSchema = {
  answer: z.string(),
  hasRelevantContext: z.boolean(),
  sources: z.array(sourceSchema),
};

// Reutiliza chatService.ask tal cual — orquesta vectorSearchService,
// contextBuilderService y generateCompletion, todo ya implementado; esta
// Tool no contiene ninguna lógica RAG propia, solo adapta la entrada/salida
// al formato de MCP.
function registerAskReadhubTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "ask_readhub",
    {
      title: "Preguntar al asistente de ReadHub",
      description:
        "Responde una pregunta en lenguaje natural usando ÚNICAMENTE el contenido publicado en " +
        "ReadHub (pipeline RAG: búsqueda semántica + generación con fuentes citadas). Indica " +
        "explícitamente cuando no hay información suficiente en vez de inventar una respuesta.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        // La generación del modelo no es determinista entre llamadas
        // idénticas, a diferencia del resto de Tools de solo lectura.
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ query }) => {
      const context = createContext();

      try {
        const result = await context.services.chat.ask(query, {}, context.supabase);

        const sources = result.sources.map((source) => ({
          position: source.position,
          articleId: source.articleId,
          title: source.title,
          similarity: source.similarity,
        }));

        const sourcesText = sources.length
          ? `\n\nFuentes:\n${sources
              .map((s) => `[${s.position}] ${s.title} (${s.articleId})`)
              .join("\n")}`
          : "";

        return {
          content: [
            {
              type: "text" as const,
              text: `${result.answer}${sourcesText}`,
            },
          ],
          structuredContent: {
            answer: result.answer,
            hasRelevantContext: result.hasRelevantContext,
            sources,
          },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo generar una respuesta: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerAskReadhubTool };
