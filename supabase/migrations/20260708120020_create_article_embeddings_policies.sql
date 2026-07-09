-- ============================================================================
-- Políticas RLS — article_embeddings
-- ============================================================================
-- `article_embeddings` ya tiene RLS habilitado (migración anterior); sin
-- políticas, el acceso queda denegado por defecto.
--
-- SELECT: la visibilidad de un fragmento hereda exactamente la del artículo
-- al que pertenece — mismo criterio que "articles_select_public"
-- (is_public = true), sin restricción de rol (igual que dicha política).
-- Así, cuando en una fase posterior un Route Handler ejecute la función de
-- búsqueda por similitud usando el cliente del usuario (no service role),
-- las filas devueltas ya estarán filtradas por RLS sin duplicar esta lógica
-- dentro de la función SQL.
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

-- INSERT/UPDATE/DELETE: sin políticas a propósito. La generación de
-- embeddings es un proceso del sistema (Service ejecutado con la service
-- role key, que evade RLS), no una acción de usuarios finales; no existe
-- ningún flujo en el que un usuario autenticado deba escribir en esta tabla
-- directamente. Mismo criterio ya usado en el proyecto para "likes" (sin
-- política de SELECT porque no hay caso de uso que la requiera).
