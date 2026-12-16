-- Daily Us: each of your settings kept on your account, so a new phone or a reinstall has them:
-- theme, light/dark, icon style, lock-screen art, passcode (only its scrambled hash, never the digits),
-- nickname, slideshow, milestones seen, what's saved to Photos. Safe to run more than once.
-- Each of you can only see and change your own.

create table if not exists public.prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 600000),
  updated_at timestamptz not null default now()
);
alter table public.prefs enable row level security;
drop policy if exists "see own prefs" on public.prefs;
create policy "see own prefs" on public.prefs for select to authenticated
  using (user_id = auth.uid() and public.is_member());
grant select on public.prefs to authenticated;

-- Saves only the settings that changed, next to the rest.
create or replace function public.merge_prefs(patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member() then
    raise exception 'Only the two of you can change this.';
  end if;
  insert into public.prefs (user_id, data) values (auth.uid(), patch)
  on conflict (user_id) do update set data = public.prefs.data || excluded.data, updated_at = now();
end $$;
revoke all on function public.merge_prefs(jsonb) from public, anon;
grant execute on function public.merge_prefs(jsonb) to authenticated;

notify pgrst, 'reload schema';
