-- Revierte 20260704230200_remove_unnecessary_storage_read_policies.sql.
-- Verificado en vivo: aunque el GET público (bucket public=true) no evalúa
-- RLS, el endpoint autenticado de Storage (usado por delete/update/upsert)
-- SÍ necesita localizar la fila vía una política de SELECT antes de aplicar
-- su propia política de DELETE/UPDATE; sin ella, delete/upsert fallan con
-- 403 "Access denied" aunque la política de DELETE sea correcta. Se
-- restauran ambas políticas de lectura pública.
create policy "articles_public_read"
on storage.objects
for select
using (bucket_id = 'articles');

create policy "covers_public_read"
on storage.objects
for select
using (bucket_id = 'covers');
