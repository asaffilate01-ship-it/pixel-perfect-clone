-- Run with psql against an empty disposable database.
\set ON_ERROR_STOP on
begin;
create role authenticated;
create role anon;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.user_id',true),'')::uuid $$;
create function public.has_staff_role() returns boolean language sql stable as $$ select auth.uid() = '00000000-0000-4000-8000-000000000002'::uuid $$;
create table arcade_rooms(id uuid default gen_random_uuid(), code text, mode_slug text default 'quiz-ludo', status text, created_at timestamptz default now(), turn_started_at timestamptz, turn_ends_at timestamptz, round_no integer default 1, active_seat integer default 0);
create table arcade_room_players(room_id uuid, status text);
\ir ../../supabase/migrations/20261129140000_staff_room_support.sql
insert into arcade_rooms(code,status,created_at,turn_started_at,turn_ends_at) values
('FZ-WAIT','lobby',now()-interval '16 minutes',null,null),
('FZ-FRESH','lobby',now(),null,null),
('FZ-LATE','active',now(),now()-interval '6 minutes',now()-interval '3 minutes'),
('FZ-GRACE','active',now(),now()-interval '4 minutes',now()-interval '1 minute'),
('FZ-CLOCK','active',now(),null,null),
('FZ-END','complete',now(),null,null);
insert into arcade_room_players select r.id,s.status from arcade_rooms r cross join (values ('ready'),('active')) as s(status) where r.code='FZ-WAIT';
set local role authenticated;
set local request.user_id = '00000000-0000-4000-8000-000000000001';
do $$ begin
  begin
    perform * from staff_room_support('FZ-END');
    raise exception 'ordinary player had staff access';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.user_id = '00000000-0000-4000-8000-000000000002';
do $$ begin
  assert (select array_agg(finding) from staff_room_support()) = array['missing_turn','overdue','waiting'];
  assert (select seats=2 and ready_seats=1 from staff_room_support(' fz-wait '));
  assert (select room_status='complete' and finding='normal' from staff_room_support('FZ-END'));
  assert (select count(*)=0 from staff_room_support('FZ-%'));
  assert not has_function_privilege('anon','staff_room_support(text)','EXECUTE');
end $$;
rollback;
