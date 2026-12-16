-- Daily Us: tidy-up. Removes only things the app no longer uses. Safe to run again.
-- Run in Supabase (SQL Editor) after countdown-secrets.sql.

-- 1. Reactions and comments left behind on photos, extras or notes that were deleted.
delete from public.reactions r
 where (r.item_kind = 'main'  and not exists (select 1 from public.photos x where x.id = r.item_id))
    or (r.item_kind = 'extra' and not exists (select 1 from public.extras x where x.id = r.item_id))
    or (r.item_kind = 'note'  and not exists (select 1 from public.notes  x where x.id = r.item_id));

-- 2. The old love-note rule. "organize notes" (organize.sql) already covers it.
drop policy if exists "open notes" on public.notes;

-- 3. The old one-per-countdown surprise columns. Surprises live in countdown_secrets now.
--    First move over anything still in them, so nothing is lost.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'countdowns' and column_name = 'secret_by') then
    insert into public.countdown_secrets (countdown_id, user_id, body, path)
      select id, coalesce(secret_by, created_by), secret, secret_path from public.countdowns
       where secret is not null or secret_path is not null
    on conflict (countdown_id, user_id) do nothing;
  end if;
end $$;
alter table public.countdowns drop constraint if exists countdowns_secret_size;
alter table public.countdowns drop column if exists secret;
alter table public.countdowns drop column if exists secret_path;
alter table public.countdowns drop column if exists secret_by;

notify pgrst, 'reload schema';
