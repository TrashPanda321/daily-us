-- Daily Us: "What we did" notes, one shared note per day. Safe to run more than once.
-- Run after mods.sql. Either of you can write or change a day's note; the app shows who wrote it last.

create table if not exists public.day_notes (
  id         uuid primary key default gen_random_uuid(),
  day        date not null unique,
  body       text not null check (char_length(body) <= 2000),
  updated_by uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.day_notes enable row level security;

drop policy if exists "see day notes" on public.day_notes;
create policy "see day notes" on public.day_notes for select to authenticated using (public.is_member());
drop policy if exists "write day notes" on public.day_notes;
create policy "write day notes" on public.day_notes for insert to authenticated with check (public.is_member());
drop policy if exists "edit day notes" on public.day_notes;
create policy "edit day notes" on public.day_notes for update to authenticated
  using (public.is_member()) with check (public.is_member());
drop policy if exists "clear day notes" on public.day_notes;
create policy "clear day notes" on public.day_notes for delete to authenticated using (public.is_member());

revoke all on public.day_notes from anon;
revoke all on public.day_notes from authenticated;
grant select, delete on public.day_notes to authenticated;
grant insert (day, body) on public.day_notes to authenticated;
grant update (body) on public.day_notes to authenticated;

-- Who wrote it and when is set by the server, not the phone.
create or replace function private.stamp_day_note()
returns trigger language plpgsql set search_path = private, public as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.day := old.day;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists day_notes_stamp on public.day_notes;
create trigger day_notes_stamp before insert or update on public.day_notes
  for each row execute function private.stamp_day_note();

-- live updates in the app
do $$ begin
  alter publication supabase_realtime add table public.day_notes;
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';
