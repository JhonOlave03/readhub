-- ============================================================================
-- Corrección: revocar EXECUTE de PUBLIC en las funciones agregadas
-- ============================================================================
-- `add_public_aggregate_functions.sql` reveocó EXECUTE de `anon`, pero
-- `information_schema.routine_privileges` confirma que estas funciones
-- quedaron con EXECUTE concedido directamente a `PUBLIC` (el comportamiento
-- por defecto de Postgres al crear una función), del cual `anon` también
-- hereda. Mismo problema ya documentado para `is_admin()` en
-- restrict_function_execute_fix.sql, pero en sentido inverso: aquí el
-- otorgamiento por defecto fue a PUBLIC, no a anon/authenticated como
-- privilegios explícitos.

revoke execute on function public.get_article_likes_count(uuid) from public;
revoke execute on function public.has_user_liked_article(uuid) from public;
revoke execute on function public.get_article_views_count(uuid) from public;
revoke execute on function public.get_author_display_name(uuid) from public;

-- Se reconceden explícitamente solo a `authenticated` (ya lo estaban, se
-- repite por idempotencia/claridad).
grant execute on function public.get_article_likes_count(uuid) to authenticated;
grant execute on function public.has_user_liked_article(uuid) to authenticated;
grant execute on function public.get_article_views_count(uuid) to authenticated;
grant execute on function public.get_author_display_name(uuid) to authenticated;
