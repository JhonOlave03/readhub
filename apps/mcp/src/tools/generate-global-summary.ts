import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { McpContext } from "../context.js";
import { getErrorMessage } from "../lib/errors.js";
import { getArticleContent, formatArticlesForAnalysis } from "../shared/article.js";

const MIN_ARTICLES = 1;
const MAX_ARTICLES = 10;

const inputSchema = {
  articleIds: z
    .array(z.string().uuid())
    .min(MIN_ARTICLES)
    .max(MAX_ARTICLES)
    .describe(`ids (UUID) de ${MIN_ARTICLES} a ${MAX_ARTICLES} artículos a resumir en conjunto.`),
};

const outputSchema = {
  articleIds: z.array(z.string().uuid()),
  summary: z.string(),
};

// Distinto del Prompt summarize_article (resume UN artículo, deja la
// síntesis al modelo dentro de la conversación): esta Tool sintetiza una
// visión de conjunto sobre VARIOS artículos como resultado directo de la
// llamada, para un cliente MCP que necesita el resumen ya armado (p. ej.
// para insertarlo en otro documento) en vez de iniciar una conversación.
// Reutiliza generateCompletion (context.ai) igual que extract_main_themes,
// solo cambia el prompt de sistema — no hay lógica de síntesis propia.
const SYSTEM_PROMPT =
  "Eres un analista de contenido de ReadHub. A partir de los artículos numerados que se te " +
  "dan a continuación, escribe un resumen global de 1-2 párrafos que conecte sus ideas " +
  "principales (no repitas un resumen por artículo por separado). Cita entre corchetes el " +
  "número del artículo cuando corresponda a una idea específica (p. ej. [2]). Responde solo " +
  "con el resumen, sin introducción ni conclusión.";

function registerGenerateGlobalSummaryTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "generate_global_summary",
    {
      title: "Generar resumen global",
      description:
        "Genera un resumen global que sintetiza las ideas principales de un conjunto de " +
        "artículos de ReadHub (1 a 10), citando de qué artículo viene cada idea.",
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ articleIds }) => {
      const context = createContext();

      try {
        const uniqueIds = [...new Set(articleIds)];
        const contents = await Promise.all(
          uniqueIds.map((id) => getArticleContent(id, context))
        );

        const missing = uniqueIds.filter((_, index) => !contents[index]);
        if (missing.length > 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: `No existe ningún artículo con id ${missing.join(", ")}.`,
              },
            ],
            isError: true,
          };
        }

        const found = contents.filter((article) => article !== null);
        const userMessage = formatArticlesForAnalysis(found);
        const completion = await context.ai.generateCompletion(SYSTEM_PROMPT, userMessage);

        return {
          content: [{ type: "text" as const, text: completion.text }],
          structuredContent: { articleIds: uniqueIds, summary: completion.text },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudo generar el resumen global: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerGenerateGlobalSummaryTool };
