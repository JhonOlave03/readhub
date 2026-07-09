-- ============================================================================
-- ReadHub — Esquema relacional consolidado
-- ============================================================================
-- Este archivo es una vista de referencia y documentación del esquema.
-- La fuente de verdad para construir/reconstruir la base de datos son las
-- migraciones en supabase/migrations/, aplicadas en orden mediante:
--
--   npx supabase db reset       (entorno local)
--   npx supabase db push        (proyecto remoto)
-- ============================================================================

-- Extensiones ----------------------------------------------------------------
create extension if not exists "pgcrypto";
create extension if not exists "vector";
-- Corrección posterior (fase de integración final): "vector" se instaló
-- sin schema explícito y quedó en `public`, inconsistente con el resto de
-- extensiones del proyecto. Se mueve a `extensions` — ver
-- 20260708120050_move_vector_extension_to_extensions_schema.sql.
alter extension vector set schema extensions;

-- PROFILES --------------------------------------------------------------------
-- Relación 1:1 con auth.users: mismo UUID como clave primaria y foránea.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  birth_date date,
  phone text,
  role text not null default 'reader' check (role in ('reader', 'writer', 'admin')),
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'Perfil extendido de cada usuario registrado (1:1 con auth.users).';

alter table public.profiles enable row level security;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ARTICLES ---------------------------------------------------------------------
-- Un usuario (profiles) puede publicar múltiples artículos (1---N).
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  summary text,
  document_path text,
  image_path text,
  created_at timestamptz not null default now(),
  is_public boolean not null default true
);

comment on table public.articles is 'Artículos publicados por los usuarios.';

create index articles_author_id_idx on public.articles (author_id);

alter table public.articles enable row level security;

-- COMMENTS ---------------------------------------------------------------------
-- Cada comentario pertenece a un artículo y a un usuario (1---N desde ambos).
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  comment text not null,
  created_at timestamptz not null default now()
);

comment on table public.comments is 'Comentarios realizados sobre un artículo.';

create index comments_article_id_idx on public.comments (article_id);

alter table public.comments enable row level security;

-- LIKES --------------------------------------------------------------------------
-- Un usuario solamente puede registrar un like por artículo.
create table public.likes (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (article_id, user_id)
);

comment on table public.likes is '"Me gusta" de un usuario sobre un artículo (máximo uno por artículo).';

create index likes_article_id_idx on public.likes (article_id);

alter table public.likes enable row level security;

-- VIEWS ---------------------------------------------------------------------------
-- Cada apertura de un artículo es un evento independiente (no un contador).
create table public.views (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now()
);

comment on table public.views is 'Evento individual de visualización de un artículo (sin contador agregado).';

create index views_article_id_idx on public.views (article_id);

alter table public.views enable row level security;

-- FAVORITES -------------------------------------------------------------------------
-- Artículos guardados por un usuario. Estructura preparada desde el inicio,
-- aunque su funcionalidad se implemente en fases posteriores.
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.favorites is 'Artículos guardados por un usuario.';

create index favorites_article_id_idx on public.favorites (article_id);

alter table public.favorites enable row level security;

-- ARTICLE_EMBEDDINGS -----------------------------------------------------------
-- Infraestructura vectorial para búsqueda semántica (RAG, sesión 4). Tabla
-- dedicada 1:N con articles (soporta múltiples fragmentos/"chunks" por
-- artículo). Ver supabase/migrations/20260708120010_create_article_embeddings.sql
-- para la justificación completa de diseño.
--
-- vector(384), no vector(1536): la columna se creó originalmente para
-- OpenAI text-embedding-3-small (1536 dims); al cambiar a Hugging Face
-- Inference API (sentence-transformers/all-MiniLM-L6-v2, gratuito — ver
-- lib/ai/embeddings.ts) se migró a 384 dims sin pérdida de datos (la tabla
-- estaba vacía) — ver
-- 20260708190000_change_embedding_dimension_to_384.sql.
create table public.article_embeddings (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  chunk_index integer not null default 0,
  content text not null,
  embedding vector(384) not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (article_id, chunk_index)
);

comment on table public.article_embeddings is 'Fragmentos de artículos representados como vectores para búsqueda semántica (RAG).';

create index article_embeddings_article_id_idx on public.article_embeddings (article_id);

alter table public.article_embeddings enable row level security;

-- Índice vectorial HNSW (distancia coseno) — ver
-- 20260708120030_create_article_embeddings_vector_index.sql para la
-- justificación frente a IVFFlat.
create index article_embeddings_embedding_hnsw_idx
  on public.article_embeddings
  using hnsw (embedding vector_cosine_ops);
