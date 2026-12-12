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
-- Published grid and athlete fixture (production table/column shapes).
create table public.grids(id uuid primary key,sport_id uuid not null,generated boolean not null,published_at timestamptz,scheduled_for date,difficulty smallint,row_criteria uuid[],column_criteria uuid[]);
create table public.criteria(id uuid primary key,label text not null,enabled boolean not null,sport_id uuid not null);
create table public.athletes(id uuid primary key,sport_id uuid not null,active boolean not null,verification_status text not null);
create table public.grid_answers(grid_id uuid,cell_index smallint,athlete_id uuid,verification_status text,primary key(grid_id,cell_index,athlete_id));
grant select on public.grids,public.criteria,public.athletes,public.grid_answers to service_role;
grant update on public.grid_answers to service_role;
insert into public.sports values('00000000-0000-4000-8000-000000000011',true);
insert into public.criteria select ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Criterion '||n,true,'00000000-0000-4000-8000-000000000010' from generate_series(1,6) n;
insert into public.athletes values
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',true,'verified'),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',true,'verified'),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000011',true,'verified'),
 ('20000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000010',true,'pending');
insert into public.grids
select ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'00000000-0000-4000-8000-000000000010',n=3,
 case when n=4 then clock_timestamp()+interval '1 day' else clock_timestamp()-interval '1 hour' end,
 (clock_timestamp() at time zone 'UTC')::date-case when n=1 then 1 else 0 end,2,
 array(select id from public.criteria where label in ('Criterion 1','Criterion 2','Criterion 3') order by label),
 array(select id from public.criteria where label in ('Criterion 4','Criterion 5','Criterion 6') order by label)
from generate_series(1,4) n;
-- Grid 1 is fully verified; grid 2 is newer but incomplete, grid 3 generated, grid 4 not yet published.
insert into public.grid_answers select g.id,c,'20000000-0000-4000-8000-000000000001','verified'
 from public.grids g cross join generate_series(0,8)c where g.id<>'30000000-0000-4000-8000-000000000002' or c<8;
\ir ../../docs/sql/private-tactical-rooms-candidate.sql
\ir ../../docs/sql/private-group-race-candidate.sql
do $$ begin
 assert not has_table_privilege('authenticated','fanzeno_group_private.grid_keys','SELECT');
 assert not has_table_privilege('anon','fanzeno_group_private.grid_receipts','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_group_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $grid$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';e uuid:='00000000-0000-4000-8000-000000000005';
 sport uuid:='00000000-0000-4000-8000-000000000010'; correct_id uuid:='20000000-0000-4000-8000-000000000001';
 wrong_id uuid:='20000000-0000-4000-8000-000000000002'; other_id uuid:='20000000-0000-4000-8000-000000000003'; pending_id uuid:='20000000-0000-4000-8000-000000000004';
 grid_id uuid:='30000000-0000-4000-8000-000000000001'; rid uuid; child uuid; first_room uuid; x jsonb; state jsonb; token text; req uuid; player uuid; i int;
begin
 x:=public.fz_private_group_action(a,'create',jsonb_build_object('capacity',3,'mode','daily-grid','sportId',sport,'difficulty',1,'requestId',gen_random_uuid()));state:=x->'room';rid:=(state->>'id')::uuid;first_room:=rid;
 assert rid is not null and state->'grid'='null'::jsonb and jsonb_array_length(state->'board')=9;
 assert public.fz_private_group_action(e,'read',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',correct_id,'requestId',gen_random_uuid()))?'error';
 foreach player in array array[b,c] loop
  x:=public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));token:=x->>'invite';
  x:=public.fz_private_group_action(player,'join',jsonb_build_object('invite',token));state:=x->'room';
  assert state->'grid'='null'::jsonb and jsonb_array_length(state->'board')=9;
  x:=public.fz_private_group_action(a,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
  x:=public.fz_private_group_action(player,'ready',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 end loop;
 x:=public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='active' and (state->'grid'->>'id')::uuid=grid_id;
 assert state->>'difficulty'='2' and state->'grid'->'rows'='["Criterion 1","Criterion 2","Criterion 3"]'::jsonb;
 assert (state->>'deadline')::timestamptz>clock_timestamp()+interval '175 seconds';
 assert (select count(*) from fanzeno_group_private.grid_keys where room_id=rid)=9;
 -- Wrong sport and unverified athlete IDs cannot consume a square.
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',other_id,'requestId',gen_random_uuid()))?'error';
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',pending_id,'requestId',gen_random_uuid()))?'error';
 assert public.fz_private_group_action(e,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',correct_id,'requestId',gen_random_uuid()))?'error';
 req:=gen_random_uuid();
 x:=public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',correct_id,'requestId',req));state:=x->'room';
 assert x->>'correct'='true' and state->'board'->>0='2';
 x:=public.fz_private_group_action(b,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',wrong_id,'requestId',gen_random_uuid()));state:=x->'room';
 assert x->>'correct'='false' and state->'board'->>0='1' and jsonb_array_length(state->'board')=9;
 assert state->'scores'->0->>'correct'='1' and state->'scores'->1->>'attempted'='1';
 assert not (state?'roster') and not (state?'grid_keys') and state->'question'='null'::jsonb;
 -- Duplicate request returns original result even if another seat has advanced.
 x:=public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',wrong_id,'requestId',req));
 assert x->>'duplicate'='true' and x->>'correct'='true' and x->'room'->'board'->>0='2';
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',1,'athleteId',correct_id,'requestId',req))?'error';
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',0,'athleteId',correct_id,'requestId',gen_random_uuid()))?'error';
 -- Later source edits cannot change the frozen match key.
 update public.grid_answers set verification_status='pending' where public.grid_answers.grid_id='30000000-0000-4000-8000-000000000001'::uuid and cell_index=1;
 x:=public.fz_private_group_action(c,'grid_answer',jsonb_build_object('roomId',rid,'cell',1,'athleteId',correct_id,'requestId',gen_random_uuid()));
 assert x->>'correct'='true' and x->'room'->'board'->>1='2';
 update public.grid_answers set verification_status='verified' where cell_index=1;
 -- A and C are tied on correct count, B wrong. Close at common deadline.
 update fanzeno_group_private.rooms set deadline=clock_timestamp()-interval '1 second',expires_at=clock_timestamp()-interval '1 millisecond' where id=rid;
 x:=public.fz_private_group_action(a,'history','{}');
 assert jsonb_array_length(x->'history')=1 and x->'history'->0->>'outcome'='draw' and x->'history'->0->>'score'='1';
 assert (select status='finished' and winner=0 and reason='grid_deadline' from fanzeno_group_private.rooms where id=rid);
 assert jsonb_array_length(public.fz_private_group_action(e,'history','{}')->'history')=0;
 -- Two seats: complete all 18 independent squares; first to complete waits for opponent.
 x:=public.fz_private_group_action(a,'create',jsonb_build_object('capacity',2,'mode','daily-grid','sportId',sport,'difficulty',1,'requestId',gen_random_uuid()));state:=x->'room';rid:=(state->>'id')::uuid;
 x:=public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',0));token:=x->>'invite';
 x:=public.fz_private_group_action(b,'join',jsonb_build_object('invite',token));state:=x->'room';
 x:=public.fz_private_group_action(a,'approve',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 x:=public.fz_private_group_action(b,'ready',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 x:=public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 for i in 0..8 loop
  x:=public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',i,'athleteId',correct_id,'requestId',gen_random_uuid()));state:=x->'room';
  assert state->>'status'='active';
 end loop;
 for i in 0..8 loop
  x:=public.fz_private_group_action(b,'grid_answer',jsonb_build_object('roomId',rid,'cell',i,'athleteId',case when i=8 then wrong_id else correct_id end,'requestId',gen_random_uuid()));state:=x->'room';
 end loop;
 assert state->>'status'='finished' and state->>'winner'='1' and state->>'reason'='grid_complete';
 assert state->'scores'->0->>'correct'='9' and state->'scores'->1->>'correct'='8';
 assert (select count(*) from fanzeno_group_private.grid_receipts where room_id=rid)=18;
 assert public.fz_private_group_action(a,'grid_answer',jsonb_build_object('roomId',rid,'cell',1,'athleteId',correct_id,'requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_group_action(b,'history','{}');assert jsonb_array_length(x->'history')=2 and x->'history'->0->>'outcome'='loss' and x->'history'->0->>'score'='8';
 assert not ((x->'history'->0)?'roster') and not ((x->'history'->0)?'grid_keys');
 -- Same-roster rematches never carry over board cells or frozen answer keys.
 x:=public.fz_private_group_action(a,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 x:=public.fz_private_group_action(b,'rematch_vote',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 x:=public.fz_private_group_action(a,'open_rematch',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';child:=(state->>'rematchId')::uuid;
 x:=public.fz_private_group_action(b,'read',jsonb_build_object('roomId',child));state:=x->'room';
 assert state->'grid'='null'::jsonb and state->'board'=to_jsonb(array_fill(0,array[9]));
 assert not exists(select 1 from fanzeno_group_private.grid_keys where room_id=child);
 assert not exists(select 1 from fanzeno_group_private.grid_receipts where room_id=child);
 x:=public.fz_private_group_action(b,'leave',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='finished' and state->>'reason'='cancelled' and state->>'lockedRoster'='true';
 x:=public.fz_private_group_action(a,'read',jsonb_build_object('roomId',child));
 assert x->'room'->>'reason'='cancelled';
 assert (select count(*) from fanzeno_group_private.grid_receipts where room_id=rid)=18;
 assert public.fz_private_group_action(b,'rematch_vote',jsonb_build_object('roomId',child,'revision',(state->>'revision')::int,'ready',true))?'error';
 x:=public.fz_private_group_action(b,'history','{}');assert jsonb_array_length(x->'history')=2;
 x:=public.fz_private_group_action(a,'rivalry',jsonb_build_object('roomId',rid));assert x->'rivalry'->>'matches'='1' and x->'rivalry'->'seats'->0->>'wins'='1';

end $grid$;
rollback;
