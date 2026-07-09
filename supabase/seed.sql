-- ============================================================================
-- ReadHub — Datos de prueba (seed)
-- ============================================================================
-- Pensado para entorno de desarrollo LOCAL (`npx supabase db reset`), que
-- recrea la base desde cero aplicando las migraciones y luego este archivo.
-- No debe ejecutarse contra un proyecto remoto/productivo: inserta filas
-- directamente en `auth.users`/`auth.identities`, algo que en un proyecto
-- real se hace mediante la Admin API de Supabase Auth, no por SQL directo.
--
-- Credenciales de los usuarios de prueba (mismo password para todos):
--   Password: ReadHub123!
--
--   admin@readhub.test    -> role: admin
--   writer1@readhub.test  -> role: writer  (autor de artículos 1-3)
--   writer2@readhub.test  -> role: writer  (autor de artículos 4-6)
--   reader1@readhub.test  -> role: reader
--   reader2@readhub.test  -> role: reader
-- ============================================================================

-- ----------------------------------------------------------------------------
-- USUARIOS DE PRUEBA (auth.users + auth.identities)
-- ----------------------------------------------------------------------------
-- Insertar en auth.users dispara el trigger `on_auth_user_created`, que crea
-- automáticamente la fila correspondiente en public.profiles (con role
-- 'reader' por defecto). El role real se ajusta más abajo con UPDATE.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001',
   'authenticated', 'authenticated', 'admin@readhub.test', crypt('ReadHub123!', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}', '{}',
   now() - interval '60 days', now() - interval '60 days', '', '', '', ''),

  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002',
   'authenticated', 'authenticated', 'writer1@readhub.test', crypt('ReadHub123!', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}', '{}',
   now() - interval '45 days', now() - interval '45 days', '', '', '', ''),

  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003',
   'authenticated', 'authenticated', 'writer2@readhub.test', crypt('ReadHub123!', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}', '{}',
   now() - interval '40 days', now() - interval '40 days', '', '', '', ''),

  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004',
   'authenticated', 'authenticated', 'reader1@readhub.test', crypt('ReadHub123!', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}', '{}',
   now() - interval '30 days', now() - interval '30 days', '', '', '', ''),

  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000005',
   'authenticated', 'authenticated', 'reader2@readhub.test', crypt('ReadHub123!', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}', '{}',
   now() - interval '20 days', now() - interval '20 days', '', '', '', '');

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email),
  'email', u.created_at, u.created_at, u.created_at
from auth.users u
where u.id in (
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000003',
  'a0000000-0000-0000-0000-000000000004',
  'a0000000-0000-0000-0000-000000000005'
);

-- Ajustar el role y datos de perfil (el trigger ya creó la fila con role='reader').
update public.profiles set role = 'admin', birth_date = '1988-04-12', phone = '+34600000001'
  where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'writer', birth_date = '1992-09-23', phone = '+34600000002'
  where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set role = 'writer', birth_date = '1990-01-15', phone = '+34600000003'
  where id = 'a0000000-0000-0000-0000-000000000003';
update public.profiles set birth_date = '2000-06-30', phone = '+34600000004'
  where id = 'a0000000-0000-0000-0000-000000000004';
update public.profiles set birth_date = '1998-11-02', phone = '+34600000005'
  where id = 'a0000000-0000-0000-0000-000000000005';

-- ----------------------------------------------------------------------------
-- ARTICLES
-- ----------------------------------------------------------------------------
insert into public.articles (id, author_id, title, summary, document_path, image_path, created_at, is_public)
values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'Introducción a PostgreSQL', 'Conceptos básicos del motor de base de datos relacional.',
   'articles/a0000000-0000-0000-0000-000000000002/b0000000-0000-0000-0000-000000000001.md',
   'covers/a0000000-0000-0000-0000-000000000002/b0000000-0000-0000-0000-000000000001.jpg',
   now() - interval '25 days', true),

  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'Row Level Security explicado', 'Cómo funcionan las políticas RLS en Postgres y Supabase.',
   'articles/a0000000-0000-0000-0000-000000000002/b0000000-0000-0000-0000-000000000002.md',
   'covers/a0000000-0000-0000-0000-000000000002/b0000000-0000-0000-0000-000000000002.jpg',
   now() - interval '18 days', true),

  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002',
   'Borrador: ideas sueltas', 'Notas privadas, aún sin publicar.',
   'articles/a0000000-0000-0000-0000-000000000002/b0000000-0000-0000-0000-000000000003.md',
   null,
   now() - interval '2 days', false),

  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000003',
   'Next.js 15 y App Router', 'Novedades del App Router y Server Components.',
   'articles/a0000000-0000-0000-0000-000000000003/b0000000-0000-0000-0000-000000000004.md',
   'covers/a0000000-0000-0000-0000-000000000003/b0000000-0000-0000-0000-000000000004.jpg',
   now() - interval '15 days', true),

  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000003',
   'Supabase Storage en profundidad', 'Buckets, políticas de acceso y URLs firmadas.',
   'articles/a0000000-0000-0000-0000-000000000003/b0000000-0000-0000-0000-000000000005.md',
   'covers/a0000000-0000-0000-0000-000000000003/b0000000-0000-0000-0000-000000000005.jpg',
   now() - interval '10 days', true),

  ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000003',
   'Notas privadas de writer2', 'Borrador interno, no publicado.',
   'articles/a0000000-0000-0000-0000-000000000003/b0000000-0000-0000-0000-000000000006.md',
   null,
   now() - interval '1 days', false);

-- ----------------------------------------------------------------------------
-- COMMENTS (solo sobre artículos públicos)
-- ----------------------------------------------------------------------------
insert into public.comments (article_id, user_id, comment, created_at)
values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004',
   'Muy claro, justo lo que necesitaba para empezar.', now() - interval '24 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005',
   '¿Podrías profundizar en los índices en un próximo artículo?', now() - interval '23 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004',
   'Excelente explicación de RLS, gracias!', now() - interval '17 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   'Buen resumen para el equipo.', now() - interval '16 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005',
   'El App Router cambió bastante desde la última vez que lo usé.', now() - interval '14 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002',
   'Coincido, la curva de aprendizaje vale la pena.', now() - interval '13 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004',
   '¿Qué diferencia hay entre buckets públicos y privados?', now() - interval '9 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001',
   'Aprovecho para mencionar que las URLs firmadas expiran, ojo con eso.', now() - interval '8 days');

-- ----------------------------------------------------------------------------
-- LIKES (único por article_id + user_id)
-- ----------------------------------------------------------------------------
insert into public.likes (article_id, user_id, created_at)
values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', now() - interval '24 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005', now() - interval '23 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', now() - interval '22 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004', now() - interval '17 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', now() - interval '16 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005', now() - interval '14 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004', now() - interval '9 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000002', now() - interval '8 days');

-- ----------------------------------------------------------------------------
-- VIEWS (eventos independientes, sin contador; se permiten repeticiones)
-- ----------------------------------------------------------------------------
insert into public.views (article_id, user_id, viewed_at)
values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', now() - interval '24 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', now() - interval '20 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005', now() - interval '23 days'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', now() - interval '22 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004', now() - interval '17 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', now() - interval '16 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005', now() - interval '14 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000004', now() - interval '13 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004', now() - interval '9 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000005', now() - interval '8 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000005', now() - interval '3 days');

-- ----------------------------------------------------------------------------
-- FAVORITES
-- ----------------------------------------------------------------------------
insert into public.favorites (article_id, user_id, created_at)
values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', now() - interval '24 days'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004', now() - interval '17 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005', now() - interval '14 days'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004', now() - interval '9 days');
