# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> The imported file above states this is a modified Next.js (breaking changes vs. training data) —
> read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js-specific code.

## Monorepo structure

This is an npm workspaces + Turborepo monorepo (`apps/*`, `packages/*`), all commands run from
the **repo root**, not from `apps/web/`:

```bash
npm run dev         # turbo run dev — Next.js dev server (localhost:3000)
npm run build       # turbo run build — production build (required before `npm run start`)
npm run start       # turbo run start — serve the production build
npm run lint        # turbo run lint — eslint (next/core-web-vitals + next/typescript)
npm run type-check  # turbo run type-check — tsc --noEmit in every package + apps/web
```

There is no test suite in this project (no test script, no test framework configured).

```
apps/
  web/              the Next.js app (only app today). app/, components/, hooks/,
                     services/article-indexing.service.ts, lib/{utils.ts,api-response.ts,
                     supabase/{server.ts,middleware.ts}} — everything genuinely Next.js- or
                     browser-specific that isn't reusable outside this app.
  mcp/               MCP (Model Context Protocol) server exposing ReadHub read-only, over
                     @modelcontextprotocol/sdk + stdio transport: 10 Tools (search/get/list
                     articles, semantic search, RAG chat, multi-article similarity/themes/
                     summary/related-articles/research-context), 7 Resources
                     (readhub://{info,articles,articles/{id},authors,authors/{authorId},
                     categories,stats}), 5 Prompts (summarize/explain/compare articles,
                     generate questions, extract key concepts). Consumes @readhub/services,
                     @readhub/ai, @readhub/database, @readhub/shared, @readhub/types the same
                     way apps/web does — a second, independent consumer of the same
                     packages/*, never importing from apps/web or vice versa. Bundled with
                     tsup (not transpilePackages: no Next.js bundler here) — see
                     apps/mcp/README.md for the full architecture, including why zod is
                     pinned to 3.25.76 and why console.log is redirected to stderr.
packages/
  types/             types/*.ts verbatim — pure type-only, zero runtime deps.
  config/            lib/constants/{ai,roles}.ts verbatim — pure constants.
  database/          Supabase client factories that are NOT Next.js-specific: client.ts
                     (browser, anon key) and admin.ts (service role, bypasses RLS). NOTE:
                     server.ts stays in apps/web/lib/supabase/ (depends on `next/headers`,
                     same reason middleware.ts stays there too).
  ai/                lib/ai/{embeddings,completion,prompts,document-extraction}.ts — the only
                     files that know a specific AI provider's API shape — plus
                     context-builder.service.ts (pure RAG prompt-construction, zero Supabase
                     dependency, moved here for cohesion with prompts.ts).
  services/          article, auth, comment, storage, embedding, vector-search, chat
                     service.ts files — business logic; every function accepts an injectable
                     SupabaseClient (defaults to the browser client from @readhub/database so
                     hooks and Route Handlers share the same logic — Route Handlers pass the
                     server/admin client explicitly).
  shared/            lib/validators/article.ts — the one framework-agnostic utility shared
                     between a hook and a Route Handler today.
```

Every package exports its TypeScript source directly via `"exports": {"./*": "./src/*.ts"}` —
**no package has a `"."` barrel export**. Import a specific file
(`@readhub/services/article.service`), never the whole package. This preserves the exact
per-file import granularity the app already relied on before the monorepo split, and is what
keeps Node-only deps (`mammoth`, `unpdf`, pulled in transitively by
`embedding.service.ts` → `@readhub/ai/document-extraction`) out of the client bundle — verified
empirically after the split, not assumed. `apps/web/next.config.ts` lists every internal
package in `transpilePackages` so Next.js compiles them like local app code (no per-package
build step exists or is needed while `apps/web` is the only consumer).

`services/article-indexing.service.ts` deliberately stayed in `apps/web/services/` and was
**not** extracted into `@readhub/services`: its only job is
`fetch('/api/v1/articles/${id}/reindex')`, a relative-path call to this app's own Route
Handler — not portable business logic.

## Commands

### Supabase

- `supabase/migrations/*.sql` (repo root, not inside any package — it's SQL/CLI-referenced,
  not imported by any TypeScript file) is the source of truth for the schema.
  `supabase/schema.sql` and `supabase/policies.sql` are hand-maintained **reference copies
  only** — always update both when a migration changes a table/policy/function, but never
  treat them as authoritative.
- After any schema change, regenerate `packages/types/src/database.ts`:
  ```bash
  npx supabase gen types typescript --project-id uwckemssadoqlwqwdrgi > packages/types/src/database.ts
  ```
- Remote project ref: `uwckemssadoqlwqwdrgi`. Migrations are typically applied via the Supabase MCP tools (`apply_migration`, `execute_sql`, `get_advisors`) rather than the CLI in this workflow.

## Architecture

### Layering

```
apps/web/components/        presentation only, no data fetching
apps/web/hooks/              client-side state, calls @readhub/services directly (browser Supabase client)
packages/services/           business logic; every function accepts an injectable SupabaseClient
                              (defaults to the browser client from @readhub/database so hooks and
                              Route Handlers share the same logic — Route Handlers pass the
                              server/admin client explicitly)
packages/ai/                 the ONLY files that know a specific AI provider's API shape
packages/database/           client.ts (browser, anon key), admin.ts (service role, bypasses
                              RLS — server-only, never import into "use client" code)
apps/web/lib/supabase/       server.ts (cookies, anon key + RLS) and middleware.ts — stay here,
                              not in packages/database, because both depend on Next.js-only
                              APIs (`next/headers`, `next/server`)
apps/web/app/api/v1/         Route Handlers — thin, used ONLY for what genuinely cannot run in the
                              browser (see below)
```

### Two parallel data-access paths — read this before "fixing" article CRUD

Most CRUD (articles, comments, likes, views, favorites) is called **directly from hooks using
the browser Supabase client** (`apps/web/hooks/useArticles.ts`, `useUpload.ts`, `useComments.ts`,
`useLikes.ts` → `@readhub/services/*.service` → RLS enforces access). A full REST layer also
exists under `apps/web/app/api/v1/articles/**` (GET/POST/PUT/DELETE) implementing the same
operations, but **the frontend does not call it** — it's a parallel, currently-unused
implementation left over from an earlier phase of the project. Don't assume article
creation/editing goes through `apps/web/app/api/v1/articles/route.ts` just because it exists;
check the hook first.

Route Handlers under `apps/web/app/api/v1/` are load-bearing (i.e. actually called by the app) only for:
- `POST /api/v1/chat` — depends on server secrets (AI provider tokens).
- `POST /api/v1/articles/[id]/reindex` — depends on `SUPABASE_SERVICE_ROLE_KEY` and Node-only
  packages (`mammoth`, `unpdf`) that can't run in the browser.
- `/api/v1/auth/*` — cookie-based session handling.

### RAG pipeline

```
publish/edit article (apps/web/hooks/useUpload.ts)
  → articleIndexingService.triggerReindex() [fire-and-forget fetch, browser-safe,
    apps/web/services/article-indexing.service.ts — not a workspace package, see above]
  → POST /api/v1/articles/[id]/reindex
  → @readhub/services/embedding.service: downloads the document from Storage, builds embedding
    text, calls @readhub/ai/embeddings, upserts into article_embeddings

chat query (apps/web/app/(dashboard)/chat, apps/web/hooks/useChat.ts)
  → POST /api/v1/chat → @readhub/services/chat.service, which orchestrates:
    @readhub/services/vector-search.service (embed query + call match_article_embeddings RPC)
    → @readhub/ai/context-builder.service (pure function: select/rank/truncate sources, build
      prompt — no I/O, fully unit-testable in isolation)
    → @readhub/ai/completion → structured ChatResult with cited sources
```

`packages/config/src/ai.ts` centralizes every tunable (embedding dimension, similarity
thresholds, max sources, token/char budgets, model defaults) — check there before hardcoding a
value in a service.

### AI provider: Hugging Face (free tier), not OpenAI/Claude

`packages/ai/src/embeddings.ts` and `packages/ai/src/completion.ts` were switched from
OpenAI/Claude to Hugging Face. The **original OpenAI/Claude implementations are kept commented
out in place** (not deleted) in both files and in `packages/config/src/ai.ts`, specifically to
make reverting easy — if asked to restore Claude/OpenAI, uncomment those blocks and flip the
constants back rather than rewriting from scratch.

Two things that are easy to get wrong when touching this code again:
- **Embeddings must use the `@huggingface/inference` SDK** (`InferenceClient.featureExtraction`),
  not raw `fetch`. Hugging Face's OpenAI-compatible REST router
  (`router.huggingface.co/v1/chat/completions`) explicitly does **not** support
  feature-extraction — only chat. Also, the old classic endpoint
  (`api-inference.huggingface.co`) is decommissioned (DNS no longer resolves).
- **Free-model availability on the HF router rotates.** Several "obvious" instruct models
  (`HuggingFaceH4/zephyr-7b-beta`, `Qwen/Qwen2.5-7B-Instruct`,
  `mistralai/Mistral-7B-Instruct-v0.3`) currently have no inference provider behind them and
  fail at request time, not at config time. If `HUGGINGFACE_CHAT_MODEL` starts failing, test
  candidates empirically against the real API before picking a new default — don't assume a
  well-known model name is actually being served.

The embedding model (`sentence-transformers/all-MiniLM-L6-v2`) outputs 384 dimensions, not
1536 — `article_embeddings.embedding` is `vector(384)` and `match_article_embeddings` is typed
accordingly. Changing embedding provider/model to a different dimension again requires a new
migration (`ALTER COLUMN ... TYPE vector(N)` + drop/recreate the HNSW index + drop/recreate
`match_article_embeddings`, since Postgres can't `ALTER` a function parameter type in place).

### Required environment variables

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
(new-format `sb_secret_...` key from Project Settings → API — works as a drop-in for the
legacy `service_role` JWT via `@supabase/supabase-js`), `HUGGINGFACEHUB_API_TOKEN`. Live in
`apps/web/.env.local` (Next.js only auto-loads `.env*` from its own app directory, not the
monorepo root) — see `apps/web/.env.example` for the full list including optional model
overrides.

### Known data gap (not a code bug)

6 of the 7 seeded articles (`supabase/seed.sql`, ids `b0000000-...`) have a `document_path`
that never had a real file uploaded to Storage — reindexing them fails with `"Object not
found"`. Only articles actually published/uploaded through the UI have a real Storage object
and can be indexed.
