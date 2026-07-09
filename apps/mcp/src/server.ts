import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { createMcpContext } from "./context.js";
import { registerTools } from "./tools/index.js";
import { registerResources } from "./resources/index.js";
import { registerPrompts } from "./prompts/index.js";

const SERVER_NAME = "readhub-mcp";
// 0.1.0: primer conjunto de capacidades completo (10 Tools, 7 Resources,
// 5 Prompts) tras la fase de revisión de arquitectura — antes de esto era
// 0.0.1 durante todo el desarrollo incremental, sin ningún significado
// semántico.
const SERVER_VERSION = "0.1.0";
const SERVER_DESCRIPTION =
  "Acceso de solo lectura al contenido de ReadHub (artículos, autores, " +
  "búsqueda semántica y el pipeline RAG) para clientes MCP.";

// Guía de alto nivel para un cliente/modelo que recién se conecta, con las
// 20 capacidades ya registradas (10 Tools + 7 Resources + 5 Prompts) —
// no reemplaza la descripción de cada una (ya declarada en su propio
// registerTool/registerResource/registerPrompt), solo ayuda a elegir por
// dónde empezar. ServerOptions.instructions es el campo del SDK pensado
// exactamente para esto.
const SERVER_INSTRUCTIONS =
  "Servidor MCP de ReadHub (solo lectura). Para explorar el contenido: " +
  "empieza por el resource readhub://info o la tool list_articles. Para " +
  "responder preguntas usa ask_readhub (pipeline RAG con fuentes citadas) " +
  "en vez de intentar razonar sin consultar el contenido. Para análisis " +
  "sobre varios artículos a la vez usa analyze_article_similarity, " +
  "extract_main_themes, generate_global_summary, find_related_articles o " +
  "build_research_context según corresponda.";

// Fábrica del servidor MCP de ReadHub. Separada de index.ts para que crear
// el servidor (esta función) esté desacoplado de conectarlo a un transporte
// concreto (index.ts) — mismo desacoplamiento que ya usa el resto del
// monorepo entre "construir algo" y "cómo se expone".
function createServer(): McpServer {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      title: "ReadHub",
      version: SERVER_VERSION,
      description: SERVER_DESCRIPTION,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    }
  );

  // Se pasa la fábrica de contexto (createMcpContext), no el resultado de
  // invocarla: el cliente Supabase se construye recién cuando el cliente
  // MCP invoca una Tool, no al arrancar el servidor — así el servidor
  // arranca correctamente incluso sin NEXT_PUBLIC_SUPABASE_URL/
  // SUPABASE_SERVICE_ROLE_KEY configuradas, y solo falla (de forma
  // controlada, dentro del handler de la Tool) si de verdad se invoca una
  // capacidad que necesita Supabase.
  registerTools(server, createMcpContext);
  registerResources(server, createMcpContext);
  registerPrompts(server, createMcpContext);

  return server;
}

export { createServer };
