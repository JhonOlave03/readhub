import type { SupabaseClient } from "@supabase/supabase-js";

import { createAdminClient } from "@readhub/database/admin";
import type { Database } from "@readhub/types/database";

import { articleService } from "@readhub/services/article.service";
import { authService } from "@readhub/services/auth.service";
import { commentService } from "@readhub/services/comment.service";
import { storageService } from "@readhub/services/storage.service";
import { embeddingService } from "@readhub/services/embedding.service";
import { vectorSearchService } from "@readhub/services/vector-search.service";
import { chatService } from "@readhub/services/chat.service";

import { validateArticleUpload } from "@readhub/shared/validators/article";

// generateCompletion y contextBuilderService.buildContext son las dos
// piezas que chatService.ask ya combina internamente (búsqueda + contexto
// + generación). Se exponen aquí sueltas para que Tools de análisis
// avanzado (comparar/temas/resumen global/contexto de investigación)
// puedan reutilizar cada pieza por separado — p. ej. construir contexto
// citable SIN generar una respuesta final, o generar una síntesis sobre un
// conjunto de artículos elegido a mano en vez de sobre resultados de
// búsqueda — sin reimplementar ninguna de las dos.
import { generateCompletion } from "@readhub/ai/completion";
import { contextBuilderService } from "@readhub/ai/context-builder.service";

// Contexto compartido que las Tools/Resources/Prompts reciben para acceder
// a la lógica de negocio existente de ReadHub, sin reimplementarla (ver
// services/*.ts en apps/web para el mismo patrón de cliente Supabase
// inyectable). El servidor MCP no tiene una sesión de navegador que
// reenviar como los Route Handlers, así que usa siempre el cliente admin
// (service role) — mismo criterio que embedding.service.ts.
interface McpContext {
  supabase: SupabaseClient<Database>;
  services: {
    article: typeof articleService;
    auth: typeof authService;
    comment: typeof commentService;
    storage: typeof storageService;
    embedding: typeof embeddingService;
    vectorSearch: typeof vectorSearchService;
    chat: typeof chatService;
  };
  validators: {
    article: typeof validateArticleUpload;
  };
  ai: {
    generateCompletion: typeof generateCompletion;
    buildContext: typeof contextBuilderService.buildContext;
  };
}

// createMcpContext() construye el cliente admin bajo demanda (requiere
// NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY) — nunca se invoca al
// arrancar el servidor ni al registrar capacidades, solo dentro de un
// handler de Tool/Resource/Prompt cuando el cliente MCP efectivamente lo
// llama (ver server.ts).
function createMcpContext(): McpContext {
  return {
    supabase: createAdminClient(),
    services: {
      article: articleService,
      auth: authService,
      comment: commentService,
      storage: storageService,
      embedding: embeddingService,
      vectorSearch: vectorSearchService,
      chat: chatService,
    },
    validators: {
      article: validateArticleUpload,
    },
    ai: {
      generateCompletion,
      buildContext: contextBuilderService.buildContext,
    },
  };
}

export { createMcpContext };
export type { McpContext };
