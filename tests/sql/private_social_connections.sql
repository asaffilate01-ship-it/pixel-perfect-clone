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
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_social_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_social_private.connections','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_social_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('anon','public.fz_private_social_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $social$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';d uuid:='00000000-0000-4000-8000-000000000004';e uuid:='00000000-0000-4000-8000-000000000005';
 sport uuid:='00000000-0000-4000-8000-000000000010';rid uuid;tid uuid;cid uuid;other_cid uuid; rev int; x jsonb; v jsonb; req jsonb; i int;
begin
 -- Completed four-player group, plus a completed tactical match. Fixture rows
 -- are synthetic; no personal data or production database access.
 insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,status,winner,reason,finished_at,expires_at)
 values(a,gen_random_uuid(),'snakes-race',sport,2,4,array[a,b,c,d],array[true,true,true,true],array[false,false,false,false],array[100,0,0,0],'finished',1,'race_finish',clock_timestamp()-interval '1 minute',clock_timestamp()-interval '1 second') returning id into rid;
 insert into fanzeno_tactical_private.rooms(host_id,guest_id,create_key,mode,sport_id,difficulty,invite_expires,expires_at,status,board,winner,reason,finished_at)
 values(a,b,gen_random_uuid(),'tic-tac-toe',sport,2,clock_timestamp()-interval '1 hour',clock_timestamp()-interval '1 second','finished',array_fill(0,array[9]),1,'line',clock_timestamp()-interval '1 minute') returning id into tid;
 req:=jsonb_build_object('kind','group','roomId',rid,'peerSeat',2,'label','Red Fan');
 assert public.fz_private_social_action(e,'request',req)?'error';
 assert public.fz_private_social_action(a,'request',req||'{"peerSeat":1}'::jsonb)?'error';
 assert public.fz_private_social_action(a,'request',req||'{"peerSeat":5}'::jsonb)?'error';
 assert public.fz_private_social_action(a,'request',req||'{"label":"<script>"}'::jsonb)?'error';
 x:=public.fz_private_social_action(a,'request',req);v:=x->'connection';cid:=(v->>'id')::uuid;
 assert cid is not null and v->>'status'='outgoing' and v->>'myLabel'='Red Fan' and v->'peerLabel'='null'::jsonb;
 assert not(v?'account_a') and not(v?'account_b') and not(v?'requester');
 x:=public.fz_private_social_action(a,'request',req);assert (x->'connection'->>'id')::uuid=cid;
 assert (select count(*) from fanzeno_social_private.request_log where actor=a)=1;
 x:=public.fz_private_social_action(b,'request',req||'{"peerSeat":1,"label":"Blue Fan"}'::jsonb);v:=x->'connection';
 assert v->>'status'='incoming' and v->>'peerLabel'='Red Fan' and v->'myLabel'='null'::jsonb;
 rev:=(v->>'revision')::int;
 assert public.fz_private_social_action(a,'accept',jsonb_build_object('connectionId',cid,'revision',rev,'label','Red Fan'))?'error';
 assert public.fz_private_social_action(e,'accept',jsonb_build_object('connectionId',cid,'revision',rev,'label','Outsider'))?'error';
 x:=public.fz_private_social_action(b,'accept',jsonb_build_object('connectionId',cid,'revision',rev,'label','Blue Fan'));v:=x->'connection';
 assert v->>'status'='connected' and v->>'myLabel'='Blue Fan' and v->>'peerLabel'='Red Fan';
 x:=public.fz_private_social_action(a,'list','{"page":0}');assert x->'connections'->0->>'peerLabel'='Blue Fan';
 assert jsonb_array_length(public.fz_private_social_action(e,'list','{"page":0}')->'connections')=0;
 assert public.fz_private_social_action(a,'rename',jsonb_build_object('connectionId',cid,'revision',rev,'label','Late'))?'error';
 x:=public.fz_private_social_action(a,'rename',jsonb_build_object('connectionId',cid,'revision',(v->>'revision')::int,'label','Red Captain'));v:=x->'connection';
 assert v->>'myLabel'='Red Captain';
 x:=public.fz_private_social_action(b,'list','{"page":0}');assert x->'connections'->0->>'peerLabel'='Red Captain';
 x:=public.fz_private_social_action(b,'block',jsonb_build_object('connectionId',cid,'revision',(v->>'revision')::int));v:=x->'connection';
 assert v->>'status'='blocked' and v->'myLabel'='null'::jsonb and v->'peerLabel'='null'::jsonb;
 assert jsonb_array_length(public.fz_private_social_action(a,'list','{"page":0}')->'connections')=0;
 assert public.fz_private_social_action(a,'request',req)?'error';
 assert public.fz_private_social_action(a,'request',jsonb_build_object('kind','tactical','roomId',tid,'peerSeat',2,'label','Red Fan'))?'error';
 assert public.fz_private_social_action(a,'unblock',jsonb_build_object('connectionId',cid,'revision',(v->>'revision')::int))?'error';
 x:=public.fz_private_social_action(b,'unblock',jsonb_build_object('connectionId',cid,'revision',(v->>'revision')::int));assert x->>'removed'='true';
 assert public.fz_private_social_action(a,'request',req)?'error';
 -- Expired/declined requests cannot be accepted. New pair through tactical
 -- source still follows the same canonical identity and cooldown.
 update fanzeno_social_private.connections set updated_at=clock_timestamp()-interval '25 hours' where id=cid;
 x:=public.fz_private_social_action(a,'request',jsonb_build_object('kind','tactical','roomId',tid,'peerSeat',2,'label','Red Fan'));v:=x->'connection';
 assert v->>'status'='outgoing' and (v->>'id')::uuid=cid;
 x:=public.fz_private_social_action(b,'decline',jsonb_build_object('connectionId',cid,'revision',(v->>'revision')::int));assert x->>'removed'='true';
 assert public.fz_private_social_action(a,'request',req)?'error';
 x:=public.fz_private_social_action(a,'request',req||'{"peerSeat":3}'::jsonb);v:=x->'connection';other_cid:=(v->>'id')::uuid;
 update fanzeno_social_private.connections set expires_at=clock_timestamp()-interval '1 second' where id=other_cid;
 assert public.fz_private_social_action(c,'accept',jsonb_build_object('connectionId',other_cid,'revision',(v->>'revision')::int,'label','Third Fan'))?'error';
 assert jsonb_array_length(public.fz_private_social_action(c,'list','{"page":0}')->'connections')=0;
 -- Valid match source is recent and finished; no new requests from older match.
 update fanzeno_group_private.rooms set finished_at=clock_timestamp()-interval '31 days' where id=rid;
 assert public.fz_private_social_action(a,'request',req||'{"peerSeat":4}'::jsonb)?'error';
 update fanzeno_group_private.rooms set finished_at=clock_timestamp()-interval '1 minute' where id=rid;
 insert into fanzeno_social_private.request_log(actor,requested_at) select a,clock_timestamp() from generate_series(1,10);
 assert public.fz_private_social_action(a,'request',req||'{"peerSeat":4}'::jsonb)?'error';
 -- Paging: add isolated synthetic connected rows with deterministic UUIDs.
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 select d,('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,d,'connected','Fourth Fan','Test Fan','group','snakes-race',1,2,
  clock_timestamp(),clock_timestamp(),clock_timestamp()-make_interval(secs=>n),clock_timestamp()+interval '7 days'
 from generate_series(1,53)n;
 x:=public.fz_private_social_action(d,'list','{"page":0}');assert jsonb_array_length(x->'connections')=50 and x->>'hasMore'='true';
 x:=public.fz_private_social_action(d,'list','{"page":1}');assert jsonb_array_length(x->'connections')=3 and x->>'hasMore'='false';
 x:=public.fz_private_social_action(d,'list','{"page":2}');assert jsonb_array_length(x->'connections')=0;
end $social$;
rollback;
