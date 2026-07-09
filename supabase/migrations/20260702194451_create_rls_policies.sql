-- ============================================================================
-- Políticas RLS
-- ============================================================================
-- Todas las tablas ya tienen RLS habilitado (ver migraciones anteriores).
-- Sin políticas, el acceso es denegado por defecto; este archivo añade
-- exactamente las reglas descritas en la especificación.

-- Helper: ¿el usuario autenticado tiene rol admin?
create function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- PROFILES --------------------------------------------------------------------
-- Cada usuario únicamente puede ver y modificar su perfil.
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ARTICLES ---------------------------------------------------------------------
-- SELECT: todos pueden leer artículos públicos.
create policy "articles_select_public"
  on public.articles for select
  using (is_public = true);

-- INSERT: solo usuarios autenticados (como autores de su propio artículo).
create policy "articles_insert_authenticated"
  on public.articles for insert
  to authenticated
  with check (author_id = auth.uid());

-- UPDATE: solo el autor.
create policy "articles_update_author"
  on public.articles for update
  to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

-- DELETE: solo el autor.
create policy "articles_delete_author"
  on public.articles for delete
  to authenticated
  using (author_id = auth.uid());

-- COMMENTS ---------------------------------------------------------------------
-- Leer todos.
create policy "comments_select_all"
  on public.comments for select
  using (true);

-- Crear autenticado.
create policy "comments_insert_authenticated"
  on public.comments for insert
  to authenticated
  with check (user_id = auth.uid());

-- Editar solo autor.
create policy "comments_update_author"
  on public.comments for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Eliminar autor o admin.
create policy "comments_delete_author_or_admin"
  on public.comments for delete
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- LIKES --------------------------------------------------------------------------
-- Insert: solo autenticado.
create policy "likes_insert_authenticated"
  on public.likes for insert
  to authenticated
  with check (user_id = auth.uid());

-- Delete: solo propietario.
create policy "likes_delete_owner"
  on public.likes for delete
  to authenticated
  using (user_id = auth.uid());

-- Nota: la especificación no define política de SELECT para esta tabla.
-- Por decisión explícita, no se crea ninguna: la tabla queda sin lectura
-- expuesta (ni pública ni propia) hasta que se defina lo contrario.

-- VIEWS ---------------------------------------------------------------------------
-- Insert: usuarios autenticados.
create policy "views_insert_authenticated"
  on public.views for insert
  to authenticated
  with check (user_id = auth.uid());

-- Select: solo administradores o el autor del artículo.
create policy "views_select_admin_or_author"
  on public.views for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.articles
      where articles.id = views.article_id
        and articles.author_id = auth.uid()
    )
  );

-- FAVORITES -------------------------------------------------------------------------
-- Select: solo el propietario.
create policy "favorites_select_owner"
  on public.favorites for select
  to authenticated
  using (user_id = auth.uid());

-- Insert: solo el propietario.
create policy "favorites_insert_owner"
  on public.favorites for insert
  to authenticated
  with check (user_id = auth.uid());

-- Delete: solo el propietario.
create policy "favorites_delete_owner"
  on public.favorites for delete
  to authenticated
  using (user_id = auth.uid());
