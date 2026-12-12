-- Disposable PostgreSQL only. Synthetic questions, never production content.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.sports(id uuid primary key,enabled boolean not null);
create table public.question_bank(id uuid primary key,sport_id uuid not null,active boolean not null,
 verification_status text not null,question_type text not null,difficulty_percentile numeric not null,
 valid_from date,valid_to date,prompt_i18n jsonb not null,answer_rule jsonb not null);
grant select on public.sports,public.question_bank to service_role;
-- Production uses the existing entitlement RPC. This fixture grants only player A.
create function public.can_host_game(p_user_id uuid,p_mode_slug text) returns boolean
language sql stable security invoker as $ent$ select p_user_id='00000000-0000-4000-8000-000000000001'::uuid and p_mode_slug='quiz-ludo' $ent$;
revoke execute on function public.can_host_game(uuid,text) from public,anon,authenticated;
grant execute on function public.can_host_game(uuid,text) to service_role;
insert into public.sports values('00000000-0000-4000-8000-000000000010',true);
insert into public.question_bank
select gen_random_uuid(),'00000000-0000-4000-8000-000000000010',true,'verified','single_choice',0.30,null,null,
 jsonb_build_object('en','Synthetic fixture question '||n||': pick Alpha.'),
 '{"options":["Alpha","Bravo","Charlie"],"accepted":["Alpha"]}'::jsonb
from generate_series(1,20)n;
\ir ../../docs/sql/private-tactical-rooms-candidate.sql
\ir ../../docs/sql/private-group-race-candidate.sql
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_group_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_group_private.rooms','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_group_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('anon','public.fz_private_group_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $group$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';d uuid:='00000000-0000-4000-8000-000000000004';e uuid:='00000000-0000-4000-8000-000000000005';
 sport uuid:='00000000-0000-4000-8000-000000000010'; req uuid:=gen_random_uuid(); rid uuid; child uuid; original uuid; x jsonb; state jsonb; token text; old_token text; player uuid; rev int; res uuid; i int;
begin
 -- Shared-track coordinates: seat 1 landing at 40 captures seats 2 and 3,
 -- but 40 is protected. Landing at 41 captures all three rivals.
 assert fanzeno_group_private.move_board(array[35,0,0,0,28,0,0,0,15,0,0,0,2,0,0,0],'ludo-four',4,1,0,6,array[false,false,false,false])=array[41,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
 assert fanzeno_group_private.move_board(array[35,0,0,0,27,0,0,0,14,0,0,0,1,0,0,0],'ludo-four',4,1,0,5,array[false,false,false,false])=array[40,0,0,0,27,0,0,0,14,0,0,0,1,0,0,0];
 assert fanzeno_group_private.move_board(array_fill(0,array[16]),'ludo-four',4,4,0,5,array[false,false,false,false]) is null;
 assert fanzeno_group_private.move_board(array_fill(0,array[16]),'ludo-four',4,4,0,6,array[false,false,false,true]) is null;
 assert fanzeno_group_private.move_board(array[8,0,0],'snakes-race',3,1,0,6,array[false,false,false])=array[28,0,0];
 assert fanzeno_group_private.next_seat(4,3,array[false,true,false,true])=1;
 assert fanzeno_group_private.next_seat(4,1,array[false,true,true,false])=4;
 assert public.fz_private_group_action(b,'create',jsonb_build_object('capacity',4,'mode','ludo-four','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_group_action(a,'create',jsonb_build_object('capacity',4,'mode','ludo-four','sportId',sport,'difficulty',2,'requestId',req));state:=x->'room';rid:=(state->>'id')::uuid;
 assert rid is not null and state->'seats'='["ready","open","open","open"]'::jsonb;
 assert jsonb_array_length(state->'board')=16;
 x:=public.fz_private_group_action(a,'create',jsonb_build_object('capacity',4,'mode','ludo-four','sportId',sport,'difficulty',2,'requestId',req));assert (x->'room'->>'id')::uuid=rid;
 assert public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',0))?'error';
 assert public.fz_private_group_action(e,'read',jsonb_build_object('roomId',rid))?'error';
 x:=public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',0));state:=x->'room';old_token:=x->>'invite';
 x:=public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';token:=x->>'invite';
 assert token<>old_token and public.fz_private_group_action(b,'join',jsonb_build_object('invite',old_token))?'error';
 assert public.fz_private_group_action(a,'join',jsonb_build_object('invite',token))?'error';
 x:=public.fz_private_group_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';rev:=(state->>'revision')::int;
 assert state->>'seat'='0' and state->>'approvalCode' ~ '^[A-F0-9]{6}$';
 assert not (state?'roster') and not (state?'host_id') and state->'question'='null'::jsonb;
 assert public.fz_private_group_action(c,'join',jsonb_build_object('invite',token))?'error';
 assert public.fz_private_group_action(b,'approve',jsonb_build_object('roomId',rid,'revision',rev))?'error';
 assert public.fz_private_group_action(a,'approve',jsonb_build_object('roomId',rid,'revision',rev-1))?'error';
 x:=public.fz_private_group_action(b,'leave',jsonb_build_object('roomId',rid,'revision',rev));assert x->>'left'='true';
 assert public.fz_private_group_action(b,'read',jsonb_build_object('roomId',rid))?'error';
 x:=public.fz_private_group_action(a,'read',jsonb_build_object('roomId',rid));state:=x->'room';
 -- Add each guest independently; existing admitted members cannot see another guest's confirmation code.
 foreach player in array array[b,c,d] loop
  x:=public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';token:=x->>'invite';
  x:=public.fz_private_group_action(player,'join',jsonb_build_object('invite',token));state:=x->'room';rev:=(state->>'revision')::int;
  assert state->>'seat'='0';
  if player<>b then
   x:=public.fz_private_group_action(b,'read',jsonb_build_object('roomId',rid));assert x->'room'->'approvalCode'='null'::jsonb;
  end if;
  x:=public.fz_private_group_action(a,'approve',jsonb_build_object('roomId',rid,'revision',rev));state:=x->'room';
  assert not (state->>'hasPending')::boolean;
  assert public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int))?'error';
  x:=public.fz_private_group_action(player,'ready',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 end loop;
 assert state->'seats'='["ready","ready","ready","ready"]'::jsonb;
 assert public.fz_private_group_action(d,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int))?'error';
 x:=public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='active' and state->>'activeSeat'='1';
 rev:=(state->>'revision')::int;
 assert public.fz_private_group_action(b,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0,'stride',6))?'error';
 assert public.fz_private_group_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0,'stride',5))?'error';
 assert public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',rev))?'error';
 x:=public.fz_private_group_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0,'stride',6));state:=x->'room';res:=(state->'question'->>'reservation')::uuid;rev:=(state->>'revision')::int;
 assert res is not null and not ((state->'question')?'answer_key');
 x:=public.fz_private_group_action(d,'read',jsonb_build_object('roomId',rid));assert x->'room'->'question'='null'::jsonb;
 x:=public.fz_private_group_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Alpha'));state:=x->'room';
 assert state->'board'->>0='1' and state->>'activeSeat'='2';
 x:=public.fz_private_group_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Bravo'));
 assert x->>'duplicate'='true' and x->>'correct'='true' and x->'room'->'board'=state->'board';
 assert (select count(*) from fanzeno_group_private.receipts where room_id=rid)=1;
 -- Out-of-turn forfeiture does not advance the live seat or discard its question.
 x:=public.fz_private_group_action(b,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',1,'stride',6));state:=x->'room';res:=(state->'question'->>'reservation')::uuid;
 x:=public.fz_private_group_action(c,'leave',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'activeSeat'='2' and state->'seats'->>2='forfeited';
 x:=public.fz_private_group_action(b,'read',jsonb_build_object('roomId',rid));state:=x->'room';assert state->'question'->>'reservation'=res::text;
 x:=public.fz_private_group_action(b,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',res,'choice','Bravo'));state:=x->'room';
 assert state->>'activeSeat'='4' and state->'board'->>5='0';
 update fanzeno_group_private.rooms set deadline=clock_timestamp()-interval '1 second' where id=rid;
 x:=public.fz_private_group_action(a,'read',jsonb_build_object('roomId',rid));state:=x->'room';
 assert state->>'activeSeat'='1' and state->'seats'->>3='forfeited' and state->>'status'='active';
 -- One more server-confirmed move finishes all four tokens.
 update fanzeno_group_private.rooms set board=array[55,57,57,57,1,0,0,0,0,0,0,0,0,0,0,0] where id=rid;
 x:=public.fz_private_group_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',0,'stride',5));state:=x->'room';
 x:=public.fz_private_group_action(a,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
 assert state->>'status'='finished' and state->>'winner'='1' and state->>'reason'='race_finish';
 x:=public.fz_private_group_action(a,'history','{}');
 assert jsonb_array_length(x->'history')=1 and x->'history'->0->>'outcome'='win' and x->'history'->0->'score'='null'::jsonb;
 x:=public.fz_private_group_action(d,'history','{}');
 assert jsonb_array_length(x->'history')=1 and x->'history'->0->>'outcome'='loss';
 assert not ((x->'history'->0)?'roster');

 assert jsonb_array_length(public.fz_private_group_action(e,'list','{}')->'rooms')=0;
 assert jsonb_array_length(public.fz_private_group_action(d,'list','{}')->'rooms')=1;
 -- The first race has a four-player result, including two forfeits.
 original:=rid;
 x:=public.fz_private_group_action(a,'rivalry',jsonb_build_object('roomId',rid));
 assert x->'rivalry'->>'yourSeat'='1' and x->'rivalry'->>'matches'='1';
 assert x->'rivalry'->'seats'->0->>'wins'='1' and x->'rivalry'->'seats'->2->>'forfeits'='1';
 assert public.fz_private_group_action(e,'rivalry',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_group_action(e,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true))?'error';
 assert public.fz_private_group_action(a,'open_rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int))?'error';
 foreach player in array array[a,b,c,d] loop
  x:=public.fz_private_group_action(player,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 end loop;
 assert state->'rematchVotes'='[true,true,true,true]'::jsonb and state->'rematchId'='null'::jsonb;
 assert public.fz_private_group_action(b,'open_rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int))?'error';
 x:=public.fz_private_group_action(d,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',false));state:=x->'room';
 assert state->'rematchVotes'='[true,true,true,false]'::jsonb;
 assert public.fz_private_group_action(a,'open_rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int))?'error';
 x:=public.fz_private_group_action(d,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 rev:=(state->>'revision')::int;
 x:=public.fz_private_group_action(a,'open_rematch',jsonb_build_object('roomId',rid,'revision',rev));state:=x->'room';child:=(state->>'rematchId')::uuid;
 assert child is not null and child<>rid and state->>'status'='finished' and state->>'winner'='1';
 x:=public.fz_private_group_action(a,'open_rematch',jsonb_build_object('roomId',rid,'revision',rev));assert (x->'room'->>'rematchId')::uuid=child;
 assert (select count(*) from fanzeno_group_private.rooms where rematch_of=rid)=1;
 assert public.fz_private_group_action(e,'read',jsonb_build_object('roomId',child))?'error';
 x:=public.fz_private_group_action(b,'read',jsonb_build_object('roomId',child));state:=x->'room';
 assert state->>'lockedRoster'='true' and state->>'startingSeat'='2' and state->'seats'='["seated","seated","seated","seated"]'::jsonb;
 assert state->'board'=to_jsonb(array_fill(0,array[16])) and state->'question'='null'::jsonb;
 assert not exists(select 1 from fanzeno_group_private.receipts where room_id=child);
 assert public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int))?'error';
 assert public.fz_private_group_action(a,'start',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int))?'error';
 foreach player in array array[a,b,c,d] loop
  x:=public.fz_private_group_action(player,'ready',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 end loop;
 x:=public.fz_private_group_action(a,'start',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'activeSeat'='2' and state->>'status'='active';
 update fanzeno_group_private.rooms set board=array[0,0,0,0,55,57,57,57,0,0,0,0,0,0,0,0] where id=child;
 x:=public.fz_private_group_action(b,'reserve',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int,'target',0,'stride',5));state:=x->'room';
 x:=public.fz_private_group_action(b,'answer',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
 assert state->>'winner'='2' and state->>'status'='finished';
 assert (select winner=1 and status='finished' from fanzeno_group_private.rooms where id=original);
 -- A fixture for the same members in a different seating order; one other
 -- group with a different member must not affect the rivalry.
 insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,status,winner,reason,finished_at,expires_at)
 values(b,gen_random_uuid(),'snakes-race',sport,2,4,array[b,d,a,c],array[true,true,true,true],array[false,false,false,false],array[100,0,0,0],'finished',1,'race_finish',clock_timestamp(),clock_timestamp()-interval '1 second'),
 (a,gen_random_uuid(),'snakes-race',sport,2,4,array[a,b,c,e],array[true,true,true,true],array[false,false,false,false],array[100,0,0,0],'finished',1,'race_finish',clock_timestamp(),clock_timestamp()-interval '1 second');
 update fanzeno_group_private.rooms set expires_at=clock_timestamp()-interval '1 second' where id=original;
 x:=public.fz_private_group_action(a,'rivalry',jsonb_build_object('roomId',original));
 assert x->'rivalry'->>'matches'='3' and x->'rivalry'->'seats'->0->>'wins'='1' and x->'rivalry'->'seats'->1->>'wins'='2';
 assert x->'rivalry'->'seats'->2->>'forfeits'='1' and not ((x->'rivalry')?'roster');
 assert public.fz_private_group_action(e,'rivalry',jsonb_build_object('roomId',original))?'error';
 assert public.fz_private_group_action(a,'read',jsonb_build_object('roomId',original))?'error';
 -- Free three-seat Snakes group. A decline invalidates the applicant and rotates the code.
 x:=public.fz_private_group_action(b,'create',jsonb_build_object('capacity',3,'mode','snakes-race','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()));state:=x->'room';rid:=(state->>'id')::uuid;
 assert jsonb_array_length(state->'board')=3;
 x:=public.fz_private_group_action(b,'invite',jsonb_build_object('roomId',rid,'revision',0));token:=x->>'invite';
 x:=public.fz_private_group_action(e,'join',jsonb_build_object('invite',token));state:=x->'room';
 x:=public.fz_private_group_action(b,'decline',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert public.fz_private_group_action(e,'read',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_group_action(e,'join',jsonb_build_object('invite',token))?'error';
 foreach player in array array[a,d] loop
  x:=public.fz_private_group_action(b,'invite',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));token:=x->>'invite';
  x:=public.fz_private_group_action(player,'join',jsonb_build_object('invite',token));state:=x->'room';
  x:=public.fz_private_group_action(b,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
  x:=public.fz_private_group_action(player,'ready',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 end loop;
 x:=public.fz_private_group_action(b,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 x:=public.fz_private_group_action(a,'leave',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 x:=public.fz_private_group_action(d,'leave',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='finished' and state->>'winner'='1' and state->>'reason'='last_player';
 update fanzeno_tactical_private.requests set attempts=90,window_at=clock_timestamp() where actor=e;
 assert public.fz_private_group_action(e,'list','{}')?'error';
end $group$;
rollback;
