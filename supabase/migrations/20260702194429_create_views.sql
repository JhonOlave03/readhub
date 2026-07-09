-- VIEWS
-- Cada apertura de un artículo es un evento independiente (no un contador).
create table public.views (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now()
);

comment on table public.views is 'Evento individual de visualización de un artículo (sin contador agregado).';

create index views_article_id_idx on public.views (article_id);

alter table public.views enable row level security;
