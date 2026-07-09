-- Permite al autor eliminar sus propios archivos en los buckets de Storage
-- (mismo criterio que insert/update: primer segmento de la ruta = su auth.uid()).
create policy "articles_delete_own_folder"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'articles'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "covers_delete_own_folder"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
