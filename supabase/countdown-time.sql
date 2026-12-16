-- Daily Us: a time of day on countdowns (e.g. Dec 22 at 7 PM). Empty means midnight. Safe to run more than once.
alter table public.countdowns add column if not exists at_time time;
notify pgrst, 'reload schema';
