-- REVIEW CANDIDATE ONLY; install after tactical, group, social and clubs.
-- Friendly two-player Snakes leagues; no public/ranked results or payments.
create schema fanzeno_leagues_private;
revoke all on schema fanzeno_leagues_private from public,anon,authenticated;
grant usage on schema fanzeno_leagues_private to service_role;
create table fanzeno_leagues_private.seasons(
 id uuid primary key default gen_random_uuid(),club_id uuid not null references fanzeno_clubs_private.clubs(id),
 request_id uuid not null,format text not null check(format in ('single','double','knockout')),
 sport_id uuid not null,difficulty int not null check(difficulty between 1 and 4),
 state text not null default 'draft' check(state in ('draft','active','complete','cancelled')),
 revision int not null default 0,created_at timestamptz not null,activated_at timestamptz,
 unique(club_id,request_id)
);
create unique index league_one_open on fanzeno_leagues_private.seasons(club_id) where state in ('draft','active');
create table fanzeno_leagues_private.players(
 season_id uuid not null references fanzeno_leagues_private.seasons(id),member_id uuid not null,actor uuid not null,
 ordinal int not null check(ordinal between 1 and 16),consented boolean not null default false,
 primary key(season_id,member_id),unique(season_id,actor),unique(season_id,ordinal)
);
create table fanzeno_leagues_private.fixtures(
 id uuid primary key default gen_random_uuid(),season_id uuid not null references fanzeno_leagues_private.seasons(id),
 round_no int not null check(round_no between 1 and 30),match_no int not null check(match_no between 1 and 8),
 home_member uuid not null,away_member uuid not null,room_id uuid unique,
 attempt int not null default 0 check(attempt between 0 and 3),home_retry boolean not null default false,away_retry boolean not null default false,
 outcome text check(outcome in ('home','away')),settled_at timestamptz,
 unique(season_id,round_no,match_no),unique(season_id,home_member,away_member),
 foreign key(season_id,home_member) references fanzeno_leagues_private.players(season_id,member_id),
 foreign key(season_id,away_member) references fanzeno_leagues_private.players(season_id,member_id),
 check(home_member<>away_member),check((outcome is null)=(settled_at is null)),
 check(outcome is null or room_id is not null),check((attempt=0)=(room_id is null)),
 check(outcome is null or (not home_retry and not away_retry))
);
-- Preserve prior linked rooms even when a fixture receives a replacement.
create table fanzeno_leagues_private.attempts(
 fixture_id uuid not null references fanzeno_leagues_private.fixtures(id),attempt_no int not null check(attempt_no between 1 and 3),
 room_id uuid not null unique,created_at timestamptz not null,retired_at timestamptz,retired_reason text check(retired_reason in ('cancelled','turn_limit','expired')),
 primary key(fixture_id,attempt_no),check((retired_at is null)=(retired_reason is null))
);
create index league_history_member on fanzeno_leagues_private.players(actor,member_id,season_id);
create index league_closed_history on fanzeno_leagues_private.seasons(club_id,created_at desc,id desc) where state in ('complete','cancelled');
alter table fanzeno_leagues_private.attempts enable row level security;
alter table fanzeno_leagues_private.seasons enable row level security;
alter table fanzeno_leagues_private.players enable row level security;
alter table fanzeno_leagues_private.fixtures enable row level security;
revoke all on all tables in schema fanzeno_leagues_private from public,anon,authenticated;
grant select,insert,update on all tables in schema fanzeno_leagues_private to service_role;

create function fanzeno_leagues_private.roster_current(sid uuid,cid uuid) returns boolean
language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select not exists(select 1 from fanzeno_leagues_private.players p
 where p.season_id=sid and not exists(select 1 from fanzeno_clubs_private.members m
 where m.club_id=cid and m.id=p.member_id and m.actor=p.actor))
$$;
-- Classify only the original authoritative, matching room. A malformed/missing
-- result needs review and cannot be replaced by a player action.
create function fanzeno_leagues_private.fixture_state(f fanzeno_leagues_private.fixtures,s fanzeno_leagues_private.seasons,
 rm fanzeno_group_private.rooms,home_actor uuid,away_actor uuid,at_time timestamptz) returns text
language sql immutable security invoker set search_path=pg_catalog,pg_temp as $$
 select case when f.outcome is not null then 'settled'
 when f.room_id is null then 'unlinked'
 when rm.id is distinct from f.room_id or rm.mode is distinct from 'snakes-race' or rm.capacity is distinct from 2
  or rm.locked_roster is distinct from true or rm.roster is distinct from array[home_actor,away_actor]
  or rm.host_id is distinct from home_actor or rm.sport_id is distinct from s.sport_id or rm.difficulty is distinct from s.difficulty
  or rm.created_at is null or s.activated_at is null or rm.created_at<s.activated_at then 'review'
 when rm.status='finished' then case
  when rm.finished_at is null or rm.finished_at<rm.created_at or rm.finished_at>at_time then 'review'
  when rm.winner in (1,2) and rm.forfeited[rm.winner] is false and
   coalesce((rm.reason='race_finish' and rm.board[rm.winner]=100) or
    (rm.reason='last_player' and rm.forfeited[3-rm.winner]=true),false) then 'result_ready'
  when rm.winner=0 and rm.reason in ('cancelled','turn_limit') then 'retryable'
  else 'review' end
 when rm.status in ('lobby','active') and rm.expires_at<=at_time then 'retryable'
 when rm.status='lobby' then 'lobby'
 when rm.status='active' then 'playing'
 else 'review' end
$$;

create function fanzeno_leagues_private.snapshot(sid uuid,who uuid) returns jsonb
language sql volatile security invoker set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('id',s.id,'format',s.format,'sportId',s.sport_id,'difficulty',s.difficulty,
 'state',s.state,'revision',s.revision,'owner',c.owner=who,'rosterCurrent',fanzeno_leagues_private.roster_current(s.id,s.club_id),
 'players',(select jsonb_agg(jsonb_build_object('id',p.member_id,'nickname',coalesce(m.nickname,'Former member'),
 'you',p.actor=who,'consented',p.consented) order by p.ordinal)
 from fanzeno_leagues_private.players p left join fanzeno_clubs_private.members m on m.id=p.member_id and m.club_id=s.club_id and m.actor=p.actor where p.season_id=s.id),
 'fixtures',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'round',f.round_no,'home',f.home_member,'away',f.away_member,
 'linked',f.room_id is not null,'roomId',case when viewer.member_id in (f.home_member,f.away_member) then f.room_id else null end,
 'outcome',f.outcome,'attempt',f.attempt,'roomState',fanzeno_leagues_private.fixture_state(f,s,rm,h.actor,a.actor,clock_timestamp()),
 'retryVotes',jsonb_build_array(f.home_retry,f.away_retry)) order by f.round_no,f.match_no),'[]'::jsonb)
 from fanzeno_leagues_private.fixtures f
 join fanzeno_leagues_private.players h on h.season_id=f.season_id and h.member_id=f.home_member
 join fanzeno_leagues_private.players a on a.season_id=f.season_id and a.member_id=f.away_member
 left join fanzeno_group_private.rooms rm on rm.id=f.room_id where f.season_id=s.id))
 from fanzeno_leagues_private.seasons s join fanzeno_clubs_private.clubs c on c.id=s.club_id and c.state='active'
 join fanzeno_leagues_private.players viewer on viewer.season_id=s.id and viewer.actor=who
 join fanzeno_clubs_private.members own on own.id=viewer.member_id and own.actor=who and own.club_id=c.id
 where s.id=sid
$$;

-- Reconcile the bracket under the same club/season transaction lock as activation
-- or settlement. The fixed ordinal snapshot determines seeds. Only actual pairs
-- become fixtures; a bye never creates a room or a fabricated match result.
create function fanzeno_leagues_private.advance_knockout(p_season uuid) returns uuid
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare roster uuid[]; seeds int[]:=array[1,2]; expanded int[]; slots uuid[]; next_slots uuid[];
 cap int:=2; n int; r int:=1; j int; seed_no int; h uuid; a uuid; winner uuid;
 fx fanzeno_leagues_private.fixtures%rowtype; recognised int:=0;
begin
 perform 1 from fanzeno_leagues_private.seasons s where s.id=p_season and s.format='knockout' and s.state in ('draft','active') for update;
 if not found then raise exception 'Knockout season unavailable';end if;
 select array_agg(p.member_id order by p.ordinal) into roster from fanzeno_leagues_private.players p where p.season_id=p_season;
 n:=cardinality(roster);
 if n is null or n not between 2 and 16 or exists(select 1 from fanzeno_leagues_private.players p where p.season_id=p_season and not p.consented) then raise exception 'Invalid or unconsented locked roster';end if;
 while cap<n loop
  cap:=cap*2;expanded:=array[]::int[];
  foreach seed_no in array seeds loop expanded:=expanded||array[seed_no,cap+1-seed_no];end loop;
  seeds:=expanded;
 end loop;
 slots:=array[]::uuid[];
 foreach seed_no in array seeds loop slots:=array_append(slots,roster[seed_no]);end loop;
 while cardinality(slots)>1 loop
  next_slots:=array[]::uuid[];
  for j in 1..cardinality(slots)/2 loop
   h:=slots[2*j-1];a:=slots[2*j];winner:=null;
   select * into fx from fanzeno_leagues_private.fixtures f where f.season_id=p_season and f.round_no=r and f.match_no=j;
   if h is not null and a is not null then
    if h=a then raise exception 'Invalid knockout pairing';end if;
    if found then
     if fx.home_member<>h or fx.away_member<>a then raise exception 'Unexpected knockout fixture';end if;
     winner:=case fx.outcome when 'home' then h when 'away' then a else null end;
    else
     insert into fanzeno_leagues_private.fixtures(season_id,round_no,match_no,home_member,away_member)
      values(p_season,r,j,h,a);
    end if;
    recognised:=recognised+1;
   else
    if found then raise exception 'Premature or bye knockout fixture';end if;
    if r=1 then winner:=coalesce(h,a);end if;
   end if;
   next_slots:=array_append(next_slots,winner);
  end loop;
  slots:=next_slots;r:=r+1;
 end loop;
 if recognised<>(select count(*) from fanzeno_leagues_private.fixtures f where f.season_id=p_season) then
  raise exception 'Unexpected knockout fixture count';
 end if;
 if slots[1] is not null and
  (select count(*) from fanzeno_leagues_private.fixtures f where f.season_id=p_season and f.outcome is not null)<>n-1 then
  raise exception 'Incomplete knockout result';
 end if;
 return slots[1];
end $$;

create function public.fz_private_league_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare cl fanzeno_clubs_private.clubs%rowtype; s fanzeno_leagues_private.seasons%rowtype;
 fx fanzeno_leagues_private.fixtures%rowtype; rm fanzeno_group_private.rooms%rowtype;
 cid uuid; sid uuid; req uuid; sport uuid; level_no int; fmt text; n int; cap int; total_rounds int; r int; j int; m_no int;
 seats uuid[]; home_id uuid; away_id uuid; swap_id uuid; home_actor uuid; away_actor uuid; my_member uuid; rid uuid;
 now_at timestamptz:=clock_timestamp(); result_side text; room_state text; retire_reason text;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required');end if;
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when q.window_at<now_at-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<now_at-interval '1 minute' then now_at else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.');end if;
 cid:=(p_args->>'clubId')::uuid;
 -- Same club lock as club mutations. Never accept a client roster or score.
 select * into cl from fanzeno_clubs_private.clubs c where c.id=cid and c.state='active' for update;
 if not found then return jsonb_build_object('error','Club unavailable');end if;
 select m.id into my_member from fanzeno_clubs_private.members m where m.club_id=cid and m.actor=p_actor;
 if not found then return jsonb_build_object('error','Club unavailable');end if;
 -- Archive: only original members who still hold that exact club membership.
 -- A cursor is itself a visible closed season, never a caller-supplied timestamp.
 if p_action='history' then
  if p_args?'beforeSeasonId' then
   select z.* into s from fanzeno_leagues_private.seasons z
   join fanzeno_leagues_private.players p on p.season_id=z.id
   where z.id=(p_args->>'beforeSeasonId')::uuid and z.club_id=cid and z.state in ('complete','cancelled')
   and p.actor=p_actor and p.member_id=my_member;
   if not found then return jsonb_build_object('error','Season history unavailable');end if;
  end if;
  return (select jsonb_build_object(
   'history',coalesce(jsonb_agg(jsonb_build_object('id',q.id,'format',q.format,'sportId',q.sport_id,
    'difficulty',q.difficulty,'state',q.state,'createdAt',q.created_at,
    'players',(select count(*) from fanzeno_leagues_private.players p where p.season_id=q.id),
    'fixtures',(select count(*) from fanzeno_leagues_private.fixtures f where f.season_id=q.id),
    'settled',(select count(*) from fanzeno_leagues_private.fixtures f where f.season_id=q.id and f.outcome is not null))
    order by q.created_at desc,q.id desc) filter(where q.rn<=8),'[]'::jsonb),
   'nextCursor',case when count(*)>8 then max(q.id::text) filter(where q.rn=8) else null end)
  from (select page.*,row_number() over(order by page.created_at desc,page.id desc) rn from (
   select z.* from fanzeno_leagues_private.seasons z join fanzeno_leagues_private.players p on p.season_id=z.id
   where z.club_id=cid and z.state in ('complete','cancelled') and p.actor=p_actor and p.member_id=my_member
   and (s.id is null or (z.created_at,z.id)<(s.created_at,s.id))
   order by z.created_at desc,z.id desc limit 9
  ) page) q);
 end if;
 if p_action='read_history' then
  select z.* into s from fanzeno_leagues_private.seasons z join fanzeno_leagues_private.players p on p.season_id=z.id
  where z.id=(p_args->>'seasonId')::uuid and z.club_id=cid and z.state in ('complete','cancelled')
   and p.actor=p_actor and p.member_id=my_member;
  if not found then return jsonb_build_object('error','Season history unavailable');end if;
  return jsonb_build_object('historyDetail',jsonb_build_object(
   'id',s.id,'format',s.format,'sportId',s.sport_id,'difficulty',s.difficulty,'state',s.state,'createdAt',s.created_at,
   'players',(select jsonb_agg(jsonb_build_object('id',p.member_id,'nickname',coalesce(m.nickname,'Former member'),'you',p.actor=p_actor)
    order by p.ordinal) from fanzeno_leagues_private.players p
    left join fanzeno_clubs_private.members m on m.id=p.member_id and m.club_id=cid and m.actor=p.actor where p.season_id=s.id),
   'fixtures',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'round',f.round_no,'home',f.home_member,'away',f.away_member,'outcome',f.outcome)
    order by f.round_no,f.match_no),'[]'::jsonb) from fanzeno_leagues_private.fixtures f where f.season_id=s.id)));
 end if;
 if p_action='read' then
  select z.id into sid from fanzeno_leagues_private.seasons z join fanzeno_leagues_private.players p on p.season_id=z.id
   where z.club_id=cid and p.member_id=my_member and p.actor=p_actor order by z.created_at desc,z.id desc limit 1;
  return jsonb_build_object('season',fanzeno_leagues_private.snapshot(sid,p_actor));
 end if;
 if p_action='create' then
  if cl.owner<>p_actor then return jsonb_build_object('error','Club owner required');end if;
  req:=(p_args->>'requestId')::uuid;fmt:=p_args->>'format';sport:=(p_args->>'sportId')::uuid;level_no:=(p_args->>'difficulty')::int;
  if req is null or fmt is null or fmt not in ('single','double','knockout') or level_no is null or level_no not between 1 and 4 or
   not exists(select 1 from public.sports t where t.id=sport and t.enabled) then return jsonb_build_object('error','Invalid league setup');end if;
  select * into s from fanzeno_leagues_private.seasons z where z.club_id=cid and z.request_id=req;
  if found then
   if s.format<>fmt or s.sport_id<>sport or s.difficulty<>level_no then return jsonb_build_object('error','Request already used');end if;
   return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor),'duplicate',true);
  end if;
  if exists(select 1 from fanzeno_leagues_private.seasons z where z.club_id=cid and z.state in ('draft','active')) then return jsonb_build_object('error','Finish or cancel the current season first');end if;
  if (select count(*) from fanzeno_leagues_private.seasons z where z.club_id=cid and z.created_at>now_at-interval '24 hours')>=5 then return jsonb_build_object('error','Daily season limit reached');end if;
  select count(*) into n from fanzeno_clubs_private.members m where m.club_id=cid;
  if n not between 2 and 16 then return jsonb_build_object('error','A league requires 2 to 16 members');end if;
  insert into fanzeno_leagues_private.seasons(club_id,request_id,format,sport_id,difficulty,created_at)
   values(cid,req,fmt,sport,level_no,now_at) returning * into s;
  insert into fanzeno_leagues_private.players(season_id,member_id,actor,ordinal)
   select s.id,m.id,m.actor,row_number() over(order by (m.actor=cl.owner) desc,m.joined_at,m.id)::int
   from fanzeno_clubs_private.members m where m.club_id=cid;
  return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor));
 end if;
 sid:=(p_args->>'seasonId')::uuid;
 select * into s from fanzeno_leagues_private.seasons z where z.id=sid and z.club_id=cid for update;
 if not found or not exists(select 1 from fanzeno_leagues_private.players p where p.season_id=s.id and p.actor=p_actor and p.member_id=my_member)
 then return jsonb_build_object('error','Season unavailable');end if;
 if p_action in ('launch','settle','retry_vote','retry') then
  select * into fx from fanzeno_leagues_private.fixtures f where f.id=(p_args->>'fixtureId')::uuid and f.season_id=s.id for update;
  if not found or my_member not in (fx.home_member,fx.away_member) then return jsonb_build_object('error','Fixture unavailable');end if;
  if fx.outcome is not null and p_action='settle' then return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor),'duplicate',true);end if;
  if p_action in ('launch','retry') and my_member<>fx.home_member then return jsonb_build_object('error','Home player opens the fixture room');end if;
  if p_action='launch' and fx.room_id is not null and s.state='active' and fanzeno_leagues_private.roster_current(s.id,cid) then
   return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor),'duplicate',true);
  end if;
 end if;
 if (p_args->>'revision')::int is distinct from s.revision then return jsonb_build_object('error','Season changed. Refresh before retrying');end if;
 if s.state not in ('draft','active') then return jsonb_build_object('error','Season is closed');end if;
 if (p_action='cancel' and cl.owner=p_actor) or p_action='withdraw' then
  update fanzeno_leagues_private.seasons set state='cancelled',revision=revision+1 where id=s.id;
  return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor));
 end if;
 if not fanzeno_leagues_private.roster_current(s.id,cid) then return jsonb_build_object('error','Roster changed. Cancel and create a new season');end if;
 now_at:=clock_timestamp();
 if p_action='consent' and s.state='draft' and jsonb_typeof(p_args->'consented')='boolean' then
  update fanzeno_leagues_private.players set consented=(p_args->>'consented')::boolean where season_id=s.id and member_id=my_member;
 elsif p_action='activate' and s.state='draft' and cl.owner=p_actor then
  if exists(select 1 from fanzeno_leagues_private.players p where p.season_id=s.id and not p.consented) then return jsonb_build_object('error','Every player must consent first');end if;
  if not exists(select 1 from public.sports t where t.id=s.sport_id and t.enabled) then return jsonb_build_object('error','Sport unavailable');end if;
  select array_agg(p.member_id order by p.ordinal) into seats from fanzeno_leagues_private.players p where p.season_id=s.id;
  if s.format='knockout' then
   perform fanzeno_leagues_private.advance_knockout(s.id);
  else
  if cardinality(seats)%2=1 then seats:=array_append(seats,null::uuid);end if;
  cap:=cardinality(seats);total_rounds:=cap-1;
  for r in 1..total_rounds loop
   m_no:=0;
   for j in 1..cap/2 loop
    home_id:=seats[j];away_id:=seats[cap+1-j];
    if home_id is null or away_id is null then continue;end if;
    if mod(r+j,2)=1 then swap_id:=home_id;home_id:=away_id;away_id:=swap_id;end if;
    m_no:=m_no+1;
    insert into fanzeno_leagues_private.fixtures(season_id,round_no,match_no,home_member,away_member) values(s.id,r,m_no,home_id,away_id);
    if s.format='double' then
     insert into fanzeno_leagues_private.fixtures(season_id,round_no,match_no,home_member,away_member) values(s.id,r+total_rounds,m_no,away_id,home_id);
    end if;
   end loop;
   seats:=array[seats[1],seats[cap]]||seats[2:cap-1];
  end loop;
  end if;
  update fanzeno_leagues_private.seasons set state='active',activated_at=now_at where id=s.id;
 elsif p_action in ('launch','settle','retry_vote','retry') and s.state='active' then
  select p.actor into home_actor from fanzeno_leagues_private.players p where p.season_id=s.id and p.member_id=fx.home_member;
  select p.actor into away_actor from fanzeno_leagues_private.players p where p.season_id=s.id and p.member_id=fx.away_member;
  if p_action<>'launch' then
   if fx.room_id is null or fx.outcome is not null then return jsonb_build_object('error','No unresolved fixture room');end if;
   select * into rm from fanzeno_group_private.rooms g where g.id=fx.room_id for update;
   now_at:=clock_timestamp();
   room_state:=fanzeno_leagues_private.fixture_state(fx,s,rm,home_actor,away_actor,now_at);
  end if;
  if p_action in ('retry_vote','retry') then
   if room_state<>'retryable' or fx.attempt>=3 then return jsonb_build_object('error','Fixture replacement unavailable. Review or cancel the season');end if;
   if p_action='retry_vote' then
    if jsonb_typeof(p_args->'ready') is distinct from 'boolean' then return jsonb_build_object('error','Invalid replacement consent');end if;
    update fanzeno_leagues_private.fixtures set home_retry=case when my_member=fx.home_member then (p_args->>'ready')::boolean else home_retry end,
     away_retry=case when my_member=fx.away_member then (p_args->>'ready')::boolean else away_retry end where id=fx.id;
    update fanzeno_leagues_private.seasons set revision=revision+1 where id=s.id;
    return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor));
   end if;
   if not fx.home_retry or not fx.away_retry then return jsonb_build_object('error','Both players must consent to replace the room');end if;
  end if;
  if p_action in ('launch','retry') then
   if not exists(select 1 from public.sports t where t.id=s.sport_id and t.enabled) then return jsonb_build_object('error','Sport unavailable');end if;
   if (select count(*) from fanzeno_group_private.rooms g where g.host_id=p_actor and g.expires_at>now_at and g.status<>'finished')>=3 then return jsonb_build_object('error','Finish an existing group first');end if;
   insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,expires_at,locked_roster)
    values(home_actor,gen_random_uuid(),'snakes-race',s.sport_id,s.difficulty,2,array[home_actor,away_actor],
     array[false,false],array[false,false],array[0,0],now_at+interval '30 minutes',true) returning id into rid;
   if p_action='retry' then
    retire_reason:=case when rm.status='finished' then rm.reason else 'expired' end;
    update fanzeno_leagues_private.attempts set retired_at=now_at,retired_reason=retire_reason
     where fixture_id=fx.id and attempt_no=fx.attempt and room_id=fx.room_id and retired_at is null;
    if not found then raise exception 'Missing fixture attempt';end if;
   end if;
   insert into fanzeno_leagues_private.attempts(fixture_id,attempt_no,room_id,created_at) values(fx.id,fx.attempt+1,rid,now_at);
   update fanzeno_leagues_private.fixtures set room_id=rid,attempt=attempt+1,home_retry=false,away_retry=false where id=fx.id;
  else
   if room_state is distinct from 'result_ready' then return jsonb_build_object('error','No eligible final fixture result. Nothing settled');end if;
   result_side:=case when rm.winner=1 then 'home' else 'away' end;
   update fanzeno_leagues_private.fixtures set outcome=result_side,settled_at=clock_timestamp(),home_retry=false,away_retry=false where id=fx.id;
   if s.format='knockout' then
    if fanzeno_leagues_private.advance_knockout(s.id) is not null then
     update fanzeno_leagues_private.seasons set state='complete' where id=s.id;
    end if;
   elsif not exists(select 1 from fanzeno_leagues_private.fixtures f where f.season_id=s.id and f.outcome is null) then
    update fanzeno_leagues_private.seasons set state='complete' where id=s.id;
   end if;
  end if;
 else return jsonb_build_object('error','League action unavailable');end if;
 update fanzeno_leagues_private.seasons set revision=revision+1 where id=s.id;
 return jsonb_build_object('season',fanzeno_leagues_private.snapshot(s.id,p_actor));
end $$;
revoke execute on all functions in schema fanzeno_leagues_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_leagues_private to service_role;
revoke execute on function public.fz_private_league_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_league_action(uuid,text,jsonb) to service_role;
