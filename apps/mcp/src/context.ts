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

// Contexto compartido que las futuras Tools/Resources/Prompts recibirán
// para acceder a la lógica de negocio existente de ReadHub, sin
// reimplementarla (ver services/*.ts en apps/web para el mismo patrón de
// cliente Supabase inyectable). El servidor MCP no tiene una sesión de
// navegador que reenviar como los Route Handlers, así que usa siempre el
// cliente admin (service role) — mismo criterio que embedding.service.ts.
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
}

// Deliberadamente no se invoca en esta fase (ni desde server.ts ni desde
// ningún otro módulo): construir el cliente admin requiere
// NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY, que esta app todavía
// no tiene configurados, y esta fase no debe acceder a Supabase — solo
// dejar probado que los módulos compartidos se importan y empaquetan
// correctamente. Las futuras Tools llamarán a esta función bajo demanda.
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
  };
}

export { createMcpContext };
export type { McpContext };
