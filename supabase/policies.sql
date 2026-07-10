-- ============================================================================
-- ReadHub — Políticas RLS (vista de referencia)
-- ============================================================================
-- Este archivo documenta las políticas Row Level Security del proyecto.
-- La fuente de verdad es la migración:
--   supabase/migrations/20260701100007_create_rls_policies.sql
-- ============================================================================

-- Helper: ¿el usuario autenticado tiene rol admin?
create function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- PROFILES --------------------------------------------------------------------
-- Cada usuario únicamente puede ver y modificar su perfil.
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ARTICLES ---------------------------------------------------------------------
-- SELECT: todos pueden leer artículos públicos.
create policy "articles_select_public"
  on public.articles for select
  using (is_public = true);

-- INSERT: solo usuarios autenticados (como autores de su propio artículo).
create policy "articles_insert_authenticated"
  on public.articles for insert
  to authenticated
  with check (author_id = auth.uid());

-- UPDATE: solo el autor.
create policy "articles_update_author"
  on public.articles for update
  to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

-- DELETE: solo el autor.
create policy "articles_delete_author"
  on public.articles for delete
  to authenticated
  using (author_id = auth.uid());

-- COMMENTS ---------------------------------------------------------------------
-- Leer todos.
create policy "comments_select_all"
  on public.comments for select
  using (true);

-- Crear autenticado.
create policy "comments_insert_authenticated"
  on public.comments for insert
  to authenticated
  with check (user_id = auth.uid());

-- Editar solo autor.
create policy "comments_update_author"
  on public.comments for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Eliminar autor o admin.
create policy "comments_delete_author_or_admin"
  on public.comments for delete
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- LIKES --------------------------------------------------------------------------
-- Insert: solo autenticado.
create policy "likes_insert_authenticated"
  on public.likes for insert
  to authenticated
  with check (user_id = auth.uid());

-- Delete: solo propietario.
create policy "likes_delete_owner"
  on public.likes for delete
  to authenticated
  using (user_id = auth.uid());

-- Nota: la especificación no define política de SELECT para esta tabla.
-- Por decisión explícita del usuario, no se crea ninguna: la tabla queda
-- sin lectura expuesta (ni pública ni propia) hasta que se defina lo
-- contrario.

-- VIEWS ---------------------------------------------------------------------------
-- Insert: usuarios autenticados.
create policy "views_insert_authenticated"
  on public.views for insert
  to authenticated
  with check (user_id = auth.uid());

-- Select: solo administradores o el autor del artículo.
create policy "views_select_admin_or_author"
  on public.views for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.articles
      where articles.id = views.article_id
        and articles.author_id = auth.uid()
    )
  );

-- FAVORITES -------------------------------------------------------------------------
-- Select: solo el propietario.
create policy "favorites_select_owner"
  on public.favorites for select
  to authenticated
  using (user_id = auth.uid());

-- Insert: solo el propietario.
create policy "favorites_insert_owner"
  on public.favorites for insert
  to authenticated
  with check (user_id = auth.uid());

-- Delete: solo el propietario.
create policy "favorites_delete_owner"
  on public.favorites for delete
  to authenticated
  using (user_id = auth.uid());

-- ARTICLE_EMBEDDINGS ------------------------------------------------------------
-- Fuente de verdad: supabase/migrations/20260708120020_create_article_embeddings_policies.sql
-- Select: la visibilidad de un fragmento hereda la del artículo (mismo
-- criterio que articles_select_public). Sin políticas de INSERT/UPDATE/DELETE
-- a propósito: la escritura es responsabilidad de un proceso del sistema
-- (service role), no de usuarios finales.
create policy "article_embeddings_select_public"
  on public.article_embeddings for select
  using (
    exists (
      select 1
      from public.articles
      where articles.id = article_embeddings.article_id
        and articles.is_public = true
    )
  );

-- PERMISOS DE FUNCIONES -----------------------------------------------------
-- Postgres/Supabase conceden EXECUTE a anon/authenticated/service_role por
-- defecto al crear una función. Ninguna de estas dos debe llamarse
-- directamente desde la API:
-- - handle_new_user: solo se ejecuta como trigger de auth.users.
-- - is_admin: solo se usa dentro de las políticas RLS (rol authenticated).
revoke execute on function public.handle_new_user() from anon, authenticated;
revoke execute on function public.is_admin() from anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- FUNCIONES AGREGADAS DE SOLO LECTURA ----------------------------------------
-- Fuente de verdad: supabase/migrations/20260703090000_add_public_aggregate_functions.sql
-- y 20260703090500_restrict_aggregate_functions_execute.sql.
--
-- `likes` no tiene política de SELECT, `views` solo permite SELECT al autor
-- o a un admin, y `profiles` no expone nombre de otros usuarios (ni tiene
-- columna de nombre). Estas funciones SECURITY DEFINER exponen únicamente el
-- valor agregado/derivado necesario para el listado y detalle de artículos,
-- sin añadir políticas RLS públicas sobre las tablas ni exponer sus filas.
-- Igual que is_admin, Postgres concede EXECUTE a PUBLIC por defecto al
-- crear la función: se revoca explícitamente y se concede solo a
-- `authenticated`.
create function public.get_article_likes_count(p_article_id uuid)
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*) from public.likes where article_id = p_article_id;
$$;

create function public.has_user_liked_article(p_article_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.likes
    where article_id = p_article_id
      and user_id = auth.uid()
  );
$$;

create function public.get_article_views_count(p_article_id uuid)
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*) from public.views where article_id = p_article_id;
$$;

create function public.get_author_display_name(p_author_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select split_part(email, '@', 1) from auth.users where id = p_author_id;
$$;

revoke execute on function public.get_article_likes_count(uuid) from public;
revoke execute on function public.has_user_liked_article(uuid) from public;
revoke execute on function public.get_article_views_count(uuid) from public;
revoke execute on function public.get_author_display_name(uuid) from public;

grant execute on function public.get_article_likes_count(uuid) to authenticated;
grant execute on function public.has_user_liked_article(uuid) to authenticated;
grant execute on function public.get_article_views_count(uuid) to authenticated;
grant execute on function public.get_author_display_name(uuid) to authenticated;

-- BÚSQUEDA VECTORIAL (RAG, sesión 4) -----------------------------------------
-- Fuente de verdad: supabase/migrations/20260708120040_create_match_article_embeddings_function.sql,
-- corregida por 20260708120060_fix_match_article_embeddings_search_path.sql
-- (search_path incluye "extensions" desde que 20260708120050 movió la
-- extensión "vector" fuera de `public`; sin esto el operador `<=>` deja de
-- resolverse dentro de la función) y por
-- 20260708190000_change_embedding_dimension_to_384.sql (vector(1536) ->
-- vector(384) al cambiar el proveedor de embeddings de OpenAI a Hugging
-- Face — ver lib/ai/embeddings.ts).
-- A diferencia de las funciones agregadas anteriores, esta NO usa SECURITY
-- DEFINER: se ejecuta con los privilegios de quien llama, de modo que la
-- política "article_embeddings_select_public" filtra los resultados
-- automáticamente.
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

-- GRANTS DE TABLA PARA LA DATA API (anon / authenticated) --------------------
-- Fuente de verdad: supabase/migrations/20260710120000_grant_data_api_table_privileges.sql
--
-- Las políticas RLS de arriba nunca estuvieron acompañadas de un GRANT de
-- tabla explícito: funcionaba porque versiones antiguas de la CLI de
-- Supabase auto-exponían las tablas nuevas a estos roles por defecto
-- (`auto_expose_new_tables`, ver supabase/config.toml — ese flag se elimina
-- el 2026-10-30). Sin GRANT de tabla, PostgREST responde 403 antes incluso
-- de evaluar RLS, sin importar qué tan permisiva sea la política. Cada
-- GRANT de abajo refleja exactamente el alcance que las políticas de arriba
-- ya declaraban como intención (mismo rol/misma operación), no amplía ni
-- reduce ningún acceso.
grant select, update on public.profiles to authenticated;

grant select on public.articles to anon, authenticated;
grant insert, update, delete on public.articles to authenticated;

grant select on public.comments to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;

-- likes: sin SELECT a propósito (ver nota más arriba: "la tabla queda sin
-- lectura expuesta ... hasta que se defina lo contrario").
grant insert, delete on public.likes to authenticated;

grant select, insert on public.views to authenticated;

grant select, insert, delete on public.favorites to authenticated;

grant select on public.article_embeddings to anon, authenticated;
