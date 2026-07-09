-- Los buckets `articles` y `covers` son públicos (public = true), por lo que
-- el endpoint /storage/v1/object/public/... sirve los archivos sin evaluar
-- políticas de storage.objects en absoluto. Las políticas *_public_read
-- creadas en 20260704215056_create_storage_buckets.sql eran innecesarias
-- para ese acceso y además habilitaban listar el contenido completo del
-- bucket (advisor de seguridad "Public Bucket Allows Listing"). Se retiran;
-- insert/update/delete (restringidas a la carpeta propia) se mantienen.
drop policy "articles_public_read" on storage.objects;
drop policy "covers_public_read" on storage.objects;
