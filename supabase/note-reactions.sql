-- Daily Us: reactions and comments on love notes and drawings. Safe to run more than once.
-- Run after mods.sql.

alter table public.reactions drop constraint if exists reactions_item_kind_check;
alter table public.reactions add constraint reactions_item_kind_check
  check (item_kind in ('main', 'extra', 'note'));

-- The notification names what was reacted to.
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
    when new.comment is not null then who || ' commented on your ' || what || ' 💬'
    else who || ' reacted ' || new.emoji || ' to your ' || what end;
  perform private.notify_member(owner, title, coalesce(left(new.comment, 120), 'Come take a look.'), 'reaction-' || new.item_id);
  return new;
end $$;

-- Lets the app know this script has been run.
create or replace function public.note_reactions_enabled() returns boolean language sql stable as $$ select true $$;
grant execute on function public.note_reactions_enabled() to authenticated;

notify pgrst, 'reload schema';
