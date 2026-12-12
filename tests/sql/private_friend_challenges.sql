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
\ir ../../docs/sql/private-social-connections-candidate.sql
\ir ../../docs/sql/private-friend-challenges-candidate.sql
do $$ begin
 assert not has_table_privilege('authenticated','fanzeno_social_private.challenges','SELECT');
 assert not has_function_privilege('anon','public.fz_private_challenge_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('authenticated','public.fz_private_challenge_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $challenge$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';d uuid:='00000000-0000-4000-8000-000000000004';
 sport uuid:='00000000-0000-4000-8000-000000000010';cid uuid;other_cid uuid;req jsonb;req_id uuid:=gen_random_uuid();challenge_id uuid;rid uuid;
 x jsonb;v jsonb;state jsonb;rev int;old_room uuid;i int;
begin
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 values(a,b,a,'connected','Red Fan','Blue Fan','group','snakes-race',1,2,clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '7 days') returning id into cid;
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 values(a,c,a,'pending','Red Fan',null,'group','snakes-race',1,2,clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '7 days') returning id into other_cid;
 req:=jsonb_build_object('connectionId',cid,'requestId',req_id,'mode','snakes-race','sportId',sport,'difficulty',2);
 assert public.fz_private_challenge_action(c,'send',req)?'error';
 assert public.fz_private_challenge_action(a,'send',req||jsonb_build_object('connectionId',other_cid))?'error';
 assert public.fz_private_challenge_action(b,'send',req||'{"mode":"ludo-four"}'::jsonb)?'error';
 x:=public.fz_private_challenge_action(a,'send',req);v:=x->'challenge';challenge_id:=(v->>'id')::uuid;rev:=(v->>'revision')::int;
 assert challenge_id is not null and v->>'direction'='outgoing' and v->>'status'='pending' and v->'roomId'='null'::jsonb;
 assert v->>'peerLabel'='Blue Fan' and not(v?'sender') and not(v?'recipient') and not(v?'invite');
 assert not exists(select 1 from fanzeno_group_private.rooms);
 x:=public.fz_private_challenge_action(a,'send',req);assert x->>'duplicate'='true' and (x->'challenge'->>'id')::uuid=challenge_id;
 assert public.fz_private_challenge_action(a,'send',req||'{"difficulty":3}'::jsonb)?'error';
 assert public.fz_private_challenge_action(b,'send',req||jsonb_build_object('requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_challenge_action(b,'list','{"page":0}');assert x->'challenges'->0->>'direction'='incoming' and x->'challenges'->0->>'peerLabel'='Red Fan';
 assert jsonb_array_length(public.fz_private_challenge_action(c,'list','{"page":0}')->'challenges')=0;
 assert public.fz_private_challenge_action(a,'accept',jsonb_build_object('challengeId',challenge_id,'revision',rev))?'error';
 assert public.fz_private_challenge_action(c,'accept',jsonb_build_object('challengeId',challenge_id,'revision',rev))?'error';
 assert public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',rev+1))?'error';
 x:=public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',rev));v:=x->'challenge';rid:=(v->>'roomId')::uuid;old_room:=rid;
 assert rid is not null and v->>'status'='accepted';
 assert (select roster=array[a,b] and host_id=a and capacity=2 and locked_roster and ready=array[false,false] and invite_hash is null and status='lobby' from fanzeno_group_private.rooms where id=rid);
 x:=public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',rev));
 assert x->>'duplicate'='true' and (x->'challenge'->>'roomId')::uuid=rid;
 assert (select count(*) from fanzeno_group_private.rooms)=1;
 assert public.fz_private_group_action(c,'read',jsonb_build_object('roomId',rid))?'error';
 assert public.fz_private_group_action(a,'invite',jsonb_build_object('roomId',rid,'revision',0))?'error';
 assert public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',0))?'error';
 x:=public.fz_private_group_action(a,'ready',jsonb_build_object('roomId',rid,'revision',0,'ready',true));state:=x->'room';
 x:=public.fz_private_group_action(b,'ready',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int,'ready',true));state:=x->'room';
 x:=public.fz_private_group_action(a,'start',jsonb_build_object('roomId',rid,'revision',(state->>'revision')::int));state:=x->'room';
 assert state->>'status'='active';
 -- Blocking the friendship prevents redemption of a pending challenge but
 -- does not mutate an already accepted or independently invited game.
 x:=public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid()));v:=x->'challenge';challenge_id:=(v->>'id')::uuid;
 x:=public.fz_private_social_action(b,'block',jsonb_build_object('connectionId',cid,'revision',0));
 assert x->'connection'->>'status'='blocked';
 assert public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 assert public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid()))?'error';
 assert jsonb_array_length(public.fz_private_challenge_action(a,'list','{"page":0}')->'challenges')=0;
 assert (select status='active' from fanzeno_group_private.rooms where id=old_room);
 -- Restore a synthetic friendship; old pending requests cannot revive.
 update fanzeno_social_private.connections set state='connected',blocked_a=false,blocked_b=false,label_a='Red Fan',label_b='Blue Fan',requested_at=clock_timestamp(),updated_at=clock_timestamp(),revision=revision+1 where id=cid;
 assert public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 x:=public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid(),'mode','daily-grid','difficulty',4));v:=x->'challenge';challenge_id:=(v->>'id')::uuid;
 assert v->>'difficulty'='2';
 assert public.fz_private_challenge_action(a,'decline',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 x:=public.fz_private_challenge_action(b,'decline',jsonb_build_object('challengeId',challenge_id,'revision',0));assert x->>'removed'='true';
 x:=public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid()));v:=x->'challenge';challenge_id:=(v->>'id')::uuid;
 assert public.fz_private_challenge_action(b,'withdraw',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 x:=public.fz_private_challenge_action(a,'withdraw',jsonb_build_object('challengeId',challenge_id,'revision',0));assert x->>'removed'='true';
 x:=public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid()));v:=x->'challenge';challenge_id:=(v->>'id')::uuid;
 update fanzeno_social_private.challenges set expires_at=clock_timestamp()-interval '1 second' where id=challenge_id;
 assert public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 -- Host cap remains enforced by the shared account lock during acceptance.
 insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,expires_at)
 select a,gen_random_uuid(),'snakes-race',sport,2,2,array[a,null::uuid],array[true,false],array[false,false],array[0,0],clock_timestamp()+interval '30 minutes' from generate_series(1,2);
 x:=public.fz_private_challenge_action(a,'send',req||jsonb_build_object('requestId',gen_random_uuid()));v:=x->'challenge';challenge_id:=(v->>'id')::uuid;
 assert public.fz_private_challenge_action(b,'accept',jsonb_build_object('challengeId',challenge_id,'revision',0))?'error';
 assert (select count(*) from fanzeno_group_private.rooms)=3;
end $challenge$;
rollback;
