-- Daily Us: push notifications. Run after setup.sql.
-- The push function generates its own key pair on first use; nothing secret
-- needs to be pasted anywhere.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Per-person notification preferences
alter table public.members
  add column if not exists notify_partner boolean not null default true,
  add column if not exists remind_hour smallint check (remind_hour between 0 and 23),
  add column if not exists tz text not null default 'UTC';

-- One row per phone/browser that turned notifications on
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;

drop policy if exists "own subscriptions read" on public.push_subscriptions;
create policy "own subscriptions read" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "own subscriptions add" on public.push_subscriptions;
create policy "own subscriptions add" on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());
drop policy if exists "own subscriptions change" on public.push_subscriptions;
create policy "own subscriptions change" on public.push_subscriptions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own subscriptions remove" on public.push_subscriptions;
create policy "own subscriptions remove" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Server-only settings (not reachable through the app's API)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.settings (key text primary key, value text not null);

create or replace function private.call_push(payload jsonb)
returns void language plpgsql security definer set search_path = private, extensions, public as $$
declare
  fn_url text := (select value from private.settings where key = 'function_url');
  secret text := (select value from private.settings where key = 'push_secret');
begin
  if fn_url is null or secret is null then return; end if;
  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-daily-us-secret', secret),
    body := payload,
    timeout_milliseconds := 10000
  );
end $$;

-- "Your partner posted" (first post of the day only; retakes are updates)
create or replace function private.on_photo_posted()
returns trigger language plpgsql security definer set search_path = private, public as $$
begin
  perform private.call_push(jsonb_build_object('type', 'posted', 'user_id', new.user_id, 'day', new.day));
  return new;
end $$;

drop trigger if exists photos_notify_partner on public.photos;
create trigger photos_notify_partner
  after insert on public.photos
  for each row execute function private.on_photo_posted();

-- Daily reminders: checked at the top of every hour
do $$ begin
  perform cron.unschedule('daily-us-reminders');
exception when others then null;
end $$;
select cron.schedule('daily-us-reminders', '0 * * * *',
  $$ select private.call_push('{"type":"reminders"}'::jsonb) $$);

-- Shared secret between the database and the push function, plus addresses.
insert into private.settings (key, value) values
  ('push_secret',  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')),
  ('site_url',     'https://trashpanda321.github.io/daily-us/'),
  ('function_url', 'https://mmpvzpnvqdztxpmqedpy.supabase.co/functions/v1/daily-us-push')
on conflict (key) do nothing;
