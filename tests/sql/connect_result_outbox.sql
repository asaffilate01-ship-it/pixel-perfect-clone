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
\ir ../../docs/sql/private-clubs-candidate.sql
\ir ../../docs/sql/private-leagues-candidate.sql
\ir ../../docs/sql/connect-result-outbox-candidate.sql
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_connect_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_connect_private.sessions','SELECT');
 assert not has_table_privilege('authenticated','fanzeno_connect_private.outbox','UPDATE');
 assert not has_function_privilege('authenticated','public.fz_connect_player_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('authenticated','fanzeno_connect_private.claim(uuid,uuid)','EXECUTE');
end $$;
set local role service_role;
do $connect$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 outsider uuid:=gen_random_uuid();sport uuid:='00000000-0000-4000-8000-000000000010';
 tenant uuid:=gen_random_uuid();tenant2 uuid:=gen_random_uuid();integration uuid:=gen_random_uuid();integration2 uuid:=gen_random_uuid();
 sa uuid;sb uuid;sc uuid;other_session uuid;cid uuid;season_key uuid;fid uuid;rid uuid;eid uuid;lease uuid;old_lease uuid;
 h uuid;aw uuid;rv int;rrev int;x jsonb;args jsonb;event jsonb;event2 jsonb;f record;
begin
 insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at) values(a,gen_random_uuid(),'Connect test club',clock_timestamp(),clock_timestamp()) returning id into cid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,a,'Alpha',clock_timestamp()),(cid,b,'Bravo',clock_timestamp());
 x:=public.fz_private_league_action(a,'create',jsonb_build_object('clubId',cid,'requestId',gen_random_uuid(),'format','single','sportId',sport,'difficulty',2));
 season_key:=(x->'season'->>'id')::uuid;
 args:=jsonb_build_object('clubId',cid,'seasonId',season_key,'revision',0);
 x:=public.fz_private_league_action(a,'consent',args||'{"consented":true}');
 x:=public.fz_private_league_action(b,'consent',args||'{"revision":1,"consented":true}');
 x:=public.fz_private_league_action(a,'activate',args||'{"revision":2}');
 rv:=(x->'season'->>'revision')::int;
 select ff.* into f from fanzeno_leagues_private.fixtures ff where ff.season_id=season_key;
 fid:=f.id;
 select p.actor into h from fanzeno_leagues_private.players p where p.season_id=season_key and p.member_id=f.home_member;
 select p.actor into aw from fanzeno_leagues_private.players p where p.season_id=season_key and p.member_id=f.away_member;
 insert into fanzeno_connect_private.integrations(tenant_id,integration_id,label) values(tenant,integration,'Meal pilot'),(tenant2,integration2,'Cricket pilot');
 insert into fanzeno_connect_private.sessions(tenant_id,integration_id,actor,expires_at) values(tenant,integration,h,clock_timestamp()+interval '1 day') returning id into sa;
 insert into fanzeno_connect_private.sessions(tenant_id,integration_id,actor,expires_at) values(tenant,integration,aw,clock_timestamp()+interval '1 day') returning id into sb;
 insert into fanzeno_connect_private.sessions(tenant_id,integration_id,actor,expires_at) values(tenant,integration,outsider,clock_timestamp()+interval '1 day') returning id into sc;
 insert into fanzeno_connect_private.sessions(tenant_id,integration_id,actor,expires_at) values(tenant2,integration2,h,clock_timestamp()+interval '1 day') returning id into other_session;
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))?'error';
 assert not exists(select 1 from fanzeno_connect_private.outbox);
 update fanzeno_connect_private.integrations set enabled=true,result_events=true;
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))?'error';
 args:=args||jsonb_build_object('fixtureId',fid,'revision',rv);
 x:=public.fz_private_league_action(h,'launch',args);rv:=(x->'season'->>'revision')::int;
 select ff.room_id into rid from fanzeno_leagues_private.fixtures ff where ff.id=fid;
 assert rid is not null;
 x:=public.fz_private_group_action(h,'ready',jsonb_build_object('roomId',rid,'revision',0,'ready',true));rrev:=(x->'room'->>'revision')::int;
 x:=public.fz_private_group_action(aw,'ready',jsonb_build_object('roomId',rid,'revision',rrev,'ready',true));rrev:=(x->'room'->>'revision')::int;
 x:=public.fz_private_group_action(h,'start',jsonb_build_object('roomId',rid,'revision',rrev));rrev:=(x->'room'->>'revision')::int;
 x:=public.fz_private_group_action(aw,'leave',jsonb_build_object('roomId',rid,'revision',rrev));assert x->'room'->>'winner'='1';
 x:=public.fz_private_league_action(h,'settle',args||jsonb_build_object('revision',rv));assert x->'season'->>'state'='complete';
 assert not exists(select 1 from fanzeno_connect_private.outbox);
 assert public.fz_connect_player_action(outsider,'share',jsonb_build_object('sessionId',sc,'fixtureId',fid))?'error';
 assert public.fz_connect_player_action(aw,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))?'error';
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',gen_random_uuid()))?'error';
 x:=public.fz_connect_player_action(h,'list',jsonb_build_object('fixtureId',fid));
 assert jsonb_array_length(x->'connections')=2 and not exists(select 1 from jsonb_array_elements(x->'connections') q where q?'actor' or q?'tenantId' or q?'playerRef' or q->>'id'=sb::text);
 x:=public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid));assert x->>'eventState'='queued';
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))->>'duplicate'='true';
 assert (select count(*) from fanzeno_connect_private.outbox)=1;
 assert fanzeno_connect_private.claim(tenant2,integration) is null;
 x:=fanzeno_connect_private.claim(tenant,integration);eid:=(x->>'id')::uuid;lease:=(x->>'leaseId')::uuid;
 assert eid is not null and lease is not null and x->>'attempt'='1' and not(x?'data');
 assert (x->>'leaseUntil')::timestamptz>clock_timestamp()+interval '50 seconds' and (x->>'leaseUntil')::timestamptz<=clock_timestamp()+interval '60 seconds';
 assert fanzeno_connect_private.claim(tenant,integration) is null;
 assert not fanzeno_connect_private.finish(tenant,integration,eid,lease,true);
 assert fanzeno_connect_private.authorize(tenant2,integration,eid,lease) is null;
 assert fanzeno_connect_private.authorize(tenant,integration,eid,gen_random_uuid()) is null;
 event:=fanzeno_connect_private.authorize(tenant,integration,eid,lease);
 assert event->>'id'=integration::text||':'||eid::text and event->>'tenantId'=tenant::text and event->'data'->>'game'='snakes' and event->'data'->>'outcome'='win';
 assert (select count(*) from jsonb_object_keys(event))=7 and (select count(*) from jsonb_object_keys(event->'data'))=4;
 assert position(rid::text in event::text)=0 and position(h::text in event::text)=0 and position(aw::text in event::text)=0;
 assert fanzeno_connect_private.finish(tenant,integration,eid,lease,false);
 assert fanzeno_connect_private.claim(tenant,integration) is null;
 update fanzeno_connect_private.outbox set next_at=clock_timestamp()-interval '1 second' where id=eid;
 old_lease:=lease;x:=fanzeno_connect_private.claim(tenant,integration);lease:=(x->>'leaseId')::uuid;
 assert x->>'attempt'='2' and lease<>old_lease;
 assert not fanzeno_connect_private.finish(tenant,integration,eid,old_lease,true);
 event2:=fanzeno_connect_private.authorize(tenant,integration,eid,lease);assert event2=event;
 assert fanzeno_connect_private.finish(tenant,integration,eid,lease,true);
 assert not fanzeno_connect_private.finish(tenant,integration,eid,lease,true);
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))->>'eventState'='delivered';
 assert public.fz_connect_player_action(aw,'share',jsonb_build_object('sessionId',sb,'fixtureId',fid))->>'eventState'='queued';
 x:=fanzeno_connect_private.claim(tenant,integration);eid:=(x->>'id')::uuid;lease:=(x->>'leaseId')::uuid;
 assert fanzeno_connect_private.authorize(tenant,integration,eid,lease)->'data'->>'outcome'='loss';
 assert public.fz_connect_player_action(h,'revoke',jsonb_build_object('sessionId',sb))?'error';
 assert public.fz_connect_player_action(aw,'revoke',jsonb_build_object('sessionId',sb))->>'revoked'='true';
 assert fanzeno_connect_private.authorize(tenant,integration,eid,lease) is null;
 assert not fanzeno_connect_private.finish(tenant,integration,eid,lease,true);
 assert (select o.state from fanzeno_connect_private.outbox o where o.id=eid)='cancelled';
 assert public.fz_connect_player_action(aw,'share',jsonb_build_object('sessionId',sb,'fixtureId',fid))?'error';
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',other_session,'fixtureId',fid))->>'eventState'='queued';
 x:=fanzeno_connect_private.claim(tenant2,integration2);eid:=(x->>'id')::uuid;lease:=(x->>'leaseId')::uuid;
 event2:=fanzeno_connect_private.authorize(tenant2,integration2,eid,lease);
 assert event2->'data'->>'playerRef'<>event->'data'->>'playerRef' and event2->'data'->>'matchRef'<>event->'data'->>'matchRef';
 update fanzeno_connect_private.outbox set lease_until=clock_timestamp()-interval '1 second' where id=eid;
 assert fanzeno_connect_private.authorize(tenant2,integration2,eid,lease) is null;
 assert not fanzeno_connect_private.finish(tenant2,integration2,eid,lease,true);
 x:=fanzeno_connect_private.claim(tenant2,integration2);lease:=(x->>'leaseId')::uuid;
 assert x->>'attempt'='2';
 update fanzeno_connect_private.integrations set enabled=false where integration_id=integration2;
 assert fanzeno_connect_private.authorize(tenant2,integration2,eid,lease) is null;
 assert (select o.state from fanzeno_connect_private.outbox o where o.id=eid)='cancelled';
 -- A knockout is a new, separately reviewed competition format. Existing grants
 -- cannot export it, even if the same players and valid result are present.
 update fanzeno_leagues_private.seasons set format='knockout' where id=season_key;
 assert not exists(select 1 from fanzeno_connect_private.own_result(h,fid,clock_timestamp()));
 assert public.fz_connect_player_action(h,'share',jsonb_build_object('sessionId',sa,'fixtureId',fid))?'error';
end $connect$;
rollback;
