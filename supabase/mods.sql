-- Daily Us: reactions & comments (incl. voice), love notes, countdowns, trips,
-- mood, places, and short video clips. Safe to run more than once.

-- ---------- new columns ----------
alter table public.photos add column if not exists mood text check (char_length(mood) <= 16);
alter table public.photos add column if not exists place jsonb;
alter table public.extras add column if not exists place jsonb;
alter table public.extras add column if not exists video_path text;

-- ---------- reactions & comments ----------
create table if not exists public.reactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  item_id    uuid not null,
  item_kind  text not null check (item_kind in ('main', 'extra')),
  emoji      text check (char_length(emoji) <= 16),
  comment    text check (char_length(comment) <= 500),
  audio_path text,
  created_at timestamptz not null default now(),
  check (emoji is not null or comment is not null or audio_path is not null)
);
create index if not exists reactions_item_idx on public.reactions (item_id);

-- ---------- love notes ----------
create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  to_user    uuid not null references public.members(user_id) on delete cascade,
  day        date not null,
  body       text not null check (char_length(body) between 1 and 1000),
  opened_at  timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- countdowns & trips (shared by both of you) ----------
create table if not exists public.countdowns (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  emoji      text not null default '📅' check (char_length(emoji) <= 16),
  day        date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  emoji      text not null default '✈️' check (char_length(emoji) <= 16),
  start_day  date not null,
  end_day    date not null check (end_day >= start_day),
  created_at timestamptz not null default now()
);

-- ---------- privacy rules ----------
alter table public.reactions enable row level security;
alter table public.notes enable row level security;
alter table public.countdowns enable row level security;
alter table public.trips enable row level security;

drop policy if exists "members see reactions" on public.reactions;
create policy "members see reactions" on public.reactions for select to authenticated using (public.is_member());
drop policy if exists "members add own reactions" on public.reactions;
create policy "members add own reactions" on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members remove own reactions" on public.reactions;
create policy "members remove own reactions" on public.reactions for delete to authenticated using (user_id = auth.uid());

drop policy if exists "see own notes" on public.notes;
create policy "see own notes" on public.notes for select to authenticated
  using (public.is_member() and (from_user = auth.uid() or to_user = auth.uid()));
drop policy if exists "send notes" on public.notes;
create policy "send notes" on public.notes for insert to authenticated
  with check (from_user = auth.uid() and public.is_member());
drop policy if exists "open notes" on public.notes;
create policy "open notes" on public.notes for update to authenticated
  using (to_user = auth.uid()) with check (to_user = auth.uid());
drop policy if exists "delete sent notes" on public.notes;
create policy "delete sent notes" on public.notes for delete to authenticated using (from_user = auth.uid());

do $$ declare t text; begin
  foreach t in array array['countdowns', 'trips'] loop
    execute format('drop policy if exists "members see %1$s" on public.%1$s', t);
    execute format('create policy "members see %1$s" on public.%1$s for select to authenticated using (public.is_member())', t);
    execute format('drop policy if exists "members add %1$s" on public.%1$s', t);
    execute format('create policy "members add %1$s" on public.%1$s for insert to authenticated with check (created_by = auth.uid() and public.is_member())', t);
    execute format('drop policy if exists "members change %1$s" on public.%1$s', t);
    execute format('create policy "members change %1$s" on public.%1$s for update to authenticated using (public.is_member()) with check (public.is_member())', t);
    execute format('drop policy if exists "members delete %1$s" on public.%1$s', t);
    execute format('create policy "members delete %1$s" on public.%1$s for delete to authenticated using (public.is_member())', t);
  end loop;
end $$;

grant select, insert, delete on public.reactions to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update, delete on public.countdowns to authenticated;
grant select, insert, update, delete on public.trips to authenticated;

-- live updates in the app
do $$ declare t text; begin
  foreach t in array array['reactions', 'notes', 'countdowns', 'trips'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- ---------- storage: allow short videos (up to 50 MB) ----------
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/aac', 'audio/mpeg',
                                  'video/mp4', 'video/quicktime', 'video/webm'],
       file_size_limit = 52428800
 where id = 'photos';

-- ---------- notifications ----------
create or replace function private.notify_member(target uuid, title text, body text, tag text)
returns void language plpgsql security definer set search_path = private, public as $$
begin
  if not exists (select 1 from public.members where user_id = target and notify_partner) then return; end if;
  perform private.call_push(jsonb_build_object('type', 'notify', 'to', target, 'title', title, 'body', body, 'tag', tag));
end $$;

create or replace function private.on_reaction_added()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  owner uuid;
  who text;
  title text;
begin
  if new.item_kind = 'main' then select user_id into owner from public.photos where id = new.item_id;
  else select user_id into owner from public.extras where id = new.item_id; end if;
  if owner is null or owner = new.user_id then return new; end if;
  select display_name into who from public.members where user_id = new.user_id;
  title := case
    when new.audio_path is not null then who || ' sent a voice reaction 🎙️'
    when new.comment is not null then who || ' commented on your photo 💬'
    else who || ' reacted ' || new.emoji || ' to your photo' end;
  perform private.notify_member(owner, title, coalesce(left(new.comment, 120), 'Come take a look.'), 'reaction-' || new.item_id);
  return new;
end $$;

drop trigger if exists reactions_notify on public.reactions;
create trigger reactions_notify after insert on public.reactions
  for each row execute function private.on_reaction_added();

create or replace function private.on_note_sent()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  who text;
  posted boolean;
begin
  select display_name into who from public.members where user_id = new.from_user;
  posted := exists (select 1 from public.photos where user_id = new.to_user and day = new.day);
  perform private.notify_member(new.to_user, who || ' left you a love note 💌',
    case when posted then 'Open the app to read it.' else 'Post today''s photo to open it 🔒' end, 'note-' || new.id);
  return new;
end $$;

drop trigger if exists notes_notify on public.notes;
create trigger notes_notify after insert on public.notes
  for each row execute function private.on_note_sent();

notify pgrst, 'reload schema';
