-- Buckets de Storage para ReadHub (Flujo 6: publicación de artículos).
-- El código de la app (services/storage.service.ts) sube cada archivo a
-- `{auth.uid()}/{article_id}.ext` dentro de estos buckets y sirve el
-- contenido mediante getPublicUrl, por lo que ambos deben ser públicos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('articles', 'articles', true, 10485760, array[
    'text/plain',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]),
  ('covers', 'covers', true, 5242880, array['image/*'])
on conflict (id) do nothing;

-- articles: solo el propio autor puede subir/actualizar dentro de su carpeta
-- (primer segmento de la ruta = su auth.uid()); lectura pública para poder
-- mostrar/descargar el documento desde la vista del artículo.
create policy "articles_insert_own_folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'articles'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "articles_update_own_folder"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'articles'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'articles'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "articles_public_read"
on storage.objects
for select
using (bucket_id = 'articles');

-- covers: mismas reglas que articles.
create policy "covers_insert_own_folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "covers_update_own_folder"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "covers_public_read"
on storage.objects
for select
using (bucket_id = 'covers');
