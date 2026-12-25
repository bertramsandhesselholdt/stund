-- Beskeder, når Jarvis er lukket. Køres efter schema.sql, og kan køres flere gange uden at slette noget.
-- Funktionen supabase/functions/jarvis-push skal lægges op med verify_jwt slået fra, før den sidste del har noget at kalde.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Én række pr. enhed, der har sagt ja til beskeder.
create table if not exists public.jarvis_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) < 2000),
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  tz text not null default 'Europe/Copenhagen' check (length(tz) < 64),
  prefs jsonb not null default '{}'::jsonb,
  sent jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists jarvis_push_user on public.jarvis_push (user_id);
alter table public.jarvis_push enable row level security;
revoke all on public.jarvis_push from anon, authenticated;
grant select, delete on public.jarvis_push to authenticated;
grant insert (endpoint, p256dh, auth, tz, prefs), update (endpoint, p256dh, auth, tz, prefs) on public.jarvis_push to authenticated;
grant all on public.jarvis_push to service_role;
drop policy if exists "egne" on public.jarvis_push;
create policy "egne" on public.jarvis_push for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Nøgler, som kun serveren kan læse. Der er med vilje ingen regler, så ingen, der logger ind, kan se dem.
create table if not exists public.jarvis_push_config (
  one boolean primary key default true check (one),
  cron text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  public_key text,
  private_key text
);
alter table public.jarvis_push_config enable row level security;
revoke all on public.jarvis_push_config from anon, authenticated;
grant select, update on public.jarvis_push_config to service_role;
insert into public.jarvis_push_config (one) values (true) on conflict do nothing;

-- Hvert 5. minut, og kun når mindst én enhed vil have beskeder.
select cron.schedule('jarvis-push', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://ncrswbyjdwcchdycsaev.supabase.co/functions/v1/jarvis-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jarvis-cron', c.cron),
    body := '{}'::jsonb, timeout_milliseconds := 20000)
  from public.jarvis_push_config c where exists (select 1 from public.jarvis_push)
$$);
