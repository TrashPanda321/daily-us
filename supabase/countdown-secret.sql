-- Daily Us: a hidden message (and photo) on a countdown that only opens when it hits zero.
-- Run once in Supabase (SQL Editor). Safe to run again.
alter table public.countdowns add column if not exists secret text;
alter table public.countdowns drop constraint if exists countdowns_secret_size;
alter table public.countdowns add constraint countdowns_secret_size check (secret is null or char_length(secret) <= 1000);
alter table public.countdowns add column if not exists secret_path text;
-- Who hid it: either of you can hide one in any countdown, and only they can see it before zero.
alter table public.countdowns add column if not exists secret_by uuid references public.members(user_id) on delete set null;
notify pgrst, 'reload schema';
