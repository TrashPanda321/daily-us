-- Daily Us: re-editable decorations.
-- Keeps the undecorated original of a decorated photo, plus the list of
-- banners/stickers/frame, so they can be moved or removed later.

alter table public.photos add column if not exists original_path text;
alter table public.photos add column if not exists edit jsonb;
alter table public.extras add column if not exists original_path text;
alter table public.extras add column if not exists edit jsonb;

notify pgrst, 'reload schema';
