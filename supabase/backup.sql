-- Automatisk backup. Køres efter schema.sql, og kan køres flere gange uden at slette noget.
-- Hver nat gemmes en kopi af alt det, der ligger i Jarvis, i 30 dage. Appen kan læse kopierne, men ikke ændre eller slette dem.
create extension if not exists pg_cron;
create table if not exists public.jarvis_backup (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  n integer not null,
  data jsonb not null,
  primary key (user_id, day)
);
alter table public.jarvis_backup enable row level security;
revoke all on public.jarvis_backup from anon, authenticated;
grant select on public.jarvis_backup to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'jarvis_backup') then
    create policy "egne: se" on public.jarvis_backup for select to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Kl. 1:17 UTC. Er alt slettet, laves der ingen ny kopi, så de gamle bliver liggende, til de er 30 dage gamle.
select cron.schedule('jarvis-backup', '17 1 * * *', $$
  insert into public.jarvis_backup (user_id, day, n, data)
  select user_id, (now() at time zone 'Europe/Copenhagen')::date, count(*) filter (where kind <> 'settings'),
    jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'data', data))
  from public.jarvis_items where not deleted group by user_id having count(*) filter (where kind <> 'settings') > 0
  on conflict (user_id, day) do update set n = excluded.n, data = excluded.data;
  delete from public.jarvis_backup where day < current_date - 30;
$$);
