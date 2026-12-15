-- Daily Us: weather on Today. Safe to run more than once. Run after setup.sql (and security.sql).
-- Each phone saves its own town and NOAA forecast here, so the other can see it.
-- Only the town name and the forecast are saved, never the exact location.

alter table public.members
  add column if not exists weather jsonb
  check (weather is null or (jsonb_typeof(weather) = 'object' and length(weather::text) <= 1000));

-- Each of you can change only your own row's weather (the existing rules already allow only your own row).
grant update (weather) on public.members to authenticated;

-- Ping: ask the other person's phone for its weather (sends them a notification).
-- At most one ping every 5 minutes. Respects their "notify me" setting.
alter table public.members add column if not exists weather_pinged_at timestamptz;

create or replace function public.ping_weather()
returns text language plpgsql security definer set search_path = private, public as $$
declare
  me uuid := auth.uid();
  other uuid;
  wants boolean;
  my_name text;
begin
  if not public.is_member() then raise exception 'not allowed'; end if;
  select user_id, notify_partner into other, wants from public.members where user_id <> me limit 1;
  if other is null then return 'no-partner'; end if;
  if not wants then return 'muted'; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = other) then return 'no-push'; end if;
  if exists (select 1 from public.members where user_id = me and weather_pinged_at > now() - interval '5 minutes') then return 'wait'; end if;
  update public.members set weather_pinged_at = now() where user_id = me;
  select coalesce(nullif(trim(display_name), ''), 'Your partner') into my_name from public.members where user_id = me;
  perform private.notify_member(other, my_name || ' wants your weather 🌤️', 'Tap to open Daily Us and share it.', 'weather-ping');
  return 'sent';
end $$;

revoke all on function public.ping_weather() from public, anon;
grant execute on function public.ping_weather() to authenticated;
