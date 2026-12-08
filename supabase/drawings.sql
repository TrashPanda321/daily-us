-- Daily Us: drawings in love notes. Safe to run more than once. Run after mods.sql.
--
-- A drawing is saved as its pen strokes, so it can play back stroke by stroke.
-- It stays private to the two of you, like every love note.

alter table public.notes add column if not exists drawing jsonb;

-- Keep drawings a sensible size (about 12,000 pen points at most).
alter table public.notes drop constraint if exists notes_drawing_size;
alter table public.notes add constraint notes_drawing_size
  check (drawing is null or (jsonb_typeof(drawing) = 'object' and octet_length(drawing::text) <= 300000));

-- The notification says "drew you something" for drawings.
create or replace function private.on_note_sent()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  who text;
  posted boolean;
begin
  select display_name into who from public.members where user_id = new.from_user;
  if new.drawing is not null then
    perform private.notify_member(new.to_user, who || ' drew you something ✏️',
      'Open the app to watch it.', 'note-' || new.id);
    return new;
  end if;
  posted := exists (select 1 from public.photos where user_id = new.to_user and day = new.day);
  perform private.notify_member(new.to_user, who || ' left you a love note 💌',
    case when posted then 'Open the app to read it.' else 'Post today''s photo to open it 🔒' end, 'note-' || new.id);
  return new;
end $$;

notify pgrst, 'reload schema';
