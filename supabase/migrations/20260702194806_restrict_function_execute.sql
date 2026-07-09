-- Los linters de seguridad de Supabase marcaron handle_new_user() e is_admin()
-- como ejecutables públicamente vía RPC (Postgres concede EXECUTE a PUBLIC al
-- crear una función). Ninguna debe llamarse directamente desde la API:
-- - handle_new_user solo debe ejecutarse como trigger de auth.users.
-- - is_admin solo debe usarse dentro de las políticas RLS (rol authenticated).
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
