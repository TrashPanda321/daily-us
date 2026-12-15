-- Daily Us: hidden comments (blurred until tapped). Safe to run more than once. Run after note-reactions.sql.
alter table public.reactions add column if not exists blur boolean not null default false;

-- The notification never shows a hidden comment's words.
create or replace function private.on_reaction_added()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  owner uuid;
  who text;
  what text := 'photo';
  title text;
begin
  if new.item_kind = 'note' then
    select n.from_user,
           case when coalesce(jsonb_typeof(to_jsonb(n) -> 'drawing'), 'null') <> 'null' then 'drawing' else 'love note' end
      into owner, what
      from public.notes n where n.id = new.item_id;
  elsif new.item_kind = 'main' then
    select user_id into owner from public.photos where id = new.item_id;
  else
    select user_id into owner from public.extras where id = new.item_id;
  end if;
  if owner is null or owner = new.user_id then return new; end if;
  select display_name into who from public.members where user_id = new.user_id;
  title := case
    when new.audio_path is not null then who || ' sent a voice reaction 🎙️'
    when new.comment is not null and new.blur then who || ' left you a hidden comment 🔒'
    when new.comment is not null then who || ' commented on your ' || what || ' 💬'
    else who || ' reacted ' || new.emoji || ' to your ' || what end;
  perform private.notify_member(owner, title,
    case when new.blur then 'Open the app and tap it to see.' else coalesce(left(new.comment, 120), 'Come take a look.') end,
    'reaction-' || new.item_id);
  return new;
end $$;

notify pgrst, 'reload schema';
