import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { CONTEXT_BUILDER_DEFAULT_MAX_SOURCES } from "@readhub/config/ai";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";

const MAX_SOURCES_CAP = 15;

const inputSchema = {
  topic: z
    .string()
    .min(1)
    .describe("Tema o pregunta de investigación en lenguaje natural."),
  maxSources: z
    .number()
    .int()
    .positive()
    .max(MAX_SOURCES_CAP)
    .optional()
    .describe(
      `Cantidad máxima de fuentes a incluir (por defecto ${CONTEXT_BUILDER_DEFAULT_MAX_SOURCES}).`
    ),
};

const sourceSchema = z.object({
  position: z.number().int(),
  chunkId: z.string().uuid(),
  articleId: z.string().uuid(),
  title: z.string(),
  similarity: z.number(),
  content: z.string(),
  truncated: z.boolean(),
});

const statsSchema = z.object({
  candidateCount: z.number().int(),
  selectedCount: z.number().int(),
  droppedForRedundancy: z.number().int(),
  droppedForRelevance: z.number().int(),
  droppedForQuality: z.number().int(),
  droppedForMaxSources: z.number().int(),
  droppedForBudget: z.number().int(),
  contextTruncated: z.boolean(),
});

const outputSchema = {
  topic: z.string(),
  sources: z.array(sourceSchema),
  stats: statsSchema,
};

// "Construir contexto para investigaciones": expone el paso INTERMEDIO del
// pipeline RAG (búsqueda + selección/ranking/presupuesto de fuentes) como
// una capacidad propia, sin el paso final de generación — a diferencia de
// ask_readhub, que sí genera una respuesta sintetizada. Útil cuando quien
// llama (una investigación, otro agente) quiere las fuentes ya
// seleccionadas y citables para razonar por su cuenta, no una respuesta ya
// comprometida. Reutiliza exactamente vectorSearchService.searchArticles +
// contextBuilderService.buildContext (context.ai) — las mismas dos piezas
// que chatService.ask ya combina internamente — sin reimplementar ninguna.
function registerBuildResearchContextTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "build_research_context",
    {
      title: "Construir contexto de investigación",
      description:
        "Recupera y selecciona las fuentes de ReadHub más relevantes para un tema de " +
        "investigación (búsqueda semántica + curación de fuentes citables), sin generar una " +
        "respuesta final — para usar como base de un análisis propio.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ topic, maxSources }) => {
      const context = createContext();

      try {
        const searchTopK = Math.max(maxSources ?? CONTEXT_BUILDER_DEFAULT_MAX_SOURCES, 10);
        const results = await context.services.vectorSearch.searchArticles(
          topic,
          { topK: searchTopK },
          context.supabase
        );

        const built = context.ai.buildContext(topic, results, { maxSources });

        return {
          content: [
            {
              type: "text" as const,
              text: built.sources.length
                ? `${built.sources.length} fuente(s) para "${topic}":\n${built.sources
                    .map(
                      (source) =>
                        `[${source.position}] ${source.title} (similitud ${source.similarity.toFixed(3)})`
                    )
                    .join("\n")}`
                : `No se encontraron fuentes suficientemente relevantes para "${topic}".`,
            },
          ],
          structuredContent: { topic, sources: built.sources, stats: built.stats },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo construir el contexto de investigación: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerBuildResearchContextTool };
