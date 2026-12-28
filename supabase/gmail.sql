-- Gmail i Jarvis. Køres efter schema.sql, og kan køres flere gange uden at slette noget.
-- Én række pr. bruger, der har forbundet sin Gmail. token er Googles adgang, krypteret af funktionen jarvis-gmail.
-- Der er med vilje ingen regler, så ingen, der logger ind, kan læse tabellen. Mails gemmes aldrig her.
create table if not exists public.jarvis_gmail (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  token text not null,
  created_at timestamptz not null default now()
);
alter table public.jarvis_gmail enable row level security;
revoke all on public.jarvis_gmail from anon, authenticated;
grant select, insert, update, delete on public.jarvis_gmail to service_role;
