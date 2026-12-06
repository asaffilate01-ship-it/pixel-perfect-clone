create or replace function public.join_arcade_room(
  p_user_id uuid,
  p_code text
) returns public.arcade_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  target_room public.arcade_rooms;
  profile_row public.profiles;
  max_players int;
  next_seat smallint;
begin
  if p_user_id is null then raise exception 'Sign in to join a room'; end if;

  select * into target_room
  from public.arcade_rooms
  where code = upper(trim(p_code)) and status in ('lobby', 'active')
  for update;

  if target_room.id is null then raise exception 'Room not found or already started'; end if;
  if exists(
    select 1 from public.arcade_room_players
    where room_id = target_room.id and user_id = p_user_id
  ) then return target_room; end if;

  if target_room.status <> 'lobby' then
    raise exception 'Room not found or already started';
  end if;

  max_players := least(4, greatest(2, coalesce((target_room.settings->>'max_players')::int, 4)));
  if (select count(*) from public.arcade_room_players where room_id = target_room.id) >= max_players then
    raise exception 'Room is full';
  end if;

  select candidate::smallint into next_seat
  from generate_series(0, max_players - 1) candidate
  where not exists(
    select 1 from public.arcade_room_players p
    where p.room_id = target_room.id and p.seat = candidate
  )
  order by candidate limit 1;
  if next_seat is null then raise exception 'Room is full'; end if;

  select * into profile_row from public.profiles where id = p_user_id;
  insert into public.arcade_room_players(
    room_id, user_id, seat, display_name, status, settings
  ) values (
    target_room.id, p_user_id, next_seat, coalesce(profile_row.display_name, 'Player'), 'active',
    jsonb_build_object('avatar_id', coalesce(profile_row.avatar_preset, 'captain'))
  );
  return target_room;
end;
$$;

revoke all on function public.join_arcade_room(uuid,text) from public, anon, authenticated;
grant execute on function public.join_arcade_room(uuid,text) to service_role;
