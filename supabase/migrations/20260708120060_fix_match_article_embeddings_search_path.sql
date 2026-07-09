-- ============================================================================
-- Corrección: search_path de match_article_embeddings tras mover "vector"
-- ============================================================================
-- La migración anterior (move_vector_extension_to_extensions_schema) movió
-- la extensión "vector" —y con ella el operador `<=>` y la clase de
-- operador vector_cosine_ops— al schema `extensions`.
-- match_article_embeddings tenía `set search_path = public` (sin
-- `extensions`), así que dejó de poder resolver `<=>` dentro de la
-- función, rompiendo la búsqueda por similitud
-- (error real reproducido en producción durante esta validación:
-- "operator does not exist: extensions.vector <=> extensions.vector").
--
-- Se recrea la función con `extensions` agregado al search_path. Firma,
-- cuerpo y permisos quedan idénticos a
-- 20260708120040_create_match_article_embeddings_function.sql — validado
-- de nuevo con vectores sintéticos tras este cambio (ver informe técnico
-- de la fase de integración final).
create or replace function public.match_article_embeddings(
  query_embedding vector(1536),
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
