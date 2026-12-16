-- Daily Us: a hidden message (and photo) on a countdown that only opens when it hits zero.
-- Run once in Supabase (SQL Editor). Safe to run again.
alter table public.countdowns add column if not exists secret text;
alter table public.countdowns drop constraint if exists countdowns_secret_size;
alter table public.countdowns add constraint countdowns_secret_size check (secret is null or char_length(secret) <= 1000);
alter table public.countdowns add column if not exists secret_path text;
notify pgrst, 'reload schema';
