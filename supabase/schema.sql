-- Jarvis: én række pr. mål, opgave, køb og indstilling. Kan køres flere gange uden at slette noget.
create table if not exists public.jarvis_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  id text not null check (length(id) between 1 and 200),
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
-- 'training' er træningsappens rækker (traening/). Jarvis henter dem ikke, men de er med i den natlige backup.
alter table public.jarvis_items drop constraint if exists jarvis_items_kind_check;
alter table public.jarvis_items add constraint jarvis_items_kind_check check (kind in ('goals', 'tasks', 'wishes', 'settings', 'training'));
create index if not exists jarvis_items_changed on public.jarvis_items (user_id, updated_at);

-- Serveren sætter altid tidspunktet, så et forkert ur på en enhed ikke gør noget.
create or replace function public.jarvis_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;
drop trigger if exists jarvis_touch on public.jarvis_items;
create trigger jarvis_touch before insert or update on public.jarvis_items
  for each row execute function public.jarvis_touch();

-- Kun den, der er logget ind, kan se og ændre sine egne rækker.
alter table public.jarvis_items enable row level security;
revoke all on public.jarvis_items from anon;
grant select, insert, update on public.jarvis_items to authenticated;

drop policy if exists "egne: se" on public.jarvis_items;
create policy "egne: se" on public.jarvis_items for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "egne: tilføj" on public.jarvis_items;
create policy "egne: tilføj" on public.jarvis_items for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "egne: ret" on public.jarvis_items;
create policy "egne: ret" on public.jarvis_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
