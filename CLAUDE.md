# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> The imported file above states this is a modified Next.js (breaking changes vs. training data) —
> read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js-specific code.

## Commands

```bash
npm run dev      # dev server (localhost:3000)
npm run build    # production build (required before `npm run start` — .next from `dev` is not enough)
npm run start    # serve the production build
npm run lint     # eslint (next/core-web-vitals + next/typescript)
npx tsc --noEmit # type-check only
```

There is no test suite in this project (no test script, no test framework configured).

### Supabase

- `supabase/migrations/*.sql` is the source of truth for the schema. `supabase/schema.sql` and `supabase/policies.sql` are hand-maintained **reference copies only** — always update both when a migration changes a table/policy/function, but never treat them as authoritative.
- After any schema change, regenerate `types/database.ts`:
  ```bash
  npx supabase gen types typescript --project-id uwckemssadoqlwqwdrgi > types/database.ts
  ```
- Remote project ref: `uwckemssadoqlwqwdrgi`. Migrations are typically applied via the Supabase MCP tools (`apply_migration`, `execute_sql`, `get_advisors`) rather than the CLI in this workflow.

## Architecture

### Layering

```
components/        presentation only, no data fetching
hooks/              client-side state, calls services/ directly (browser Supabase client)
services/           business logic; every function accepts an injectable SupabaseClient
                     (defaults to the browser client so hooks and Route Handlers share the
                     same logic — Route Handlers pass the server/admin client explicitly)
lib/ai/             the ONLY files that know a specific AI provider's API shape
lib/supabase/       client.ts (browser, anon key), server.ts (cookies, anon key + RLS),
                     admin.ts (service role, bypasses RLS — server-only, never import into
                     "use client" code)
app/api/v1/         Route Handlers — thin, used ONLY for what genuinely cannot run in the
                     browser (see below)
```

### Two parallel data-access paths — read this before "fixing" article CRUD

Most CRUD (articles, comments, likes, views, favorites) is called **directly from hooks using
the browser Supabase client** (`hooks/useArticles.ts`, `useUpload.ts`, `useComments.ts`,
`useLikes.ts` → `services/*.ts` → RLS enforces access). A full REST layer also exists under
`app/api/v1/articles/**` (GET/POST/PUT/DELETE) implementing the same operations, but **the
frontend does not call it** — it's a parallel, currently-unused implementation left over from
an earlier phase of the project. Don't assume article creation/editing goes through
`app/api/v1/articles/route.ts` just because it exists; check the hook first.

Route Handlers under `app/api/v1/` are load-bearing (i.e. actually called by the app) only for:
- `POST /api/v1/chat` — depends on server secrets (AI provider tokens).
- `POST /api/v1/articles/[id]/reindex` — depends on `SUPABASE_SERVICE_ROLE_KEY` and Node-only
  packages (`mammoth`, `unpdf`) that can't run in the browser.
- `/api/v1/auth/*` — cookie-based session handling.

### RAG pipeline

```
publish/edit article (hooks/useUpload.ts)
  → articleIndexingService.triggerReindex() [fire-and-forget fetch, browser-safe]
  → POST /api/v1/articles/[id]/reindex
  → embedding.service.ts: downloads the document from Storage, builds embedding text,
    calls lib/ai/embeddings.ts, upserts into article_embeddings

chat query (app/(dashboard)/chat, hooks/useChat.ts)
  → POST /api/v1/chat → chat.service.ts, which orchestrates:
    vector-search.service.ts (embed query + call match_article_embeddings RPC)
    → context-builder.service.ts (pure function: select/rank/truncate sources, build prompt —
      no I/O, fully unit-testable in isolation)
    → lib/ai/completion.ts → structured ChatResult with cited sources
```

`lib/constants/ai.ts` centralizes every tunable (embedding dimension, similarity thresholds,
max sources, token/char budgets, model defaults) — check there before hardcoding a value in a
service.

### AI provider: Hugging Face (free tier), not OpenAI/Claude

`lib/ai/embeddings.ts` and `lib/ai/completion.ts` were switched from OpenAI/Claude to Hugging
Face. The **original OpenAI/Claude implementations are kept commented out in place** (not
deleted) in both files and in `lib/constants/ai.ts`, specifically to make reverting easy —
if asked to restore Claude/OpenAI, uncomment those blocks and flip the constants back rather
than rewriting from scratch.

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
legacy `service_role` JWT via `@supabase/supabase-js`), `HUGGINGFACEHUB_API_TOKEN`. See
`.env.example` for the full list including optional model overrides.

### Known data gap (not a code bug)

6 of the 7 seeded articles (`supabase/seed.sql`, ids `b0000000-...`) have a `document_path`
that never had a real file uploaded to Storage — reindexing them fails with `"Object not
found"`. Only articles actually published/uploaded through the UI have a real Storage object
and can be indexed.
