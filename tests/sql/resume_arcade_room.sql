\set ON_ERROR_STOP on
begin;
create role authenticated;
create role anon;
create role service_role;
create table arcade_rooms(id uuid primary key default gen_random_uuid(), code text unique, status text, settings jsonb);
create table profiles(id uuid, display_name text, avatar_preset text);
create table arcade_room_players(room_id uuid, user_id uuid, seat smallint, display_name text, status text, settings jsonb, unique(room_id,user_id), unique(room_id,seat));
\ir ../../supabase/migrations/20261202130000_resume_arcade_room_by_code.sql

do $$
declare
  room uuid;
  existing_player uuid := gen_random_uuid();
  other_player uuid := gen_random_uuid();
begin
  insert into arcade_rooms(code,status,settings) values ('FZ-1234','lobby','{"max_players":2}') returning id into room;
  perform join_arcade_room(existing_player,'fz-1234');
  update arcade_rooms set status='active' where id=room;
  if (join_arcade_room(existing_player,' fz-1234 ')).id is distinct from room then
    raise exception 'Existing player failed to resume';
  end if;
  begin
    perform join_arcade_room(other_player,'FZ-1234');
    raise exception 'New player joined after start';
  exception when raise_exception then
    if sqlerrm <> 'Room not found or already started' then raise; end if;
  end;
  if (select count(*) from arcade_room_players where room_id=room) <> 1 then raise exception 'Seat count changed'; end if;
  update arcade_rooms set status='complete' where id=room;
  begin
    perform join_arcade_room(existing_player,'FZ-1234');
    raise exception 'Completed room reopened';
  exception when raise_exception then
    if sqlerrm <> 'Room not found or already started' then raise; end if;
  end;
  if has_function_privilege('authenticated','join_arcade_room(uuid,text)','EXECUTE')
    or has_function_privilege('anon','join_arcade_room(uuid,text)','EXECUTE')
    or not has_function_privilege('service_role','join_arcade_room(uuid,text)','EXECUTE')
    then raise exception 'Unexpected RPC permissions'; end if;
end $$;
rollback;
