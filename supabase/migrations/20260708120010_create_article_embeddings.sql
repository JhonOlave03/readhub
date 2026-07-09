-- ============================================================================
-- article_embeddings — almacenamiento vectorial para búsqueda semántica
-- ============================================================================
-- Contexto (ReadHub_sesion4.md): esta fase solo prepara la infraestructura de
-- pgvector. No genera embeddings, no indexa artículos y no implementa
-- Services/Hooks/Route Handlers — eso corresponde a fases posteriores.
--
-- Decisión de diseño: tabla dedicada `article_embeddings` (1:N con
-- `articles`) en lugar de una columna `embedding` directamente en
-- `articles`. Motivos:
--   - El contenido de un artículo vive en Storage (`articles.document_path`),
--     no en una columna de texto; un artículo largo (PDF/DOCX) no se
--     representa bien con un único vector, así que el modelo necesita
--     soportar múltiples fragmentos ("chunks") por artículo desde el inicio.
--     Forzar 1 embedding por fila de `articles` habría requerido una
--     migración estructural en cuanto se implemente el chunking real.
--   - Desacopla el ciclo de vida del embedding del de la fila del artículo:
--     reindexar (5.3, "actualización automática al editar") se resuelve
--     borrando e insertando filas en esta tabla, sin tocar `articles`.
--   - Permite indexar/borrar de forma independiente y mantener `articles`
--     liviana para las consultas que no necesitan el vector.
--
-- `chunk_index` [+ UNIQUE(article_id, chunk_index)]: reserva desde ya la
-- posición del fragmento dentro del documento. Con un solo chunk por
-- artículo (caso inicial) simplemente vale 0; cuando se implemente el
-- chunking real no hace falta alterar el esquema.
--
-- `content`: texto del fragmento que generó el embedding. Se persiste junto
-- al vector (no se vuelve a leer Storage en cada consulta) porque el futuro
-- Context Builder Service necesita el texto exacto para citar la fuente y
-- construir el contexto — releer y re-trocear el documento en cada búsqueda
-- no garantizaría la misma alineación texto↔vector.
--
-- `metadata jsonb`: campo de extensión de bajo costo pedido explícitamente
-- por el alcance ("evolucionar el sistema sin requerir cambios estructurales
-- importantes"). Sin esto, cualquier atributo adicional de un chunk (p. ej.
-- encabezado de sección, proveedor/versión del modelo de embedding) exigiría
-- una nueva migración ALTER TABLE.
--
-- Dimensión del vector: se fija en 1536 (compatible con los proveedores de
-- embeddings de propósito general más comunes, p. ej. OpenAI
-- text-embedding-3-small/ada-002). pgvector exige una dimensión fija por
-- columna para poder indexarla (HNSW/IVFFlat); si en una fase posterior se
-- elige un proveedor con otra dimensión, se resolverá con una migración
-- dedicada (ALTER COLUMN + reindexado), no se prevé aquí.
create table public.article_embeddings (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  chunk_index integer not null default 0,
  content text not null,
  embedding vector(1536) not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (article_id, chunk_index)
);

comment on table public.article_embeddings is
  'Fragmentos de artículos representados como vectores para búsqueda semántica (RAG). Ninguna fila se genera todavía; la infraestructura queda lista para los Services de indexación de una fase posterior.';

comment on column public.article_embeddings.chunk_index is
  'Posición del fragmento dentro del documento del artículo (0 = primer/único fragmento). Junto con el UNIQUE(article_id, chunk_index) evita embeddings duplicados por reindexaciones concurrentes.';

comment on column public.article_embeddings.content is
  'Texto exacto del fragmento que produjo el embedding; se persiste para citar la fuente sin releer Storage en cada consulta.';

comment on column public.article_embeddings.embedding is
  'Vector de 1536 dimensiones (proveedor de embeddings a definir en fase posterior).';

comment on column public.article_embeddings.metadata is
  'Atributos adicionales del fragmento (p. ej. encabezado de sección, modelo de embedding usado). Evita migraciones estructurales para futuras ampliaciones del sistema RAG.';

-- Índice sobre la FK: soporta los lookups por artículo que necesitarán los
-- futuros Services (obtener/borrar todos los chunks de un artículo al
-- reindexar) y el JOIN usado por la política RLS de SELECT (siguiente
-- migración). Mismo patrón que articles_author_id_idx / views_article_id_idx.
create index article_embeddings_article_id_idx on public.article_embeddings (article_id);

alter table public.article_embeddings enable row level security;
