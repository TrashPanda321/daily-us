-- Daily Us: keep saved places coarse (about 1 km) and tidy. Safe to run more than once.
-- Run after mods.sql.

-- Every saved place is cut down to { name, lat, lng }, with lat/lng rounded to
-- 2 decimals (about 1 km): the town, not the street. Done by the database itself,
-- so it holds whatever app version wrote the row.
create or replace function private.coarsen_place()
returns trigger language plpgsql set search_path = private, public as $$
declare
  lat numeric;
  lng numeric;
begin
  if new.place is null or jsonb_typeof(new.place) <> 'object' then
    new.place := null;
    return new;
  end if;
  begin
    lat := round((new.place->>'lat')::numeric, 2);
    lng := round((new.place->>'lng')::numeric, 2);
  exception when others then lat := null; lng := null;
  end;
  if lat is not null and (lat < -90 or lat > 90) then lat := null; lng := null; end if;
  if lng is not null and (lng < -180 or lng > 180) then lat := null; lng := null; end if;
  new.place := jsonb_strip_nulls(jsonb_build_object(
    'name', nullif(left(trim(new.place->>'name'), 120), ''),
    'lat', lat,
    'lng', case when lat is null then null else lng end));
  if new.place = '{}'::jsonb then new.place := null; end if;
  return new;
end $$;

drop trigger if exists photos_coarsen_place on public.photos;
create trigger photos_coarsen_place before insert or update of place on public.photos
  for each row execute function private.coarsen_place();

drop trigger if exists extras_coarsen_place on public.extras;
create trigger extras_coarsen_place before insert or update of place on public.extras
  for each row execute function private.coarsen_place();

-- Round the places that were already saved.
update public.photos set place = place where place is not null;
update public.extras set place = place where place is not null;
