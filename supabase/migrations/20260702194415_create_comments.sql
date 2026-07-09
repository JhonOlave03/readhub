-- COMMENTS
-- Cada comentario pertenece a un artículo y a un usuario (1---N desde ambos).
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  comment text not null,
  created_at timestamptz not null default now()
);

comment on table public.comments is 'Comentarios realizados sobre un artículo.';

create index comments_article_id_idx on public.comments (article_id);

alter table public.comments enable row level security;
