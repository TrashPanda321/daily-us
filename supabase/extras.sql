-- Daily Us: extra photos (any number per person per day, beyond the main one).
create table if not exists public.extras (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  day        date not null,
  caption    text not null default '' check (char_length(caption) <= 500),
  path       text not null,
  created_at timestamptz not null default now()
);
create index if not exists extras_day_idx on public.extras (day);
alter table public.extras enable row level security;

drop policy if exists "members can see extras" on public.extras;
create policy "members can see extras" on public.extras
  for select to authenticated using (public.is_member());
drop policy if exists "members add own extras" on public.extras;
create policy "members add own extras" on public.extras
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members change own extras" on public.extras;
create policy "members change own extras" on public.extras
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "members delete own extras" on public.extras;
create policy "members delete own extras" on public.extras
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.extras to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.extras;
exception when duplicate_object then null;
end $$;
