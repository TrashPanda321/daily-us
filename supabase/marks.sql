-- Daily Us: what each of you has opened (the little "new" hearts) and which puzzles you've solved,
-- kept on your account so a new phone or a reinstall remembers them. Safe to run more than once.
-- Each of you can only see and add your own.

create table if not exists public.marks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('seen', 'solved', 'since')),
  item_id text not null,
  at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);
alter table public.marks enable row level security;
drop policy if exists "see own marks" on public.marks;
create policy "see own marks" on public.marks for select to authenticated
  using (user_id = auth.uid() and public.is_member());
drop policy if exists "add own marks" on public.marks;
create policy "add own marks" on public.marks for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "remove own marks" on public.marks;
create policy "remove own marks" on public.marks for delete to authenticated
  using (user_id = auth.uid() and public.is_member());
grant select, insert, delete on public.marks to authenticated;

notify pgrst, 'reload schema';
