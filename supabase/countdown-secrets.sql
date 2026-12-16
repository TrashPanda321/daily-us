-- Daily Us: each of you can hide your own surprise (a message and a photo) in any countdown.
-- Neither of you can see the other's until it hits zero: the database won't even hand it over
-- before its day (Eastern time), and the app keeps it shut until the exact minute.
-- Run once in Supabase (SQL Editor), after countdown-secret.sql. Safe to run again.

create table if not exists public.countdown_secrets (
  countdown_id uuid not null references public.countdowns(id) on delete cascade,
  user_id      uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  body         text check (body is null or char_length(body) <= 1000),
  path         text,
  created_at   timestamptz not null default now(),
  primary key (countdown_id, user_id)
);
alter table public.countdown_secrets enable row level security;

drop policy if exists "see surprises" on public.countdown_secrets;
create policy "see surprises" on public.countdown_secrets for select to authenticated
  using (public.is_member() and (user_id = auth.uid() or exists (
    select 1 from public.countdowns c where c.id = countdown_id
      and c.day <= (now() at time zone 'America/New_York')::date)));
drop policy if exists "hide a surprise" on public.countdown_secrets;
create policy "hide a surprise" on public.countdown_secrets for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "change your surprise" on public.countdown_secrets;
create policy "change your surprise" on public.countdown_secrets for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "take back your surprise" on public.countdown_secrets;
create policy "take back your surprise" on public.countdown_secrets for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, update, delete on public.countdown_secrets to authenticated;

-- Who has hidden one where (not what it says), so a countdown can show "🔒 surprise from …".
create or replace function public.countdown_surprises()
returns table (countdown_id uuid, user_id uuid) language sql stable security definer set search_path = public as $$
  select s.countdown_id, s.user_id from public.countdown_secrets s where public.is_member();
$$;
revoke all on function public.countdown_surprises() from public, anon;
grant execute on function public.countdown_surprises() to authenticated;

-- Move any surprise saved the earlier way (one per countdown) into this table, then clear the old copy.
-- (skipped once cleanup.sql has removed the old columns)
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'countdowns' and column_name = 'secret_by') then
    insert into public.countdown_secrets (countdown_id, user_id, body, path)
      select id, coalesce(secret_by, created_by), secret, secret_path from public.countdowns
       where secret is not null or secret_path is not null
    on conflict (countdown_id, user_id) do nothing;
    update public.countdowns set secret = null, secret_path = null, secret_by = null
     where secret is not null or secret_path is not null;
  end if;
end $$;

notify pgrst, 'reload schema';
