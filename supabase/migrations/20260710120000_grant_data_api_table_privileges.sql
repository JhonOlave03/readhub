-- ============================================================================
-- GRANTs de tabla para los roles de la Data API (anon / authenticated)
-- ============================================================================
-- Causa raíz: las migraciones anteriores definieron políticas RLS para cada
-- tabla (20260702194451_create_rls_policies.sql,
-- 20260708120020_create_article_embeddings_policies.sql) pero nunca un
-- GRANT explícito de tabla para `anon`/`authenticated`. Funcionaba porque
-- versiones antiguas de la CLI de Supabase auto-exponían las tablas nuevas a
-- esos roles por defecto (ver `auto_expose_new_tables`, comentado en
-- supabase/config.toml). La CLI actual ya no lo hace por defecto — es el
-- "nuevo default de la nube", y ese flag se elimina definitivamente el
-- 2026-10-30 según el propio config.toml. Sin GRANT de tabla, PostgREST
-- responde 403 antes incluso de evaluar RLS, sin importar qué tan permisiva
-- sea la política.
--
-- Confirmado en vivo contra un `supabase start && supabase db reset`
-- limpio: ninguna tabla de `public` tenía SELECT/INSERT/UPDATE/DELETE
-- otorgado a `anon`/`authenticated` (verificado contra
-- information_schema.role_table_grants), lo que rompía por ejemplo
-- GET /rest/v1/profiles (usado por authService.getCurrentUser) con 403 aun
-- con credenciales válidas y la policy "profiles_select_own" correcta.
--
-- Cada GRANT de abajo refleja exactamente el alcance que las políticas RLS
-- ya declaraban como intención (mismo rol/mismo tipo de operación) — no
-- amplía ni reduce ningún acceso, solo permite que PostgREST llegue a
-- evaluar las políticas que ya existían.

-- PROFILES: solo el propio usuario (policies "profiles_select_own" /
-- "profiles_update_own", ambas "to authenticated"). Sin INSERT: la fila la
-- crea el trigger handle_new_user (SECURITY DEFINER), que no necesita este
-- grant. Sin DELETE: no existe ninguna policy de delete para esta tabla.
grant select, update on public.profiles to authenticated;

-- ARTICLES: SELECT público (policy "articles_select_public" sin "to" ->
-- anon + authenticated); INSERT/UPDATE/DELETE solo autenticado, como autor
-- (policies "articles_insert_authenticated" / "_update_author" /
-- "_delete_author").
grant select on public.articles to anon, authenticated;
grant insert, update, delete on public.articles to authenticated;

-- COMMENTS: SELECT público (policy "comments_select_all" sin "to" -> anon +
-- authenticated); INSERT/UPDATE/DELETE solo autenticado (policies
-- "comments_insert_authenticated" / "_update_author" /
-- "_delete_author_or_admin").
grant select on public.comments to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;

-- LIKES: sin SELECT a propósito (ver 20260702194451_create_rls_policies.sql:
-- "la tabla queda sin lectura expuesta ... hasta que se defina lo
-- contrario" — no se otorga este grant para no revertir esa decisión ya
-- documentada). Solo INSERT/DELETE del propio usuario.
grant insert, delete on public.likes to authenticated;

-- VIEWS: SELECT restringido a autenticado (admin o autor del artículo,
-- policy "views_select_admin_or_author" con "to authenticated" explícito,
-- sin anon). INSERT solo autenticado.
grant select, insert on public.views to authenticated;

-- FAVORITES: todo restringido al propio usuario autenticado (policies
-- "favorites_select_owner" / "_insert_owner" / "_delete_owner", todas "to
-- authenticated").
grant select, insert, delete on public.favorites to authenticated;

-- ARTICLE_EMBEDDINGS: SELECT público, hereda la visibilidad del artículo
-- (policy "article_embeddings_select_public" sin "to" -> anon +
-- authenticated). Sin INSERT/UPDATE/DELETE: la generación de embeddings
-- corre con la service_role key (bypassa RLS y GRANTs) — no hay ningún
-- flujo de usuario final que escriba en esta tabla directamente.
grant select on public.article_embeddings to anon, authenticated;
