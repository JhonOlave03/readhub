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
    .describe(
      `ids (UUID) de ${MIN_ARTICLES} a ${MAX_ARTICLES} artículos de los que extraer temas.`
    ),
};

const outputSchema = {
  articleIds: z.array(z.string().uuid()),
  themes: z.string(),
};

// Tarea distinta de RAG_SYSTEM_INSTRUCTIONS (que es específico de
// preguntas-y-respuestas con citas): esta Tool no responde una pregunta,
// analiza contenido ya elegido por quien llama. No reutiliza
// chatService.ask (que además haría una búsqueda semántica nueva a partir
// del texto de la instrucción, no de los artículos elegidos) — reutiliza
// solo generateCompletion (context.ai, @readhub/ai/completion), el mismo
// primitivo de bajo nivel que chatService usa internamente, con un prompt
// de sistema propio para esta tarea.
const SYSTEM_PROMPT =
  "Eres un analista de contenido de ReadHub. A partir de los artículos numerados que se te " +
  "dan a continuación, identifica entre 3 y 8 temas principales que atraviesan el conjunto. " +
  "Para cada tema: un título breve y una explicación de una línea, citando entre corchetes el " +
  "número de los artículos donde aparece (p. ej. [1, 3]). Responde solo con la lista de temas, " +
  "sin introducción ni conclusión.";

function registerExtractMainThemesTool(
  server: McpServer,
  createContext: () => McpContext
): void {
  server.registerTool(
    "extract_main_themes",
    {
      title: "Extraer temas principales",
      description:
        "Identifica los temas principales que atraviesan un conjunto de artículos de ReadHub " +
        "(1 a 10), citando en qué artículos aparece cada uno.",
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
          structuredContent: { articleIds: uniqueIds, themes: completion.text },
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No se pudieron extraer los temas principales: ${getErrorMessage(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}

export { registerExtractMainThemesTool };
