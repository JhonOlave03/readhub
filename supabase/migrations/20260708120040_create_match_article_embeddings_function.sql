-- ============================================================================
-- match_article_embeddings — función SQL reutilizable de búsqueda semántica
-- ============================================================================
-- Encapsula la búsqueda por similitud sobre `article_embeddings` para que los
-- futuros Services (vector-search.service.ts) no repliquen la sintaxis de
-- pgvector. Esta fase solo la define; no se invoca todavía desde la
-- aplicación (no existen Services/Route Handlers para ella aún).
--
-- SECURITY INVOKER (por defecto, se omite "security definer" a propósito):
-- a diferencia de las funciones agregadas de solo-lectura de
-- add_public_aggregate_functions.sql —que sí usan SECURITY DEFINER para
-- exponer un valor agregado sin abrir la tabla subyacente—, aquí interesa
-- exactamente lo contrario: que la política RLS "article_embeddings_select_public"
-- se aplique con los privilegios de quien llama a la función. Así, cuando un
-- Route Handler futuro la invoque con el cliente del usuario autenticado,
-- los resultados quedan automáticamente acotados a artículos públicos sin
-- duplicar ese filtro dentro de esta función.
--
-- Similitud: se expone como `1 - distancia_coseno` (rango ~[-1, 1], 1 =
-- idéntico) en lugar de la distancia cruda de `<=>`, para que el futuro
-- Context Builder Service pueda aplicar un umbral de relevancia legible
-- (p. ej. similarity >= 0.75) sin tener que invertir la métrica.
create function public.match_article_embeddings(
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
set search_path = public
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

comment on function public.match_article_embeddings(vector, integer, float) is
  'Búsqueda por similitud coseno sobre article_embeddings. Reutilizable por el futuro vector-search.service.ts; respeta RLS (SECURITY INVOKER), no se invoca todavía desde la aplicación.';

-- Postgres concede EXECUTE a PUBLIC por defecto al crear una función (mismo
-- comportamiento ya corregido para is_admin() y las funciones agregadas, ver
-- restrict_function_execute_fix.sql / restrict_aggregate_functions_execute.sql).
-- Se corrige aquí desde el inicio, en una sola migración.
revoke execute on function public.match_article_embeddings(vector, integer, float) from public;
revoke execute on function public.match_article_embeddings(vector, integer, float) from anon;

grant execute on function public.match_article_embeddings(vector, integer, float) to authenticated;
