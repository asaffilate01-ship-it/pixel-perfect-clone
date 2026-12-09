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
from generate_series(1,12)n;
\ir ../../docs/sql/private-tactical-rooms-candidate.sql
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_tactical_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_tactical_private.rooms','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_tactical_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('anon','public.fz_private_tactical_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003'; sport uuid:='00000000-0000-4000-8000-000000000010';
 request_key uuid:=gen_random_uuid(); rid uuid; child uuid; code text; token text; old_token text; x jsonb; state jsonb; res uuid; rev int; target int; i int;
begin
 assert fanzeno_tactical_private.choice_key('{"options":["19998","19999"],"accepted":["19999"]}')='19999';
 assert fanzeno_tactical_private.choice_key('{"options":["A","a"],"accepted":["A"]}') is null;
 assert fanzeno_tactical_private.choice_key('{"options":["A","B"],"accepted":["A","B"]}') is null;
 assert fanzeno_tactical_private.choice_key('{"options":[null,"B"],"accepted":["B"]}') is null;
 x:=public.fz_private_tactical_action(a,'create',jsonb_build_object('mode','tic-tac-toe','sportId',sport,'difficulty',2,'requestId',request_key));
 rid:=(x->'room'->>'id')::uuid; token:=x->>'invite';
 assert token ~ '^[a-f0-9]{32}$' and rid is not null;
 assert not exists(select 1 from fanzeno_tactical_private.rooms where invite_hash=convert_to(token,'UTF8'));
 x:=public.fz_private_tactical_action(a,'create',jsonb_build_object('mode','tic-tac-toe','sportId',sport,'difficulty',2,'requestId',request_key));
 assert (x->'room'->>'id')::uuid=rid and not x?'invite';
 assert public.fz_private_tactical_action(c,'read',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_tactical_action(a,'join',jsonb_build_object('invite',token))?'error';
 old_token:=token;
 x:=public.fz_private_tactical_action(a,'rotate',jsonb_build_object('roomId',rid));token:=x->>'invite';
 assert token<>old_token;
 assert public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',old_token))?'error';
 x:=public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';
 assert state->>'status'='lobby' and (state->>'seat')::int=2 and state->>'approvalCode' ~ '^[A-F0-9]{6}$';
 code:=state->>'approvalCode';rev:=(state->>'revision')::int;
 assert public.fz_private_tactical_action(b,'approve',jsonb_build_object('roomId',rid,'revision',rev))?'error';
 assert public.fz_private_tactical_action(a,'approve',jsonb_build_object('roomId',rid,'revision',rev-1))?'error';
 assert public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0))?'error';
 assert public.fz_private_tactical_action(a,'rotate',jsonb_build_object('roomId',rid))?'error';
 x:=public.fz_private_tactical_action(a,'read',jsonb_build_object('roomId',rid));assert x->'room'->>'approvalCode'=code;
 x:=public.fz_private_tactical_action(a,'decline',jsonb_build_object('roomId',rid,'revision',rev));
 assert x->'room'->>'hasGuest'='false';
 assert public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token))?'error';
 x:=public.fz_private_tactical_action(a,'rotate',jsonb_build_object('roomId',rid));token:=x->>'invite';
 x:=public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token));rev:=(x->'room'->>'revision')::int;
 x:=public.fz_private_tactical_action(b,'withdraw',jsonb_build_object('roomId',rid,'revision',rev));assert x->>'left'='true';
 assert public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',rid))?'error';
 x:=public.fz_private_tactical_action(a,'rotate',jsonb_build_object('roomId',rid));token:=x->>'invite';
 x:=public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';
 x:=public.fz_private_tactical_action(a,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='active' and state->'approvalCode'='null'::jsonb;
 assert public.fz_private_tactical_action(c,'join',jsonb_build_object('invite',token))?'error';
 assert public.fz_private_tactical_action(c,'read',jsonb_build_object('roomId',rid))?'error';
 rev:=(state->>'revision')::int;
 assert public.fz_private_tactical_action(b,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0))?'error';
 assert public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev-1,'target',0))?'error';
 x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0));state:=x->'room';
 assert state->'question'->>'prompt' is not null;
 assert not (state->'question'?'correct_choice') and not (state?'questionId');
 res:=(state->'question'->>'reservation')::uuid; rev:=(state->>'revision')::int;
 x:=public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',rid));assert x->'room'->'question'='null'::jsonb;
 x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev-1,'target',8));
 assert (x->'room'->'question'->>'reservation')::uuid=res;
 assert public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',gen_random_uuid(),'choice','Alpha'))?'error';
 assert public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Not offered'))?'error';
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Bravo'));
 assert x->>'correct'='false' and x->'room'->'board'->>0='0';state:=x->'room';
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Alpha'));
 assert x->>'duplicate'='true' and x->>'correct'='false' and ((x->'room')-'serverNow'::text)=(state-'serverNow'::text);
 -- B passes, A claims 0, B passes, A claims 1, B passes, A claims 2 and wins.
 for i in 0..2 loop
  x:=public.fz_private_tactical_action(b,'pass',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
  x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',i));state:=x->'room';
  x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
  assert x->>'correct'='true';
 end loop;
 assert state->>'winner'='1' and state->>'status'='finished' and state->>'reason'='line';
 assert (select count(*) from fanzeno_tactical_private.receipts where room_id=rid)=4;
 assert (select count(*) from fanzeno_tactical_private.room_questions where room_id=rid)=4;
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Alpha'));
 assert x->>'duplicate'='true' and x->>'correct'='false' and x->'room'->>'status'='finished';
 assert jsonb_array_length(public.fz_private_tactical_action(c,'list','{}')->'rooms')=0;
 -- Mutual consent is revocable before the second vote and creates exactly one fresh room.
 rev:=(state->>'revision')::int;
 assert public.fz_private_tactical_action(c,'rematch',jsonb_build_object('roomId',rid,'revision',rev,'ready',true))?'error';
 x:=public.fz_private_tactical_action(a,'rematch',jsonb_build_object('roomId',rid,'revision',rev,'ready',true));state:=x->'room';
 assert state->>'rematchRequested'='true' and state->'rematchId'='null'::jsonb;
 x:=public.fz_private_tactical_action(a,'rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',false));state:=x->'room';
 assert state->>'rematchRequested'='false';
 x:=public.fz_private_tactical_action(b,'rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 assert state->'rematchId'='null'::jsonb;
 x:=public.fz_private_tactical_action(a,'rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';child:=(state->>'rematchId')::uuid;
 assert child is not null and child<>rid and state->>'winner'='1' and state->>'status'='finished';
 x:=public.fz_private_tactical_action(b,'rematch',jsonb_build_object('roomId',rid,'revision',rev,'ready',true));assert (x->'room'->>'rematchId')::uuid=child;
 x:=public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',child));assert x->'room'->>'activeSeat'='2' and x->'room'->>'status'='active';
 assert (select count(*) from fanzeno_tactical_private.receipts where room_id=rid)=4;
 assert public.fz_private_tactical_action(c,'read',jsonb_build_object('roomId',child))?'error';
 -- Separate Connect Four match, legal drop, timeout; invite expires before join.
 x:=public.fz_private_tactical_action(a,'create',jsonb_build_object('mode','connect-four','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()));
 rid:=(x->'room'->>'id')::uuid;token:=x->>'invite';
 update fanzeno_tactical_private.rooms set invite_expires=clock_timestamp()-interval '1 second' where id=rid;
 assert public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token))?'error';
 x:=public.fz_private_tactical_action(a,'rotate',jsonb_build_object('roomId',rid));token:=x->>'invite';
 x:=public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';
 x:=public.fz_private_tactical_action(a,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',3));state:=x->'room';
 assert (state->'question'->>'target')::int=39;
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
 assert state->'board'->>38='1';
 update fanzeno_tactical_private.rooms set deadline=clock_timestamp()-interval '1 second' where id=rid;
 x:=public.fz_private_tactical_action(a,'read',jsonb_build_object('roomId',rid));assert x->'room'->>'reason'='timeout' and x->'room'->>'winner'='1';
 assert fanzeno_tactical_private.line_winner(array[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0],'connect-four')=1;
 -- Completed history remains accessible after play expiry but exposes no answer,
 -- board, invitation or opponent identity and is always scoped to the actor.
 update fanzeno_tactical_private.rooms set expires_at=clock_timestamp()-interval '1 second' where id=rid;
 x:=public.fz_private_tactical_action(a,'history','{}');
 assert jsonb_array_length(x->'history')=2;
 assert x->'history'->0->>'outcome'='win' and x->'history'->0->>'reason'='timeout';
 assert (x->'history'->0->>'turns')::int=1;
 assert not ((x->'history'->0)?'board') and not ((x->'history'->0)?'guest_id') and not ((x->'history'->0)?'question') and not ((x->'history'->0)?'invite');
 x:=public.fz_private_tactical_action(b,'history','{}');assert jsonb_array_length(x->'history')=2 and x->'history'->0->>'outcome'='loss';
 assert jsonb_array_length(public.fz_private_tactical_action(c,'history','{}')->'history')=0;
 update fanzeno_tactical_private.rooms set finished_at=clock_timestamp()-interval '31 days' where id=rid;
 assert jsonb_array_length(public.fz_private_tactical_action(a,'history','{}')->'history')=1;
 update fanzeno_tactical_private.requests set attempts=90,window_at=clock_timestamp() where actor=c;
 assert public.fz_private_tactical_action(c,'list','{}')?'error';
end $$;
-- Race fixtures exercise the same authenticated, locked room action, using
-- synthetic questions and a fixture entitlement. Never run against production.
delete from fanzeno_tactical_private.requests;
do $race$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';sport uuid:='00000000-0000-4000-8000-000000000010';
 x jsonb; state jsonb; rid uuid; child uuid; token text; res uuid; rev int;
begin
 -- Five-space and six-space awards must preserve exact capture and safe-square semantics.
 assert fanzeno_tactical_private.race_move(array[14,0,0,0,7,20,0,0],'ludo-four',1,1,6)=array[20,0,0,0,0,20,0,0];
 assert fanzeno_tactical_private.race_move(array[14,0,0,0,6,0,0,0],'ludo-four',1,1,5)=array[19,0,0,0,0,0,0,0];
 assert fanzeno_tactical_private.race_move(array[22,0,0,0,14,0,0,0],'ludo-four',1,1,5)=array[27,0,0,0,14,0,0,0];
 assert fanzeno_tactical_private.race_move(array[0,0,0,0,0,0,0,0],'ludo-four',1,1,5) is null;
 assert fanzeno_tactical_private.race_move(array[0,0,0,0,0,0,0,0],'ludo-four',1,5,6) is null;
 assert fanzeno_tactical_private.race_move(array[57,0,0,0,0,0,0,0],'ludo-four',1,1,6) is null;
 assert fanzeno_tactical_private.race_move(array[55,57,57,57,0,0,0,0],'ludo-four',1,1,5)=array[57,57,57,57,0,0,0,0];
 assert fanzeno_tactical_private.game_winner(array[57,57,57,57,0,0,0,0],'ludo-four')=1;
 assert fanzeno_tactical_private.race_move(array[8,0],'snakes-race',1,1,6)=array[28,0];
 assert fanzeno_tactical_private.race_move(array[11,0],'snakes-race',1,1,6)=array[7,0];
 assert fanzeno_tactical_private.race_move(array[99,0],'snakes-race',1,1,5)=array[100,0];
 assert fanzeno_tactical_private.race_move(array[0,0],'snakes-race',1,2,6) is null;
 -- Guest may play free but cannot create a Pro-only race.
 assert public.fz_private_tactical_action(b,'create',jsonb_build_object('mode','ludo-four','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_tactical_action(a,'create',jsonb_build_object('mode','ludo-four','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()));
 rid:=(x->'room'->>'id')::uuid;token:=x->>'invite';
 assert rid is not null and x->'room'->'board'='[0,0,0,0,0,0,0,0]'::jsonb;
 x:=public.fz_private_tactical_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';
 assert state->>'status'='lobby';
 x:=public.fz_private_tactical_action(a,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='active';
 assert public.fz_private_tactical_action(c,'read',jsonb_build_object('roomId',rid))?'error';
 x:=public.fz_private_tactical_action(a,'rivalry',jsonb_build_object('roomId',rid));assert (x->'rivalry'->>'matches')::int=1 and (x->'rivalry'->>'wins')::int=1;
 assert public.fz_private_tactical_action(c,'rivalry',jsonb_build_object('roomId',rid))?'error';
 rev:=(state->>'revision')::int;
 assert public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',4,'stride',6))?'error';
 assert public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0,'stride',5))?'error';
 x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',rev,'target',0,'stride',6));state:=x->'room';
 assert state->'question'->>'stride'='6';
 assert not ((state->'question')?'correct_choice');
 res:=(state->'question'->>'reservation')::uuid;rev:=(state->>'revision')::int;
 x:=public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',rid));assert x->'room'->'question'='null'::jsonb;
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Alpha'));state:=x->'room';
 assert state->'board'='[1,0,0,0,0,0,0,0]'::jsonb and state->>'activeSeat'='2';
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',rev,'reservation',res,'choice','Alpha'));assert x->>'duplicate'='true' and x->'room'->'board'=state->'board';
 x:=public.fz_private_tactical_action(b,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',0,'stride',6));state:=x->'room';
 x:=public.fz_private_tactical_action(b,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Bravo'));state:=x->'room';
 assert state->'board'='[1,0,0,0,0,0,0,0]'::jsonb and state->>'activeSeat'='1';
 -- Stage a late-game fixture; settlement, not the browser, determines the winner.
 update fanzeno_tactical_private.rooms set board=array[55,57,57,57,1,7,0,0] where id=rid;
 x:=public.fz_private_tactical_action(a,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',0,'stride',5));state:=x->'room';
 x:=public.fz_private_tactical_action(a,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
 assert state->>'status'='finished' and state->>'winner'='1' and state->>'reason'='race_finish';
 assert state->'board'='[57,57,57,57,1,7,0,0]'::jsonb;
 x:=public.fz_private_tactical_action(b,'rivalry',jsonb_build_object('roomId',rid));
 assert (x->'rivalry'->>'matches')::int=2 and (x->'rivalry'->>'losses')::int=2;
 assert not ((x->'rivalry')?'opponentId');
 assert exists(select 1 from jsonb_array_elements(public.fz_private_tactical_action(a,'history','{}')->'history') e where e->>'id'=rid::text and e->>'outcome'='win');
 x:=public.fz_private_tactical_action(a,'rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 x:=public.fz_private_tactical_action(b,'rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 child:=(state->>'rematchId')::uuid;assert child is not null;
 x:=public.fz_private_tactical_action(b,'read',jsonb_build_object('roomId',child));
 assert x->'room'->'board'='[0,0,0,0,0,0,0,0]'::jsonb and x->'room'->>'activeSeat'='2';
 -- Snakes: free host, one jump per answer, finish is server-owned.
 x:=public.fz_private_tactical_action(b,'create',jsonb_build_object('mode','snakes-race','sportId',sport,'difficulty',2,'requestId',gen_random_uuid()));
 rid:=(x->'room'->>'id')::uuid;token:=x->>'invite';
 x:=public.fz_private_tactical_action(a,'join',jsonb_build_object('invite',token));state:=x->'room';
 x:=public.fz_private_tactical_action(b,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 update fanzeno_tactical_private.rooms set board=array[99,50] where id=rid;
 x:=public.fz_private_tactical_action(b,'reserve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'target',0,'stride',5));state:=x->'room';
 x:=public.fz_private_tactical_action(b,'answer',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'reservation',state->'question'->>'reservation','choice','Alpha'));state:=x->'room';
 assert state->>'reason'='race_finish' and state->>'winner'='1' and state->'board'='[100,50]'::jsonb;
end $race$;
rollback;
