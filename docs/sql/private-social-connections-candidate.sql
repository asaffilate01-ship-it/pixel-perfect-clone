-- REVIEW CANDIDATE ONLY. Requires private tactical and group race candidates.
-- Friendships are invitation-only, based on a completed shared private match.
-- No public directory, contact scraping, messaging, live location or account ID projection.
create schema fanzeno_social_private;
revoke all on schema fanzeno_social_private from public,anon,authenticated;
grant usage on schema fanzeno_social_private to service_role;

create table fanzeno_social_private.connections(
 id uuid primary key default gen_random_uuid(),
 account_a uuid not null, account_b uuid not null,
 requester uuid not null, state text not null check(state in ('pending','connected','closed')),
 label_a text, label_b text,
 blocked_a boolean not null default false, blocked_b boolean not null default false,
 source_kind text not null check(source_kind in ('group','tactical')),
 source_mode text not null check(source_mode in ('daily-grid','ludo-four','snakes-race','connect-four','tic-tac-toe')),
 seat_a int not null check(seat_a between 1 and 4),seat_b int not null check(seat_b between 1 and 4),
 played_at timestamptz not null, requested_at timestamptz not null, updated_at timestamptz not null,
 expires_at timestamptz not null, revision int not null default 0,
 unique(account_a,account_b),check(account_a<account_b),check(requester in (account_a,account_b)),
 check(seat_a<>seat_b),check(not (blocked_a or blocked_b) or state='closed'),
 check(label_a is null or char_length(label_a) between 1 and 24),
 check(label_b is null or char_length(label_b) between 1 and 24),
 check(state<>'connected' or (label_a is not null and label_b is not null))
);
create index social_a on fanzeno_social_private.connections(account_a,updated_at desc);
create index social_b on fanzeno_social_private.connections(account_b,updated_at desc);
create index social_requester on fanzeno_social_private.connections(requester,requested_at desc);
create table fanzeno_social_private.request_log(id uuid primary key default gen_random_uuid(),actor uuid not null,requested_at timestamptz not null);
create index social_request_log_actor on fanzeno_social_private.request_log(actor,requested_at desc);
alter table fanzeno_social_private.request_log enable row level security;
alter table fanzeno_social_private.connections enable row level security;
revoke all on all tables in schema fanzeno_social_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema fanzeno_social_private to service_role;

-- Return only a participant's allowed view. The blocked party sees no record.
create function fanzeno_social_private.project(c fanzeno_social_private.connections,actor uuid,at_time timestamptz) returns jsonb
language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select case
 when actor is null or actor not in (c.account_a,c.account_b) then null
 when (actor=c.account_a and c.blocked_a) or (actor=c.account_b and c.blocked_b) then
  jsonb_build_object('id',c.id,'status','blocked','peerSeat',case when actor=c.account_a then c.seat_b else c.seat_a end,
    'game',c.source_mode,'playedAt',c.played_at,'updatedAt',c.updated_at,'myLabel',null,'peerLabel',null,'revision',c.revision)
 when c.blocked_a or c.blocked_b or c.state='closed' or (c.state='pending' and c.expires_at<=at_time) then null
 else jsonb_build_object('id',c.id,'status',case when c.state='connected' then 'connected' when c.requester=actor then 'outgoing' else 'incoming' end,
   'peerSeat',case when actor=c.account_a then c.seat_b else c.seat_a end,
   'game',c.source_mode,'playedAt',c.played_at,'updatedAt',c.updated_at,
   'myLabel',case when actor=c.account_a then c.label_a else c.label_b end,
   'peerLabel',case when actor=c.account_a then c.label_b else c.label_a end,
   'revision',c.revision) end
$$;

create function public.fz_private_social_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare c fanzeno_social_private.connections%rowtype;
 now_at timestamptz:=clock_timestamp(); n int; page_no int; ids uuid[]; mine int; peer_pos int; other uuid;
 low_id uuid; high_id uuid; nickname text; source_kind text; game_mode text; played timestamptz; match_id uuid; row_id uuid;
 a_seat int; b_seat int; projection jsonb;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required');end if;
 -- Reuse the server-owned per-account limiter; no client-supplied actor.
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when q.window_at<now_at-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<now_at-interval '1 minute' then now_at else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.');end if;
 if p_action='list' then
  page_no:=coalesce((p_args->>'page')::int,0);
  if page_no not between 0 and 1000 then return jsonb_build_object('error','Invalid page');end if;
  return (select jsonb_build_object('connections',coalesce(jsonb_agg(item order by changed desc,mid desc) filter(where rn<=50),'[]'::jsonb),'hasMore',coalesce(bool_or(rn>50),false))
   from (select q.*,row_number() over(order by q.changed desc,q.mid desc) rn from (
    select f.item,f.changed,f.mid from (
     select t.id mid,t.updated_at changed,fanzeno_social_private.project(t,p_actor,now_at) item
     from fanzeno_social_private.connections t where p_actor in (t.account_a,t.account_b)
    ) f where f.item is not null order by f.changed desc,f.mid desc offset page_no*50 limit 51
   ) q) p);
 end if;
 if p_action in ('request','accept','rename') then
  nickname:=btrim(coalesce(p_args->>'label',''));
  -- A short user-chosen nickname, not a contact address or freeform message.
  if char_length(nickname) not between 1 and 24 or nickname !~ '^[[:alnum:] _-]+$' or nickname !~ '[[:alnum:]]' then return jsonb_build_object('error','Choose a nickname of 1 to 24 letters, numbers, spaces, underscores or hyphens');end if;
 end if;
 if p_action='request' then
  match_id:=(p_args->>'roomId')::uuid;peer_pos:=(p_args->>'peerSeat')::int;source_kind:=p_args->>'kind';
  if source_kind='group' then
   select r.roster,r.mode,r.finished_at into ids,game_mode,played
   from fanzeno_group_private.rooms r where r.id=match_id and r.status='finished'
    and r.reason in ('race_finish','last_player','turn_limit','grid_complete','grid_deadline')
    and r.roster @> array[p_actor] and array_position(r.roster,null::uuid) is null;
  elsif source_kind='tactical' then
   select array[r.host_id,r.guest_id],r.mode,r.finished_at into ids,game_mode,played
   from fanzeno_tactical_private.rooms r where r.id=match_id and r.status='finished'
    and r.reason in ('line','board_full','race_finish','timeout','turn_limit','resigned') and r.guest_id is not null
    and p_actor in (r.host_id,r.guest_id);
  else return jsonb_build_object('error','Connection unavailable');end if;
  if ids is null or played is null or played<now_at-interval '30 days' or played>now_at
   or peer_pos is null or peer_pos not between 1 and cardinality(ids) then return jsonb_build_object('error','Connection unavailable');end if;
  mine:=array_position(ids,p_actor);other:=ids[peer_pos];
  if mine is null or other is null or other=p_actor then return jsonb_build_object('error','Connection unavailable');end if;
  low_id:=least(p_actor,other);high_id:=greatest(p_actor,other);
  -- Canonical pair lock covers reciprocal requests, including when neither row exists.
  perform pg_advisory_xact_lock(hashtextextended(low_id::text||':'||high_id::text,394824));
  now_at:=clock_timestamp();
  select * into c from fanzeno_social_private.connections where account_a=low_id and account_b=high_id for update;
  if found then
   if c.blocked_a or c.blocked_b then return jsonb_build_object('error','Connection unavailable');end if;
   projection:=fanzeno_social_private.project(c,p_actor,now_at);
   -- A reciprocal request is never implicit acceptance.
   if projection is not null then return jsonb_build_object('connection',projection);end if;
   if c.state='closed' and c.updated_at>now_at-interval '24 hours' then return jsonb_build_object('error','Connection unavailable');end if;
  end if;
  -- Bound new outgoing requests per account and keep pending requests short-lived.
  if (select count(*) from fanzeno_social_private.connections t where t.requester=p_actor and t.state='pending' and t.expires_at>now_at)>=20
   or (select count(*) from fanzeno_social_private.request_log t where t.actor=p_actor and t.requested_at>now_at-interval '24 hours')>=10
   then return jsonb_build_object('error','Request limit reached. Try again later');end if;
  a_seat:=case when p_actor=low_id then mine else peer_pos end;b_seat:=case when p_actor=high_id then mine else peer_pos end;
  insert into fanzeno_social_private.connections as t(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
   values(low_id,high_id,p_actor,'pending',case when p_actor=low_id then nickname else null end,case when p_actor=high_id then nickname else null end,
    source_kind,game_mode,a_seat,b_seat,played,now_at,now_at,now_at+interval '7 days')
  on conflict(account_a,account_b) do update set requester=excluded.requester,state='pending',label_a=excluded.label_a,label_b=excluded.label_b,
   source_kind=excluded.source_kind,source_mode=excluded.source_mode,seat_a=excluded.seat_a,seat_b=excluded.seat_b,
   played_at=excluded.played_at,requested_at=excluded.requested_at,updated_at=excluded.updated_at,expires_at=excluded.expires_at,revision=t.revision+1
  returning * into c;
  insert into fanzeno_social_private.request_log(actor,requested_at) values(p_actor,now_at);
  return jsonb_build_object('connection',fanzeno_social_private.project(c,p_actor,now_at));
 end if;
 row_id:=(p_args->>'connectionId')::uuid;
 -- Acquire the row lock only after checking membership; other users cannot address it.
 select * into c from fanzeno_social_private.connections where id=row_id and p_actor in (account_a,account_b) for update;
 if not found then return jsonb_build_object('error','Connection unavailable');end if;
 now_at:=clock_timestamp();
 projection:=fanzeno_social_private.project(c,p_actor,now_at);
 if projection is null then return jsonb_build_object('error','Connection unavailable');end if;
 if (p_args->>'revision')::int is distinct from c.revision then return jsonb_build_object('error','Connection changed. Refresh before retrying');end if;
 if p_action='block' then
  update fanzeno_social_private.connections set state='closed',label_a=null,label_b=null,
   blocked_a=blocked_a or p_actor=account_a,blocked_b=blocked_b or p_actor=account_b,
   updated_at=now_at,revision=revision+1 where id=row_id returning * into c;
 elsif p_action='unblock' and projection->>'status'='blocked' then
  update fanzeno_social_private.connections set blocked_a=case when p_actor=account_a then false else blocked_a end,
   blocked_b=case when p_actor=account_b then false else blocked_b end,updated_at=now_at,revision=revision+1 where id=row_id returning * into c;
 elsif p_action='accept' and projection->>'status'='incoming' then
  update fanzeno_social_private.connections set state='connected',
   label_a=case when p_actor=account_a then nickname else label_a end,label_b=case when p_actor=account_b then nickname else label_b end,
   updated_at=now_at,revision=revision+1 where id=row_id returning * into c;
 elsif p_action='rename' and projection->>'status'='connected' then
  update fanzeno_social_private.connections set label_a=case when p_actor=account_a then nickname else label_a end,
   label_b=case when p_actor=account_b then nickname else label_b end,updated_at=now_at,revision=revision+1 where id=row_id returning * into c;
 elsif (p_action='decline' and projection->>'status'='incoming') or (p_action='withdraw' and projection->>'status'='outgoing') or (p_action='remove' and projection->>'status'='connected') then
  update fanzeno_social_private.connections set state='closed',label_a=null,label_b=null,updated_at=now_at,revision=revision+1 where id=row_id returning * into c;
 else return jsonb_build_object('error','Connection action not available');end if;
 projection:=fanzeno_social_private.project(c,p_actor,now_at);
 if projection is null then return jsonb_build_object('removed',true);end if;
 return jsonb_build_object('connection',projection);
end $$;

revoke execute on all functions in schema fanzeno_social_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_social_private to service_role;
revoke execute on function public.fz_private_social_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_social_action(uuid,text,jsonb) to service_role;
