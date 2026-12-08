-- Daily Us: organize love notes and photos. Safe to run more than once.
-- Run after mods.sql, drawings.sql and security.sql (if you ever re-run security.sql, run this again after it).

-- ---------- love notes: favorites and your own order (shared by both of you) ----------
alter table public.notes add column if not exists starred boolean not null default false;
alter table public.notes add column if not exists position double precision;

-- Either of you can star or move a note. Only the person a note is for can mark it opened,
-- and nobody can change what a note says or who it's from.
drop policy if exists "organize notes" on public.notes;
create policy "organize notes" on public.notes for update to authenticated
  using (public.is_member() and (from_user = auth.uid() or to_user = auth.uid()))
  with check (from_user = auth.uid() or to_user = auth.uid());
revoke update on public.notes from authenticated;
grant update (opened_at, starred, position) on public.notes to authenticated;

create or replace function private.guard_note_opened()
returns trigger language plpgsql set search_path = private, public as $$
begin
  if new.opened_at is distinct from old.opened_at and auth.uid() is distinct from old.to_user then
    new.opened_at := old.opened_at;
  end if;
  return new;
end $$;
drop trigger if exists notes_guard_opened on public.notes;
create trigger notes_guard_opened before update on public.notes
  for each row execute function private.guard_note_opened();

-- ---------- photos: your own order for a day's extra photos ----------
alter table public.extras add column if not exists position double precision;

-- Make one of your extra photos the day's main photo. The old main photo takes its place
-- in the extras, and reactions and comments move with their picture.
create or replace function public.make_main(extra_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare
  e public.extras;
  p public.photos;
begin
  select * into e from public.extras where id = extra_id;
  if e.id is null or e.user_id is distinct from auth.uid() or not public.is_member() then
    raise exception 'You can only change your own photos.';
  end if;
  if e.video_path is not null then raise exception 'A video can''t be the main photo.'; end if;
  select * into p from public.photos where user_id = e.user_id and day = e.day;
  if p.id is null then raise exception 'That day has no main photo.'; end if;

  update public.photos set path = e.path, caption = e.caption, audio_path = e.audio_path,
         original_path = e.original_path, edit = e.edit, place = e.place
   where id = p.id;
  update public.extras set path = p.path, caption = p.caption, audio_path = p.audio_path,
         original_path = p.original_path, edit = p.edit, place = p.place
   where id = e.id;
  update public.reactions
     set item_id   = case when item_id = p.id then e.id else p.id end,
         item_kind = case when item_id = p.id then 'extra' else 'main' end
   where item_id in (p.id, e.id);
end $$;
revoke all on function public.make_main(uuid) from public, anon;
grant execute on function public.make_main(uuid) to authenticated;

notify pgrst, 'reload schema';
