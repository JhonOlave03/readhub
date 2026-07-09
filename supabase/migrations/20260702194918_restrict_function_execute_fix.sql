-- Corrección: en Supabase, EXECUTE se concede a anon/authenticated/service_role
-- como privilegios explícitos por defecto al crear la función (no vía PUBLIC),
-- por lo que "revoke ... from public" (migración anterior) no era suficiente.
revoke execute on function public.handle_new_user() from anon, authenticated;
revoke execute on function public.is_admin() from anon, authenticated;
grant execute on function public.is_admin() to authenticated;
