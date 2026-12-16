-- Daily Us: either of you can turn off the puzzle lock on any photo, yours or your partner's.
-- Run once in Supabase (SQL Editor). Safe to run again.
--
-- It only turns the "puzzle" setting off; nothing else about your partner's
-- photo can be changed this way.

create or replace function public.puzzle_off(item_kind text, item_id uuid)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  result jsonb;
begin
  if not public.is_member() then
    raise exception 'Only the two of you can change this.';
  end if;
  if item_kind = 'main' then
    update public.photos set edit = nullif(coalesce(edit, '{}'::jsonb) - 'puzzle', '{}'::jsonb)
     where id = item_id returning edit into result;
  elsif item_kind = 'extra' then
    update public.extras set edit = nullif(coalesce(edit, '{}'::jsonb) - 'puzzle', '{}'::jsonb)
     where id = item_id returning edit into result;
  else
    raise exception 'Unknown photo type.';
  end if;
  if not found then raise exception 'That photo is gone.'; end if;
  return coalesce(result, 'null'::jsonb);
end $$;
revoke all on function public.puzzle_off(text, uuid) from public, anon;
grant execute on function public.puzzle_off(text, uuid) to authenticated;

-- Lets the app know this has been set up.
create or replace function public.puzzle_shared_enabled() returns boolean language sql stable as $$ select true $$;
grant execute on function public.puzzle_shared_enabled() to authenticated;

notify pgrst, 'reload schema';
