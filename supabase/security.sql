-- Daily Us: tighter edit rules. Safe to run more than once. Run after mods.sql.
--
-- Postgres can allow edits to individual columns only. These lines limit what each
-- of you can change to exactly what the app changes, so nothing else can be
-- edited, even by someone calling the database directly.

-- Your own profile: only your name and your notification settings.
revoke update on public.members from authenticated;
grant update (display_name, notify_partner, remind_hour, tz) on public.members to authenticated;

-- Love notes: the person a note is for can mark it opened, but not change what it says
-- or who it's from.
revoke update on public.notes from authenticated;
grant update (opened_at) on public.notes to authenticated;

notify pgrst, 'reload schema';
