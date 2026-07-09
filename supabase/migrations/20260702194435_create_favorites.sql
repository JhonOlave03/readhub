-- FAVORITES
-- Artículos guardados por un usuario. Estructura preparada desde el inicio,
-- aunque su funcionalidad se implemente en fases posteriores.
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.favorites is 'Artículos guardados por un usuario.';

create index favorites_article_id_idx on public.favorites (article_id);

alter table public.favorites enable row level security;
