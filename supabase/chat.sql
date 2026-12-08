-- Daily Us: vanishing chat. Safe to run more than once. Run after mods.sql.
--
-- A message disappears once the person it's for has read it and left the chat.
-- It is deleted from the database, not just hidden. As a backstop, a read message
-- is hidden after an hour and deleted the next time anyone sends a message.

create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  to_user    uuid not null references public.members(user_id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1000),
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists messages_to_idx on public.messages (to_user, read_at);

alter table public.messages enable row level security;

drop policy if exists "see own chat" on public.messages;
create policy "see own chat" on public.messages for select to authenticated
  using (public.is_member() and (from_user = auth.uid() or to_user = auth.uid())
         and (read_at is null or read_at > now() - interval '1 hour'));
drop policy if exists "send chat" on public.messages;
create policy "send chat" on public.messages for insert to authenticated
  with check (from_user = auth.uid() and public.is_member());
drop policy if exists "read chat" on public.messages;
create policy "read chat" on public.messages for update to authenticated
  using (to_user = auth.uid()) with check (to_user = auth.uid());
drop policy if exists "vanish read chat" on public.messages;
create policy "vanish read chat" on public.messages for delete to authenticated
  using ((from_user = auth.uid() or to_user = auth.uid()) and read_at is not null);

revoke all on public.messages from anon;
revoke all on public.messages from authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;  -- only "mark as read"

-- "Read" is stamped by the server and can't be undone or pushed into the future.
create or replace function private.stamp_read()
returns trigger language plpgsql set search_path = private, public as $$
begin
  new.read_at := coalesce(old.read_at, case when new.read_at is not null then now() end);
  return new;
end $$;
drop trigger if exists messages_stamp_read on public.messages;
create trigger messages_stamp_read before update on public.messages
  for each row execute function private.stamp_read();

-- New message: clear out old read ones, and tell the other person (without the text).
create or replace function private.on_message_sent()
returns trigger language plpgsql security definer set search_path = private, public as $$
declare
  who text;
begin
  delete from public.messages where read_at is not null and read_at < now() - interval '1 hour';
  select display_name into who from public.members where user_id = new.from_user;
  perform private.notify_member(new.to_user, who || ' sent you a message 💬',
    'Open the app to read it. It vanishes after you read it.', 'chat');
  return new;
end $$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages
  for each row execute function private.on_message_sent();

-- live updates in the app
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';
