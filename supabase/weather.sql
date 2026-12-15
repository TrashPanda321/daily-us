-- Daily Us: weather on Today. Safe to run more than once. Run after setup.sql (and security.sql).
-- Each phone saves its own town and NOAA forecast here, so the other can see it.
-- Only the town name and the forecast are saved, never the exact location.

alter table public.members
  add column if not exists weather jsonb
  check (weather is null or (jsonb_typeof(weather) = 'object' and length(weather::text) <= 1000));

-- Each of you can change only your own row's weather (the existing rules already allow only your own row).
grant update (weather) on public.members to authenticated;
