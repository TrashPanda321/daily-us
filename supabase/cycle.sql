-- Daily Us: her cycle on the month calendar. Safe to run more than once.
-- She logs the day each period starts; the app works out the rest.
-- You can both see it. Only the one who logs it can change it, and only one of you can log one.

create table if not exists public.cycle_starts (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.cycle_starts enable row level security;

-- whoever logs first is the one who keeps it
create or replace function public.cycle_keeper_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.cycle_starts where user_id <> auth.uid());
$$;
revoke all on function public.cycle_keeper_ok() from public;
grant execute on function public.cycle_keeper_ok() to authenticated;

drop policy if exists "see the cycle" on public.cycle_starts;
create policy "see the cycle" on public.cycle_starts for select to authenticated using (public.is_member());
drop policy if exists "log a period" on public.cycle_starts;
create policy "log a period" on public.cycle_starts for insert to authenticated
  with check (user_id = auth.uid() and public.is_member() and public.cycle_keeper_ok());
drop policy if exists "remove a period" on public.cycle_starts;
create policy "remove a period" on public.cycle_starts for delete to authenticated
  using (user_id = auth.uid() and public.is_member());
grant select, insert, delete on public.cycle_starts to authenticated;

notify pgrst, 'reload schema';
