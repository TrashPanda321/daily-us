-- Daily Us: voice notes on photos.
-- Adds a place to store each recording and lets the private photo bucket hold audio.

alter table public.photos add column if not exists audio_path text;
alter table public.extras add column if not exists audio_path text;

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/aac', 'audio/mpeg']
 where id = 'photos';

-- Tell the app's API about the new columns right away
notify pgrst, 'reload schema';
