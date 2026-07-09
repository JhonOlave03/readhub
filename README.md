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
  para las respuestas del asistente (ver `lib/ai/embeddings.ts` / `lib/ai/completion.ts` — las
  implementaciones originales con OpenAI/Claude quedaron comentadas ahí mismo, no borradas, por
  si se revierte el cambio)

## Arquitectura

```
UI (components/**)
  └─ Hooks (hooks/*.ts) — estado de cliente, sin lógica de negocio
       └─ Route Handlers (app/api/v1/**/route.ts) — solo para lo que no
       │  puede ejecutarse en el navegador (proveedores de IA, service role)
       └─ Services (services/*.ts) — lógica de negocio, reciben un cliente
          de Supabase inyectable (navegador o servidor)
            └─ lib/ai/* — único punto que conoce la API concreta del
               proveedor externo (Hugging Face)
            └─ Supabase (Postgres + pgvector + RLS)
```

La mayoría de los flujos (artículos, comentarios, likes, vistas, favoritos)
llaman a los `services/*.ts` directamente desde los Hooks usando el cliente
de navegador (RLS aplica siempre). Los Route Handlers en `app/api/v1/`
existen para las operaciones que **no pueden** ejecutarse en el navegador
—autenticación por cookies, generación de embeddings (paquetes de Node +
`service_role`) y el asistente conversacional (claves de proveedores de
IA)— y son deliberadamente delgados: validan la solicitud y delegan en el
service correspondiente sin duplicar lógica.

### Flujo RAG completo

```
Publicación/edición de artículo
  → trigger de indexación (best-effort, no bloquea al usuario)
  → embedding.service.ts (extrae texto, genera embedding, upsert en
    article_embeddings)

Consulta del usuario en /chat
  → vector-search.service.ts (embedding de la consulta + match_article_embeddings)
  → context-builder.service.ts (selección, orden, presupuesto de tokens, prompt)
  → lib/ai/completion.ts (Hugging Face)
  → chat.service.ts (respuesta estructurada con fuentes citadas)
```

## Estructura del proyecto

```
readhub/
├── app/
│   ├── (auth)/              # login, register
│   ├── (dashboard)/         # listado, detalle de artículo, upload, chat
│   └── api/v1/              # auth, articles, chat, reindex
├── components/
│   ├── ui/                  # componentes shadcn/ui
│   ├── chat/                # ventana, mensajes, fuentes citadas
│   └── ...                  # forms, cards, comments, navigation, layout
├── hooks/                   # useAuth, useArticles, useComments, useLikes,
│                             # useUpload, useChat
├── services/                 # lógica de negocio (artículos, comentarios,
│                             # storage, auth, embeddings, indexación,
│                             # búsqueda vectorial, context builder, chat)
├── lib/
│   ├── ai/                  # embeddings, completion, prompts, extracción
│   │                         # de texto de documentos — únicos puntos que
│   │                         # conocen la API de Hugging Face
│   ├── supabase/             # clientes de Supabase (browser/server/admin/middleware)
│   ├── validators/          # esquemas de validación
│   └── constants/           # constantes compartidas (incluye lib/constants/ai.ts)
├── types/                    # tipos de dominio + database.ts (generado)
├── supabase/
│   ├── migrations/           # migraciones SQL (esquema + pgvector)
│   ├── schema.sql            # esquema relacional (vista de referencia)
│   ├── policies.sql          # políticas RLS (vista de referencia)
│   └── seed.sql               # datos de prueba
└── middleware.ts              # refresco de sesión de Supabase Auth
```

## Puesta en marcha

1. Copiar `.env.example` a `.env.local` y completar las credenciales:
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
