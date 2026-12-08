-- Part 1: extra photos table (safe to run again if you already did)
-- Daily Us: extra photos (any number per person per day, beyond the main one).
create table if not exists public.extras (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  day        date not null,
  caption    text not null default '' check (char_length(caption) <= 500),
  path       text not null,
  created_at timestamptz not null default now()
);
create index if not exists extras_day_idx on public.extras (day);
alter table public.extras enable row level security;

drop policy if exists "members can see extras" on public.extras;
create policy "members can see extras" on public.extras
  for select to authenticated using (public.is_member());
drop policy if exists "members add own extras" on public.extras;
create policy "members add own extras" on public.extras
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members change own extras" on public.extras;
create policy "members change own extras" on public.extras
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "members delete own extras" on public.extras;
create policy "members delete own extras" on public.extras
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.extras to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.extras;
exception when duplicate_object then null;
end $$;

-- Part 2: notifications for every new photo
-- Daily Us: notify your partner for every new photo (first post, retake, extras).
-- Wording lives here so it can change without redeploying the function.

create table if not exists private.debounce (
  key   text primary key,
  nonce uuid not null,
  at    timestamptz not null default now()
);
alter table private.debounce enable row level security;

create or replace function private.notify_partner_of(poster uuid, d date, kind text)
returns void language plpgsql security definer set search_path = private, public as $$
declare
  me     public.members;
  other  public.members;
  is_today boolean;
  partner_posted boolean;
  n int;
  title text;
  body  text;
  tag   text;
  dkey  text;
  delay int := 0;
begin
  select * into me from public.members where user_id = poster;
  select * into other from public.members where user_id <> poster limit 1;
  if other.user_id is null or not other.notify_partner then return; end if;

  is_today := d = (now() at time zone other.tz)::date;
  partner_posted := exists (select 1 from public.photos where user_id = other.user_id and day = d);
  body := case when is_today and not partner_posted then 'Post yours to see it 🔒' else 'Come take a look.' end;

  if kind = 'posted' then
    title := me.display_name || case when is_today then ' posted today''s photo 💌'
                                     else ' posted a photo for ' || to_char(d, 'Mon FMDD') || ' 💌' end;
    tag := 'photo-' || poster || '-' || d;
  elsif kind = 'changed' then
    title := me.display_name || case when is_today then ' changed today''s photo 🔄'
                                     else ' changed their photo for ' || to_char(d, 'Mon FMDD') || ' 🔄' end;
    tag := 'photo-' || poster || '-' || d;
  else -- extras
    select count(*) into n from public.extras
     where user_id = poster and day = d and created_at > now() - interval '5 minutes';
    n := greatest(n, 1);
    title := me.display_name || ' added ' || case when n = 1 then 'a photo' else n || ' photos' end
             || case when is_today then '' else ' to ' || to_char(d, 'Mon FMDD') end || ' 📸';
    if is_today and not partner_posted then body := 'Post yours to see them 🔒'; end if;
    tag := 'extras-' || poster || '-' || d;
    dkey := 'extras:' || poster || ':' || d;
    delay := 20;
  end if;

  perform private.call_push(jsonb_strip_nulls(jsonb_build_object(
    'type', 'notify', 'to', other.user_id, 'title', title, 'body', body, 'tag', tag,
    'debounce_key', dkey, 'debounce_seconds', nullif(delay, 0))));
end $$;

-- First photo of the day
create or replace function private.on_photo_posted()
returns trigger language plpgsql security definer set search_path = private, public as $$
begin
  perform private.notify_partner_of(new.user_id, new.day, 'posted');
  return new;
end $$;

-- Retake / replaced main photo
create or replace function private.on_photo_changed()
returns trigger language plpgsql security definer set search_path = private, public as $$
begin
  if new.path is distinct from old.path then
    perform private.notify_partner_of(new.user_id, new.day, 'changed');
  end if;
  return new;
end $$;

drop trigger if exists photos_notify_changed on public.photos;
create trigger photos_notify_changed
  after update on public.photos
  for each row execute function private.on_photo_changed();

-- Extra photos (batched: one notification ~20s after the last one)
create or replace function private.on_extra_added()
returns trigger language plpgsql security definer set search_path = private, public as $$
begin
  perform private.notify_partner_of(new.user_id, new.day, 'extras');
  return new;
end $$;

drop trigger if exists extras_notify_partner on public.extras;
create trigger extras_notify_partner
  after insert on public.extras
  for each row execute function private.on_extra_added();
