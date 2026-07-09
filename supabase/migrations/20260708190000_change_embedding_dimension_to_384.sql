-- ============================================================================
-- Cambio de proveedor de embeddings: OpenAI -> Hugging Face (gratuito)
-- ============================================================================
-- sentence-transformers/all-MiniLM-L6-v2 (Hugging Face Inference API, nivel
-- gratuito — ver lib/ai/embeddings.ts) produce vectores de 384 dimensiones,
-- no 1536 como text-embedding-3-small (OpenAI). article_embeddings.embedding
-- tiene 0 filas en este momento, así que este cambio de tipo no destruye
-- datos reales — pero de todos modos requiere recrear la columna y el
-- índice HNSW, que son específicos de la dimensión del vector.

drop index if exists public.article_embeddings_embedding_hnsw_idx;

alter table public.article_embeddings
  alter column embedding type vector(384);

create index article_embeddings_embedding_hnsw_idx
  on public.article_embeddings
  using hnsw (embedding vector_cosine_ops);

-- match_article_embeddings recibe query_embedding vector(1536) en su firma;
-- Postgres no permite ALTER de un parámetro de función, así que se recrea
-- completa. Mismo cuerpo, mismo search_path y mismos permisos que
-- 20260708174511_fix_match_article_embeddings_search_path.sql — único
-- cambio: vector(1536) -> vector(384) en el parámetro de entrada.
drop function if exists public.match_article_embeddings(vector, integer, float);

create function public.match_article_embeddings(
  query_embedding vector(384),
  match_count integer default 5,
  similarity_threshold float default 0.0
)
returns table (
  id uuid,
  article_id uuid,
  chunk_index integer,
  content text,
  metadata jsonb,
  similarity float
)
language sql
set search_path = public, extensions
stable
as $$
  select
    ae.id,
    ae.article_id,
    ae.chunk_index,
    ae.content,
    ae.metadata,
    1 - (ae.embedding <=> query_embedding) as similarity
  from public.article_embeddings ae
  where 1 - (ae.embedding <=> query_embedding) >= similarity_threshold
  order by ae.embedding <=> query_embedding
  limit match_count;
$$;

revoke execute on function public.match_article_embeddings(vector, integer, float) from public;
revoke execute on function public.match_article_embeddings(vector, integer, float) from anon;

grant execute on function public.match_article_embeddings(vector, integer, float) to authenticated;
