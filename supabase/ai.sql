-- Én Anthropic-nøgle til alle enheder. Køres efter schema.sql, og kan køres flere gange uden at slette noget.
-- token er nøglen, krypteret af funktionen jarvis-ai. Der er med vilje ingen regler, så ingen, der logger ind, kan læse tabellen.
create table if not exists public.jarvis_ai (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tail text not null default '' check (length(tail) <= 4),
  token text not null,
  created_at timestamptz not null default now()
);
alter table public.jarvis_ai enable row level security;
revoke all on public.jarvis_ai from anon, authenticated;
grant select, insert, update, delete on public.jarvis_ai to service_role;
