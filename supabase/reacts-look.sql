-- Daily Us: each of you sees the other's reactions in the style the sender picked (Settings → Look → Reactions).
-- Safe to run more than once. Run after setup.sql (and security.sql).

alter table public.members
  add column if not exists reacts_look text check (reacts_look is null or reacts_look in ('pink', 'satin', 'plain'));

-- Each of you can change only your own row's (the existing rules already allow only your own row).
grant update (reacts_look) on public.members to authenticated;

notify pgrst, 'reload schema';
