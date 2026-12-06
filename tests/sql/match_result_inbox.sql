\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create table notification_preferences(user_id uuid primary key);
create table arcade_rooms(id uuid primary key, code text, status text);
create table arcade_room_players(room_id uuid, user_id uuid);
create table user_notifications(user_id uuid,kind text check(kind in ('system')),title text,body text,route text,delivery_status text,payload jsonb);
\ir ../../supabase/migrations/20261202140000_match_result_inbox.sql
do $$
declare
  room uuid := gen_random_uuid();
  subscribed uuid := gen_random_uuid();
  muted uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
begin
  insert into arcade_rooms values (room,'FZ-ABCD','lobby');
  insert into arcade_room_players values (room,subscribed),(room,muted),(room,gen_random_uuid());
  insert into notification_preferences(user_id) values (muted);
  insert into notification_preferences values (subscribed,true),(outsider,true);
  update arcade_rooms set status='active';
  update arcade_rooms set status='cancelled';
  assert not exists(select from user_notifications);
  update arcade_rooms set status='active';
  update arcade_rooms set status='complete';
  update arcade_rooms set status='complete';
  update arcade_rooms set status='active';
  update arcade_rooms set status='finished';
  assert (select count(*)=1 from user_notifications);
  assert exists(select from user_notifications where user_id=subscribed and kind='result'
    and route='/arcade/rooms/'||room and delivery_status='in_app_only' and payload->>'room_id'=room::text);
end $$;
rollback;
