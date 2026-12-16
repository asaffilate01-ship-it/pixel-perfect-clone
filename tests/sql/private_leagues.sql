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
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_leagues_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_leagues_private.players','SELECT');
 assert not has_table_privilege('authenticated','fanzeno_leagues_private.fixtures','UPDATE');
 assert not has_table_privilege('anon','fanzeno_leagues_private.attempts','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_league_action(uuid,text,jsonb)','EXECUTE');
 assert not has_function_privilege('anon','fanzeno_leagues_private.advance_knockout(uuid)','EXECUTE');
 assert not has_function_privilege('authenticated','fanzeno_leagues_private.advance_knockout(uuid)','EXECUTE');
end $$;
set local role service_role;
do $league$
declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003'; outsider uuid:='00000000-0000-4000-8000-000000000004';
 sport uuid:='00000000-0000-4000-8000-000000000010';
 cid uuid; sid uuid; original_season uuid; aid uuid; bid uuid; did uuid; fid uuid; rid uuid; original_room uuid; second_room uuid; req uuid:=gen_random_uuid();
 x jsonb; s jsonb; args jsonb; rv int; rrev int; f record; h uuid; aw uuid;
begin
 insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at) values(a,gen_random_uuid(),'Test Club',clock_timestamp(),clock_timestamp()) returning id into cid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,a,'Alpha',clock_timestamp()) returning id into aid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,b,'Bravo',clock_timestamp()) returning id into bid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,c,'Charlie',clock_timestamp()) returning id into did;
 args:=jsonb_build_object('clubId',cid,'requestId',req,'format','double','sportId',sport,'difficulty',2);
 assert public.fz_private_league_action(b,'create',args)?'error';
 assert public.fz_private_league_action(outsider,'read',jsonb_build_object('clubId',cid))?'error';
 x:=public.fz_private_league_action(a,'create',args);s:=x->'season';sid:=(s->>'id')::uuid;
 assert sid is not null and s->>'state'='draft' and jsonb_array_length(s->'players')=3;
 assert jsonb_array_length(s->'fixtures')=0 and not(s->'players'->0?'actor');
 assert not exists(select 1 from fanzeno_leagues_private.players p where p.season_id=sid and p.consented);
 assert public.fz_private_league_action(a,'create',args)->>'duplicate'='true';
 assert public.fz_private_league_action(a,'create',args||'{"format":"single"}')?'error';
 assert public.fz_private_league_action(a,'create',args||jsonb_build_object('requestId',gen_random_uuid()))?'error';
 args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',0);
 assert public.fz_private_league_action(a,'activate',args)?'error';
 x:=public.fz_private_league_action(a,'consent',args||'{"consented":true}');assert x->'season'->>'revision'='1';
 assert public.fz_private_league_action(b,'consent',args||'{"consented":true}')?'error';
 args:=args||'{"revision":1}';
 x:=public.fz_private_league_action(b,'consent',args||'{"consented":true}');assert x->'season'->>'revision'='2';
 args:=args||'{"revision":2}';
 x:=public.fz_private_league_action(c,'consent',args||'{"consented":true}');assert x->'season'->>'revision'='3';
 args:=args||'{"revision":3}';
 assert public.fz_private_league_action(b,'activate',args)?'error';
 x:=public.fz_private_league_action(a,'activate',args);s:=x->'season';rv:=(s->>'revision')::int;
 assert s->>'state'='active' and jsonb_array_length(s->'fixtures')=6;
 assert (select count(distinct lf.round_no) from fanzeno_leagues_private.fixtures lf where lf.season_id=sid)=6;
 -- All six directed pairings, one fixture per round for three participants.
 assert (select count(*) from fanzeno_leagues_private.fixtures lf where lf.season_id=sid)=6;
 for f in select g.* from fanzeno_leagues_private.fixtures g where g.season_id=sid order by g.round_no loop
  fid:=f.id;
  select p.actor into h from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.home_member;
  select p.actor into aw from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.away_member;
  args:=jsonb_build_object('clubId',cid,'seasonId',sid,'fixtureId',fid,'revision',rv);
  assert public.fz_private_league_action(aw,'launch',args)?'error';
  assert public.fz_private_league_action(outsider,'launch',args)?'error';
  x:=public.fz_private_league_action(h,'launch',args);s:=x->'season';rv:=(s->>'revision')::int;
  select g.room_id into rid from fanzeno_leagues_private.fixtures g where g.id=fid;
  assert rid is not null;
  assert public.fz_private_league_action(h,'launch',args)->>'duplicate'='true';
  assert exists(select 1 from fanzeno_group_private.rooms g where g.id=rid and g.roster=array[h,aw] and g.locked_roster and g.ready=array[false,false] and g.mode='snakes-race');
  args:=args||jsonb_build_object('revision',rv);
  assert public.fz_private_league_action(h,'settle',args)?'error';
  assert public.fz_private_league_action(h,'retry_vote',args||'{"ready":true}')?'error';
  -- Third club player cannot obtain private room ID or access the room.
  x:=public.fz_private_league_action(case when a not in (h,aw) then a when b not in (h,aw) then b else c end,'read',jsonb_build_object('clubId',cid));
  assert exists(select 1 from jsonb_array_elements(x->'season'->'fixtures') v where (v->>'id')::uuid=fid and v->>'roomId' is null and v->>'linked'='true');
  assert public.fz_private_group_action(outsider,'read',jsonb_build_object('roomId',rid))?'error';
  -- Exercise actual existing room API: both seats ready, then start, then away forfeits.
  x:=public.fz_private_group_action(h,'ready',jsonb_build_object('roomId',rid,'revision',0,'ready',true));rrev:=(x->'room'->>'revision')::int;
  x:=public.fz_private_group_action(aw,'ready',jsonb_build_object('roomId',rid,'revision',rrev,'ready',true));rrev:=(x->'room'->>'revision')::int;
  x:=public.fz_private_group_action(h,'start',jsonb_build_object('roomId',rid,'revision',rrev));rrev:=(x->'room'->>'revision')::int;
  assert x->'room'->>'status'='active';
  x:=public.fz_private_group_action(aw,'leave',jsonb_build_object('roomId',rid,'revision',rrev));
  assert x->'room'->>'status'='finished' and x->'room'->>'winner'='1';
  assert public.fz_private_league_action(h,'retry_vote',args||'{"ready":true}')?'error';
  x:=public.fz_private_league_action(aw,'settle',args);s:=x->'season';rv:=(s->>'revision')::int;
  assert exists(select 1 from fanzeno_leagues_private.fixtures g where g.id=fid and g.outcome='home' and g.settled_at is not null);
  assert public.fz_private_league_action(h,'settle',args)->>'duplicate'='true';
 end loop;
 assert s->>'state'='complete';
 original_season:=sid;
 x:=public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid));
 assert jsonb_array_length(x->'history')=1 and x->'history'->0->>'id'=sid::text and x->'history'->0->>'settled'='6' and x->>'nextCursor' is null;
 x:=public.fz_private_league_action(a,'read_history',jsonb_build_object('clubId',cid,'seasonId',sid));
 assert x->'historyDetail'->>'state'='complete' and jsonb_array_length(x->'historyDetail'->'fixtures')=6;
 assert not exists(select 1 from jsonb_array_elements(x->'historyDetail'->'fixtures') q where q?'roomId' or q?'roomState' or q?'retryVotes');
 assert not exists(select 1 from jsonb_array_elements(x->'historyDetail'->'players') q where q?'actor');
 assert (select count(distinct g.room_id) from fanzeno_leagues_private.fixtures g where g.season_id=sid)=6;
 -- A new draft takes a new roster snapshot; removed members cannot read old season and stale roster cannot activate.
 x:=public.fz_private_league_action(a,'create',jsonb_build_object('clubId',cid,'requestId',gen_random_uuid(),'format','single','sportId',sport,'difficulty',2));
 s:=x->'season';sid:=(s->>'id')::uuid;
 assert s->>'state'='draft';
 delete from fanzeno_clubs_private.members m where m.id=did;
 assert public.fz_private_league_action(c,'read',jsonb_build_object('clubId',cid))?'error';
 assert public.fz_private_league_action(c,'read_history',jsonb_build_object('clubId',cid,'seasonId',original_season))?'error';
 assert public.fz_private_league_action(c,'history',jsonb_build_object('clubId',cid))?'error';
 x:=public.fz_private_league_action(a,'read',jsonb_build_object('clubId',cid));assert x->'season'->>'rosterCurrent'='false';
 args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',0);
 assert public.fz_private_league_action(a,'activate',args)?'error';
 x:=public.fz_private_league_action(a,'cancel',args);assert x->'season'->>'state'='cancelled';
 -- Cancelled lobby cannot be settled, and member withdrawal closes the new season.
 x:=public.fz_private_league_action(a,'create',jsonb_build_object('clubId',cid,'requestId',gen_random_uuid(),'format','single','sportId',sport,'difficulty',2));
 sid:=(x->'season'->>'id')::uuid;
 args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',0);
 x:=public.fz_private_league_action(a,'consent',args||'{"consented":true}');
 x:=public.fz_private_league_action(b,'consent',args||'{"revision":1,"consented":true}');
 x:=public.fz_private_league_action(a,'activate',args||'{"revision":2}');
 assert x->'season'->>'state'='active';
 select g.* into f from fanzeno_leagues_private.fixtures g where g.season_id=sid;
 fid:=f.id;
 select p.actor into h from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.home_member;
 select p.actor into aw from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.away_member;
 args:=args||jsonb_build_object('fixtureId',fid,'revision',3);
 x:=public.fz_private_league_action(h,'launch',args);
 select g.room_id into rid from fanzeno_leagues_private.fixtures g where g.id=fid;
 x:=public.fz_private_group_action(h,'leave',jsonb_build_object('roomId',rid,'revision',0));
 assert x->'room'->>'reason'='cancelled';
 assert public.fz_private_league_action(h,'settle',args||'{"revision":4}')?'error';
 assert exists(select 1 from fanzeno_leagues_private.fixtures g where g.id=fid and g.outcome is null);
 original_room:=rid;
 assert public.fz_private_league_action(h,'retry',args||'{"revision":4}')?'error';
 assert public.fz_private_league_action(outsider,'retry_vote',args||'{"revision":4,"ready":true}')?'error';
 x:=public.fz_private_league_action(h,'retry_vote',args||'{"revision":4,"ready":true}');s:=x->'season';
 assert s->'fixtures'->0->>'roomState'='retryable' and s->'fixtures'->0->'retryVotes'='[true,false]'::jsonb;
 assert public.fz_private_league_action(h,'retry',args||'{"revision":5}')?'error';
 x:=public.fz_private_league_action(aw,'retry_vote',args||'{"revision":5,"ready":true}');s:=x->'season';
 assert s->'fixtures'->0->'retryVotes'='[true,true]'::jsonb;
 assert public.fz_private_league_action(aw,'retry',args||'{"revision":6}')?'error';
 x:=public.fz_private_league_action(aw,'retry_vote',args||'{"revision":6,"ready":false}');
 assert public.fz_private_league_action(h,'retry',args||'{"revision":7}')?'error';
 x:=public.fz_private_league_action(aw,'retry_vote',args||'{"revision":7,"ready":true}');
 x:=public.fz_private_league_action(h,'retry',args||'{"revision":8}');s:=x->'season';
 assert s->'fixtures'->0->>'attempt'='2' and s->'fixtures'->0->>'roomState'='lobby';
 assert s->'fixtures'->0->'retryVotes'='[false,false]'::jsonb;
 select g.room_id into second_room from fanzeno_leagues_private.fixtures g where g.id=fid;
 assert second_room<>original_room;
 assert exists(select 1 from fanzeno_leagues_private.attempts t where t.fixture_id=fid and t.attempt_no=1 and t.room_id=original_room and t.retired_reason='cancelled');
 assert exists(select 1 from fanzeno_group_private.rooms g where g.id=original_room and g.reason='cancelled');
 assert public.fz_private_league_action(h,'retry',args||'{"revision":8}')?'error';
 assert public.fz_private_league_action(h,'retry_vote',args||'{"revision":9,"ready":true}')?'error';
 -- A legitimately expired unresolved room can be replaced once more.
 update fanzeno_group_private.rooms set expires_at=clock_timestamp()-interval '1 second' where id=second_room;
 x:=public.fz_private_league_action(h,'retry_vote',args||'{"revision":9,"ready":true}');
 x:=public.fz_private_league_action(aw,'retry_vote',args||'{"revision":10,"ready":true}');
 x:=public.fz_private_league_action(h,'retry',args||'{"revision":11}');s:=x->'season';
 assert s->'fixtures'->0->>'attempt'='3' and s->'fixtures'->0->'retryVotes'='[false,false]'::jsonb;
 assert exists(select 1 from fanzeno_leagues_private.attempts t where t.fixture_id=fid and t.attempt_no=2 and t.room_id=second_room and t.retired_reason='expired');
 assert (select count(*) from fanzeno_leagues_private.attempts t where t.fixture_id=fid)=3;
 select g.room_id into rid from fanzeno_leagues_private.fixtures g where g.id=fid;
 x:=public.fz_private_group_action(h,'leave',jsonb_build_object('roomId',rid,'revision',0));
 assert x->'room'->>'reason'='cancelled';
 assert public.fz_private_league_action(h,'retry_vote',args||'{"revision":12,"ready":true}')?'error';
 assert public.fz_private_league_action(h,'retry',args||'{"revision":12}')?'error';
 x:=public.fz_private_league_action(b,'withdraw',args||'{"revision":12}');
 assert x->'season'->>'state'='cancelled';
 x:=public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid));
 assert jsonb_array_length(x->'history')=3;
 assert x->'history'->0->>'id'=sid::text;
 assert public.fz_private_league_action(a,'read_history',jsonb_build_object('clubId',cid,'seasonId',gen_random_uuid()))?'error';
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,c,'Returning',clock_timestamp());
 x:=public.fz_private_league_action(c,'history',jsonb_build_object('clubId',cid));assert jsonb_array_length(x->'history')=0;
 assert public.fz_private_league_action(c,'read_history',jsonb_build_object('clubId',cid,'seasonId',original_season))?'error';
 assert public.fz_private_league_action(c,'history',jsonb_build_object('clubId',cid,'beforeSeasonId',original_season))?'error';
end $league$;
-- Independently check fixture cardinality and pair uniqueness for every supported roster size.
do $sizes$
declare n int; owner_actor uuid; cid uuid; sid uuid; req uuid; s jsonb; actor_id uuid; rv int; fmt text; expected int; fixture_count int; pair_count int; round_count int;
 sport uuid:='00000000-0000-4000-8000-000000000010';
begin
 for n in 2..16 loop
  foreach fmt in array array['single','double'] loop
   owner_actor:=gen_random_uuid();
   insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at)
    values(owner_actor,gen_random_uuid(),'Size test',clock_timestamp(),clock_timestamp()) returning id into cid;
   insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at)
    values(cid,owner_actor,'Host',clock_timestamp());
   insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at)
    select cid,gen_random_uuid(),'Player '||i,clock_timestamp() from generate_series(2,n) i;
   req:=gen_random_uuid();
   s:=public.fz_private_league_action(owner_actor,'create',jsonb_build_object('clubId',cid,'requestId',req,'format',fmt,'sportId',sport,'difficulty',2))->'season';
   sid:=(s->>'id')::uuid;rv:=0;
   assert jsonb_array_length(s->'players')=n;
   for actor_id in select p.actor from fanzeno_leagues_private.players p where p.season_id=sid order by p.ordinal loop
    s:=public.fz_private_league_action(actor_id,'consent',jsonb_build_object('clubId',cid,'seasonId',sid,'revision',rv,'consented',true))->'season';
    rv:=(s->>'revision')::int;
   end loop;
   s:=public.fz_private_league_action(owner_actor,'activate',jsonb_build_object('clubId',cid,'seasonId',sid,'revision',rv))->'season';
   assert s->>'state'='active';
   expected:=case when fmt='single' then n*(n-1)/2 else n*(n-1) end;
   select count(*),count(distinct (least(g.home_member,g.away_member),greatest(g.home_member,g.away_member))),count(distinct g.round_no)
    into fixture_count,pair_count,round_count from fanzeno_leagues_private.fixtures g where g.season_id=sid;
   assert fixture_count=expected and pair_count=n*(n-1)/2;
   assert round_count=(case when n%2=1 then n else n-1 end)*(case when fmt='single' then 1 else 2 end);
   assert not exists(select 1 from (
    select g.round_no,g.home_member participant from fanzeno_leagues_private.fixtures g where g.season_id=sid
    union all select g.round_no,g.away_member from fanzeno_leagues_private.fixtures g where g.season_id=sid
   ) q group by q.round_no,q.participant having count(*)>1);
  end loop;
 end loop;
end $sizes$;
-- Archive pagination: equal creation timestamps must still yield stable unique pages.
do $archive$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();newcomer uuid:=gen_random_uuid();cid uuid;other_club uuid;
 aid uuid;bid uuid;sid uuid;current_season uuid;foreign_season uuid;cursor_id uuid;first_ids text[];second_ids text[];x jsonb;when_at timestamptz:=clock_timestamp();i int;
 sport uuid:='00000000-0000-4000-8000-000000000010';
begin
 insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at) values(a,gen_random_uuid(),'Archive test',when_at,when_at) returning id into cid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,a,'Host',when_at) returning id into aid;
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,b,'Member',when_at) returning id into bid;
 for i in 1..10 loop
  insert into fanzeno_leagues_private.seasons(club_id,request_id,format,sport_id,difficulty,state,created_at)
  values(cid,gen_random_uuid(),'single',sport,2,'cancelled',when_at) returning id into sid;
  insert into fanzeno_leagues_private.players(season_id,member_id,actor,ordinal) values(sid,aid,a,1),(sid,bid,b,2);
 end loop;
 insert into fanzeno_leagues_private.seasons(club_id,request_id,format,sport_id,difficulty,created_at)
 values(cid,gen_random_uuid(),'single',sport,2,when_at) returning id into current_season;
 insert into fanzeno_leagues_private.players(season_id,member_id,actor,ordinal) values(current_season,aid,a,1),(current_season,bid,b,2);
 x:=public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid));
 assert jsonb_array_length(x->'history')=8;
 cursor_id:=(x->>'nextCursor')::uuid;
 assert cursor_id=(x->'history'->7->>'id')::uuid;
 select array_agg(q->>'id') into first_ids from jsonb_array_elements(x->'history') q;
 x:=public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid,'beforeSeasonId',cursor_id));
 assert jsonb_array_length(x->'history')=2 and x->>'nextCursor' is null;
 select array_agg(q->>'id') into second_ids from jsonb_array_elements(x->'history') q;
 assert not(first_ids&&second_ids) and not(current_season::text=any(first_ids||second_ids));
 assert public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid,'beforeSeasonId',current_season))?'error';
 assert public.fz_private_league_action(a,'read_history',jsonb_build_object('clubId',cid,'seasonId',current_season))?'error';
 insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at) values(newcomer,gen_random_uuid(),'Other club',when_at,when_at) returning id into other_club;
 insert into fanzeno_leagues_private.seasons(club_id,request_id,format,sport_id,difficulty,state,created_at)
 values(other_club,gen_random_uuid(),'single',sport,2,'cancelled',when_at) returning id into foreign_season;
 assert public.fz_private_league_action(a,'history',jsonb_build_object('clubId',cid,'beforeSeasonId',foreign_season))?'error';
 assert public.fz_private_league_action(a,'read_history',jsonb_build_object('clubId',cid,'seasonId',foreign_season))?'error';
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,newcomer,'New member',when_at);
 x:=public.fz_private_league_action(newcomer,'history',jsonb_build_object('clubId',cid));
 assert jsonb_array_length(x->'history')=0;
 assert public.fz_private_league_action(newcomer,'read_history',jsonb_build_object('clubId',cid,'seasonId',cursor_id))?'error';
end $archive$;
-- Run every bracket size through the real room ready/start/forfeit/settle path.
-- Later fixtures must be created only when both previous winners exist.
do $knockout$
declare n int; owner_actor uuid; outsider uuid; cid uuid; sid uuid; member_actor uuid; h uuid; aw uuid; rid uuid;
 sport uuid:='00000000-0000-4000-8000-000000000010'; f record; x jsonb; s jsonb; args jsonb; rv int; rrev int;
 settled int; cap int; champion uuid; prior_count int; req uuid;
begin
 for n in 2..16 loop
  owner_actor:=gen_random_uuid();outsider:=gen_random_uuid();req:=gen_random_uuid();
  insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at)
   values(owner_actor,gen_random_uuid(),'Knockout size test',clock_timestamp(),clock_timestamp()) returning id into cid;
  insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(cid,owner_actor,'Host',clock_timestamp());
  insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at)
   select cid,gen_random_uuid(),'Player '||i,clock_timestamp()+i*interval '1 second' from generate_series(2,n)i;
  args:=jsonb_build_object('clubId',cid,'requestId',req,'format','knockout','sportId',sport,'difficulty',2);
  x:=public.fz_private_league_action(owner_actor,'create',args);s:=x->'season';sid:=(s->>'id')::uuid;
  assert s->>'format'='knockout' and s->>'state'='draft' and jsonb_array_length(s->'fixtures')=0;
  assert public.fz_private_league_action(owner_actor,'create',args)->>'duplicate'='true';
  assert public.fz_private_league_action(owner_actor,'create',args||'{"format":"single"}')?'error';
  args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',0);
  assert public.fz_private_league_action(owner_actor,'activate',args)?'error';
  rv:=0;
  for member_actor in select p.actor from fanzeno_leagues_private.players p where p.season_id=sid order by p.ordinal loop
   x:=public.fz_private_league_action(member_actor,'consent',args||jsonb_build_object('revision',rv,'consented',true));
   rv:=(x->'season'->>'revision')::int;
  end loop;
  s:=public.fz_private_league_action(owner_actor,'activate',args||jsonb_build_object('revision',rv))->'season';
  assert s->>'state'='active';
  rv:=(s->>'revision')::int;cap:=2;
  while cap<n loop cap:=cap*2;end loop;
  assert (select count(*) from fanzeno_leagues_private.fixtures g where g.season_id=sid and g.round_no=1)=n-cap/2;
  assert not exists(select 1 from fanzeno_leagues_private.fixtures g
   join fanzeno_leagues_private.players hp on hp.season_id=sid and hp.member_id=g.home_member
   join fanzeno_leagues_private.players ap on ap.season_id=sid and ap.member_id=g.away_member
   where g.season_id=sid and g.round_no=1 and hp.ordinal+ap.ordinal<>cap+1);
  assert not exists(select 1 from fanzeno_leagues_private.fixtures g where g.season_id=sid and g.outcome is not null);
  assert public.fz_private_league_action(outsider,'read',jsonb_build_object('clubId',cid))?'error';
  for settled in 1..n-1 loop
   -- Resolve available fixtures in reverse round order so a valid branch can
   -- progress while matches in another branch are still outstanding.
   select g.* into f from fanzeno_leagues_private.fixtures g where g.season_id=sid and g.outcome is null order by g.round_no desc,g.match_no desc limit 1;
   assert found;
   select p.actor into h from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.home_member;
   select p.actor into aw from fanzeno_leagues_private.players p where p.season_id=sid and p.member_id=f.away_member;
   args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',rv,'fixtureId',f.id);
   assert public.fz_private_league_action(outsider,'launch',args)?'error';
   assert public.fz_private_league_action(aw,'launch',args)?'error';
   x:=public.fz_private_league_action(h,'launch',args);rv:=(x->'season'->>'revision')::int;
   assert public.fz_private_league_action(h,'launch',args)->>'duplicate'='true';
   select g.room_id into rid from fanzeno_leagues_private.fixtures g where g.id=f.id;
   assert rid is not null;
   args:=args||jsonb_build_object('revision',rv);
   assert public.fz_private_league_action(h,'settle',args)?'error';
   x:=public.fz_private_group_action(h,'ready',jsonb_build_object('roomId',rid,'revision',0,'ready',true));rrev:=(x->'room'->>'revision')::int;
   x:=public.fz_private_group_action(aw,'ready',jsonb_build_object('roomId',rid,'revision',rrev,'ready',true));rrev:=(x->'room'->>'revision')::int;
   x:=public.fz_private_group_action(h,'start',jsonb_build_object('roomId',rid,'revision',rrev));rrev:=(x->'room'->>'revision')::int;
   assert x->'room'->>'status'='active';
   -- Alternate actual room winner; the caller does not provide an outcome.
   x:=public.fz_private_group_action(case when settled%2=0 then h else aw end,'leave',jsonb_build_object('roomId',rid,'revision',rrev));
   assert x->'room'->>'winner'=case when settled%2=0 then '2' else '1' end;
   s:=public.fz_private_league_action(aw,'settle',args)->'season';rv:=(s->>'revision')::int;
   assert s->>'state'=case when settled=n-1 then 'complete' else 'active' end;
   assert (select count(*) from fanzeno_leagues_private.fixtures g where g.season_id=sid and g.outcome is not null)=settled;
   select count(*) into prior_count from fanzeno_leagues_private.fixtures g where g.season_id=sid;
   assert public.fz_private_league_action(h,'settle',args)->>'duplicate'='true';
   assert (select count(*) from fanzeno_leagues_private.fixtures g where g.season_id=sid)=prior_count;
  end loop;
  select case g.outcome when 'home' then g.home_member when 'away' then g.away_member end into champion
   from fanzeno_leagues_private.fixtures g where g.season_id=sid order by g.round_no desc limit 1;
  assert champion is not null;
  assert (select count(*) from fanzeno_leagues_private.fixtures g where g.season_id=sid)=n-1;
  assert (select count(distinct g.room_id) from fanzeno_leagues_private.fixtures g where g.season_id=sid)=n-1;
  x:=public.fz_private_league_action(owner_actor,'read_history',jsonb_build_object('clubId',cid,'seasonId',sid));
  assert x->'historyDetail'->>'format'='knockout' and jsonb_array_length(x->'historyDetail'->'fixtures')=n-1;
  assert not exists(select 1 from jsonb_array_elements(x->'historyDetail'->'fixtures') q where q?'roomId');
  if n=5 then
   x:=public.fz_private_league_action(owner_actor,'create',jsonb_build_object('clubId',cid,'requestId',gen_random_uuid(),'format','knockout','sportId',sport,'difficulty',2));
   sid:=(x->'season'->>'id')::uuid;rv:=0;
   for member_actor in select p.actor from fanzeno_leagues_private.players p where p.season_id=sid order by p.ordinal loop
    x:=public.fz_private_league_action(member_actor,'consent',jsonb_build_object('clubId',cid,'seasonId',sid,'revision',rv,'consented',true));
    rv:=(x->'season'->>'revision')::int;
   end loop;
   args:=jsonb_build_object('clubId',cid,'seasonId',sid,'revision',rv);
   x:=public.fz_private_league_action(owner_actor,'activate',args);
   rv:=(x->'season'->>'revision')::int;
   x:=public.fz_private_league_action(owner_actor,'cancel',args||jsonb_build_object('revision',rv));
   assert x->'season'->>'state'='cancelled';
   x:=public.fz_private_league_action(owner_actor,'read_history',jsonb_build_object('clubId',cid,'seasonId',sid));
   assert x->'historyDetail'->>'state'='cancelled' and jsonb_array_length(x->'historyDetail'->'fixtures')<n-1;
  end if;
 end loop;
end $knockout$;
rollback;
