# ReadHub

Plataforma de publicación y lectura de artículos con un asistente
conversacional RAG (Retrieval-Augmented Generation) que responde preguntas
usando únicamente el contenido publicado en la plataforma.

## Stack

- [Next.js 15](https://nextjs.org) (App Router) + React 19 + TypeScript
- [TailwindCSS](https://tailwindcss.com) v4 + [shadcn/ui](https://ui.shadcn.com)
- [Supabase](https://supabase.com) (Postgres, Auth, Storage, pgvector)
- [Hugging Face Inference API](https://huggingface.co/docs/inference-providers) (nivel gratuito):
  `sentence-transformers/all-MiniLM-L6-v2` para embeddings, `meta-llama/Llama-3.1-8B-Instruct`
  para las respuestas del asistente (ver `packages/ai/src/embeddings.ts` /
  `packages/ai/src/completion.ts` — las implementaciones originales con OpenAI/Claude quedaron
  comentadas ahí mismo, no borradas, por si se revierte el cambio)
- Monorepo con [npm workspaces](https://docs.npmjs.com/cli/v10/using-npm/workspaces) +
  [Turborepo](https://turborepo.com) (`apps/web` + `packages/*`)

## Arquitectura

```
UI (apps/web/components/**)
  └─ Hooks (apps/web/hooks/*.ts) — estado de cliente, sin lógica de negocio
       └─ Route Handlers (apps/web/app/api/v1/**/route.ts) — solo para lo que no
       │  puede ejecutarse en el navegador (proveedores de IA, service role)
       └─ Services (@readhub/services/*.service) — lógica de negocio, reciben un
          cliente de Supabase inyectable (navegador o servidor)
            └─ @readhub/ai/* — único punto que conoce la API concreta del
               proveedor externo (Hugging Face)
            └─ Supabase (Postgres + pgvector + RLS), vía @readhub/database
```

La mayoría de los flujos (artículos, comentarios, likes, vistas, favoritos)
llaman a los servicios de `@readhub/services` directamente desde los Hooks
usando el cliente de navegador (RLS aplica siempre). Los Route Handlers en
`apps/web/app/api/v1/` existen para las operaciones que **no pueden**
ejecutarse en el navegador —autenticación por cookies, generación de
embeddings (paquetes de Node + `service_role`) y el asistente conversacional
(claves de proveedores de IA)— y son deliberadamente delgados: validan la
solicitud y delegan en el service correspondiente sin duplicar lógica.

### Flujo RAG completo

```
Publicación/edición de artículo
  → trigger de indexación (best-effort, no bloquea al usuario)
  → @readhub/services/embedding.service (extrae texto, genera embedding, upsert en
    article_embeddings)

Consulta del usuario en /chat
  → @readhub/services/vector-search.service (embedding de la consulta + match_article_embeddings)
  → @readhub/ai/context-builder.service (selección, orden, presupuesto de tokens, prompt)
  → @readhub/ai/completion (Hugging Face)
  → @readhub/services/chat.service (respuesta estructurada con fuentes citadas)
```

## Estructura del proyecto

```
readhub/                        (monorepo: npm workspaces + Turborepo)
├── apps/
│   ├── web/                    # la app Next.js
│   │   ├── app/
│   │   │   ├── (auth)/         # login, register
│   │   │   ├── (dashboard)/    # listado, detalle de artículo, upload, chat
│   │   │   └── api/v1/         # auth, articles, chat, reindex
│   │   ├── components/
│   │   │   ├── ui/             # componentes shadcn/ui
│   │   │   ├── chat/           # ventana, mensajes, fuentes citadas
│   │   │   └── ...             # forms, cards, comments, navigation, layout
│   │   ├── hooks/               # useAuth, useArticles, useComments, useLikes,
│   │   │                         # useUpload, useChat
│   │   ├── services/            # article-indexing.service.ts únicamente
│   │   │                         # (fetch a la propia API de esta app — no portable,
│   │   │                         # el resto de servicios vive en packages/services)
│   │   ├── lib/
│   │   │   ├── utils.ts        # utilidades de presentación (cn, formatDate, ...)
│   │   │   ├── api-response.ts # helper de respuestas de error (usa NextResponse)
│   │   │   └── supabase/       # server.ts (cookies) + middleware.ts — Next.js-específicos
│   │   └── .env.local           # credenciales (no versionado)
│   └── mcp/                    # servidor MCP de ReadHub (solo lectura): 10 Tools, 7 Resources,
│   │                             # 5 Prompts sobre @modelcontextprotocol/sdk + stdio — ver
│   │                             # apps/mcp/README.md
├── packages/
│   ├── types/                  # tipos de dominio + database.ts (generado)
│   ├── config/                 # constantes compartidas (embeddings, roles)
│   ├── database/                 # clientes de Supabase reutilizables (browser/admin)
│   ├── ai/                     # embeddings, completion, prompts, extracción de texto
│   │                             # de documentos, context-builder — únicos puntos que
│   │                             # conocen la API de Hugging Face
│   ├── services/                 # lógica de negocio (artículos, comentarios, storage,
│   │                             # auth, embeddings, búsqueda vectorial, chat)
│   └── shared/                   # utilidades framework-agnósticas (validador de artículos)
├── supabase/
│   ├── migrations/               # migraciones SQL (esquema + pgvector)
│   ├── schema.sql                # esquema relacional (vista de referencia)
│   ├── policies.sql              # políticas RLS (vista de referencia)
│   └── seed.sql                   # datos de prueba
├── turbo.json
├── tsconfig.base.json
└── package.json                   # workspaces: ["apps/*", "packages/*"]
```

## Puesta en marcha

1. Copiar `apps/web/.env.example` a `apps/web/.env.local` y completar las credenciales:
   - Proyecto de Supabase (URL, anon key, y la **secret key** `sb_secret_...` de
     Project Settings → API — reemplaza a `service_role`, funciona igual).
   - `HUGGINGFACEHUB_API_TOKEN` (embeddings y respuestas del asistente, nivel gratuito).
2. Instalar dependencias:

   ```bash
   npm install
   ```
3. Levantar el servidor de desarrollo:

   ```bash
   npm run dev
   ```

Abrir [http://localhost:3000](http://localhost:3000).

Sin `SUPABASE_SERVICE_ROLE_KEY`/`HUGGINGFACEHUB_API_TOKEN`, el resto de la
aplicación (artículos, comentarios, likes, auth) funciona con normalidad;
solo la indexación automática y el asistente en `/chat` devuelven un error
controlado, mostrado como mensaje inline en la conversación.

## Estado actual

El sistema RAG está completamente integrado sobre la infraestructura base:
publicación de artículos, indexación automática de embeddings, búsqueda
semántica vectorial (pgvector + HNSW) y un asistente conversacional que
cita sus fuentes. Ver `supabase/migrations/` para el historial completo de
cambios de esquema, incluida la infraestructura vectorial.
