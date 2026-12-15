-- Daily Us: shadow messages (a love note covered in smoke that the reader rubs away). Safe to run more than once.
alter table public.notes add column if not exists shadow boolean not null default false;

-- The notification says it's a shadow message (still never shows the words).
create or replace function private.on_note_sent()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  who text;
  posted boolean;
begin
  select display_name into who from public.members where user_id = new.from_user;
  posted := exists (select 1 from public.photos where user_id = new.to_user and day = new.day);
  perform private.notify_member(new.to_user,
    who || case when new.shadow then ' left you a shadow message 🌫️' else ' left you a love note 💌' end,
    case when posted then 'Open the app to read it.' else 'Post today''s photo to open it 🔒' end, 'note-' || new.id);
  return new;
end $$;
