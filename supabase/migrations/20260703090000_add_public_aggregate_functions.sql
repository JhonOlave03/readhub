-- ============================================================================
-- Funciones de solo lectura para datos agregados requeridos por el MVP
-- ============================================================================
-- Contexto (hallado al implementar services/*.ts contra las políticas RLS
-- existentes):
--   - `likes` no tiene ninguna política de SELECT (decisión explícita de la
--     sesión anterior, ver create_rls_policies.sql).
--   - `views` solo permite SELECT al autor del artículo o a un admin.
--   - `profiles` solo permite SELECT de la fila propia, y no tiene ninguna
--     columna de nombre; el email vive en `auth.users`, fuera del schema
--     expuesto por la API (`schemas = ["public", "graphql_public"]`).
--
-- Sin estas lecturas, el listado y detalle de artículos no puede mostrar
-- "Cantidad de Me gusta", "Número de visualizaciones" ni "Autor", requeridos
-- explícitamente por el MVP.
--
-- En vez de añadir políticas RLS públicas sobre las tablas (lo que expondría
-- fila por fila quién dio like/vio qué artículo y cuándo), se añaden
-- funciones SECURITY DEFINER de solo lectura que devuelven únicamente el
-- valor agregado o derivado necesario — mismo patrón que la función
-- `is_admin()` ya existente. No se modifica ninguna política RLS existente.

create function public.get_article_likes_count(p_article_id uuid)
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*) from public.likes where article_id = p_article_id;
$$;

comment on function public.get_article_likes_count(uuid) is
  'Cantidad total de "Me gusta" de un artículo, sin exponer las filas de la tabla likes.';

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

comment on function public.has_user_liked_article(uuid) is
  'Indica si el usuario autenticado ya dio "Me gusta" al artículo.';

create function public.get_article_views_count(p_article_id uuid)
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*) from public.views where article_id = p_article_id;
$$;

comment on function public.get_article_views_count(uuid) is
  'Cantidad total de visualizaciones de un artículo, visible para cualquier autenticado (no solo autor/admin).';

create function public.get_author_display_name(p_author_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select split_part(email, '@', 1) from auth.users where id = p_author_id;
$$;

comment on function public.get_author_display_name(uuid) is
  'Nombre a mostrar de un autor, derivado del email (el formulario de registro no recolecta nombre real, ver ReadHub_sesion3.md Flujo 2).';

-- Supabase concede EXECUTE a anon/authenticated/service_role por defecto al
-- crear una función (ver restrict_function_execute_fix.sql). La aplicación
-- exige sesión activa en toda pantalla (Flujo 1), así que se revoca de
-- `anon` y se conserva solo para `authenticated`.
revoke execute on function public.get_article_likes_count(uuid) from anon;
revoke execute on function public.has_user_liked_article(uuid) from anon;
revoke execute on function public.get_article_views_count(uuid) from anon;
revoke execute on function public.get_author_display_name(uuid) from anon;

grant execute on function public.get_article_likes_count(uuid) to authenticated;
grant execute on function public.has_user_liked_article(uuid) to authenticated;
grant execute on function public.get_article_views_count(uuid) to authenticated;
grant execute on function public.get_author_display_name(uuid) to authenticated;
