-- Daily Us: run this once in Supabase → SQL Editor → New query → Run.
-- It creates the tables, privacy rules and photo storage.
-- Only the FIRST TWO accounts ever created become members; anyone else who
-- signs up can see nothing.

-- Members (you two) ---------------------------------------------------------
create table if not exists public.members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  joined_at    timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  lock table public.members in exclusive mode;
  if (select count(*) from public.members) < 2 then
    insert into public.members (user_id, display_name)
    values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
                             split_part(new.email, '@', 1)));
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid());
$$;

-- Photos ----------------------------------------------------------------------
create table if not exists public.photos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  day        date not null,
  caption    text not null default '' check (char_length(caption) <= 500),
  path       text not null,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

alter table public.members enable row level security;
alter table public.photos  enable row level security;

drop policy if exists "members can see members" on public.members;
create policy "members can see members" on public.members
  for select to authenticated using (public.is_member());

drop policy if exists "members can rename themselves" on public.members;
create policy "members can rename themselves" on public.members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "members can see photos" on public.photos;
create policy "members can see photos" on public.photos
  for select to authenticated using (public.is_member());

drop policy if exists "members add own photos" on public.photos;
create policy "members add own photos" on public.photos
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());

drop policy if exists "members change own photos" on public.photos;
create policy "members change own photos" on public.photos
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "members delete own photos" on public.photos;
create policy "members delete own photos" on public.photos
  for delete to authenticated using (user_id = auth.uid());

-- Photo files (private bucket) --------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "members read photo files" on storage.objects;
create policy "members read photo files" on storage.objects
  for select to authenticated using (bucket_id = 'photos' and public.is_member());

drop policy if exists "members upload own photo files" on storage.objects;
create policy "members upload own photo files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member()
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "members delete own photo files" on storage.objects;
create policy "members delete own photo files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Live updates when your partner posts while the app is open
do $$ begin
  alter publication supabase_realtime add table public.photos;
exception when duplicate_object then null;
end $$;

-- Newer Supabase projects don't expose new tables automatically.
grant usage on schema public to authenticated;
grant select, update on public.members to authenticated;
grant select, insert, update, delete on public.photos to authenticated;
grant execute on function public.is_member() to authenticated;
