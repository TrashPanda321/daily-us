-- Daily Us: which cover art each of you gets on hidden photos (the dark rose keyhole or the steamy glass).
-- Saved on the account, so changing your name never changes it. Safe to run more than once.
alter table public.members add column if not exists cover text check (cover in ('key', 'steam'));
notify pgrst, 'reload schema';
