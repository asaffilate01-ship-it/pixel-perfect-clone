-- REVIEW CANDIDATE ONLY. Requires private tactical, group race and social candidates.
-- A direct challenge is a consent request, not a room membership or a bearer token.
create table fanzeno_social_private.challenges(
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null references fanzeno_social_private.connections(id) on delete cascade,
 sender uuid not null, recipient uuid not null, request_id uuid not null,
 mode text not null check(mode in ('daily-grid','ludo-four','snakes-race')),
 sport_id uuid not null,difficulty int not null check(difficulty between 1 and 4),
 state text not null default 'pending' check(state in ('pending','accepted','closed')),
 room_id uuid references fanzeno_group_private.rooms(id) on delete set null,
 created_at timestamptz not null,updated_at timestamptz not null,expires_at timestamptz not null,
 revision int not null default 0,unique(sender,request_id),unique(room_id),
 check(sender<>recipient),check(state<>'pending' or room_id is null)
);
create index challenge_inbox on fanzeno_social_private.challenges(recipient,updated_at desc);
create index challenge_outbox on fanzeno_social_private.challenges(sender,created_at desc);
create index challenge_pair on fanzeno_social_private.challenges(connection_id,expires_at);
alter table fanzeno_social_private.challenges enable row level security;
revoke all on fanzeno_social_private.challenges from public,anon,authenticated;
grant select,insert,update,delete on fanzeno_social_private.challenges to service_role;

create function fanzeno_social_private.challenge_view(ch fanzeno_social_private.challenges,c fanzeno_social_private.connections,actor uuid,at_time timestamptz)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select case when actor is null or actor not in (ch.sender,ch.recipient)
 or c.id<>ch.connection_id or c.state<>'connected' or c.blocked_a or c.blocked_b
 or ch.created_at<c.requested_at or ch.expires_at<=at_time or ch.state='closed'
 or (ch.state='accepted' and ch.room_id is null) then null
 else jsonb_build_object('id',ch.id,'connectionId',c.id,
 'direction',case when actor=ch.sender then 'outgoing' else 'incoming' end,
 'status',ch.state,'peerLabel',case when actor=c.account_a then c.label_b else c.label_a end,
 'mode',ch.mode,'sportId',ch.sport_id,'difficulty',ch.difficulty,
 'expiresAt',ch.expires_at,'revision',ch.revision,
 'roomId',case when ch.state='accepted' then ch.room_id else null end) end
$$;

create function public.fz_private_challenge_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
 c fanzeno_social_private.connections%rowtype; ch fanzeno_social_private.challenges%rowtype;
 now_at timestamptz:=clock_timestamp(); n int; page_no int; connection_key uuid; challenge_key uuid;
 req uuid; game_mode text; sport uuid; level_no int; peer uuid; rid uuid; projection jsonb;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required');end if;
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when q.window_at<now_at-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<now_at-interval '1 minute' then now_at else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.');end if;
 if p_action='list' then
  page_no:=coalesce((p_args->>'page')::int,0);
  if page_no not between 0 and 1000 then return jsonb_build_object('error','Invalid page');end if;
  return (select jsonb_build_object('challenges',coalesce(jsonb_agg(item order by changed desc,mid desc) filter(where rn<=50),'[]'::jsonb),'hasMore',coalesce(bool_or(rn>50),false))
   from (select q.*,row_number() over(order by q.changed desc,q.mid desc) rn from (
    select v.* from (select x.id mid,x.updated_at changed,fanzeno_social_private.challenge_view(x,f,p_actor,now_at) item
     from fanzeno_social_private.challenges x join fanzeno_social_private.connections f on f.id=x.connection_id
     where p_actor in (x.sender,x.recipient) and x.expires_at>now_at) v
    where v.item is not null order by changed desc,mid desc offset page_no*50 limit 51
   ) q) p);
 end if;
 if p_action='send' then
  connection_key:=(p_args->>'connectionId')::uuid;
 else
  challenge_key:=(p_args->>'challengeId')::uuid;
  select x.connection_id into connection_key from fanzeno_social_private.challenges x
   where x.id=challenge_key and p_actor in (x.sender,x.recipient);
 end if;
 -- Friendship row is always locked before the challenge row. Blocking/removal
 -- serialize against acceptance; no new consent can be redeemed after revocation.
 select * into c from fanzeno_social_private.connections f where f.id=connection_key
  and p_actor in (f.account_a,f.account_b) for update;
 if not found or c.state<>'connected' or c.blocked_a or c.blocked_b then return jsonb_build_object('error','Challenge unavailable');end if;
 now_at:=clock_timestamp();
 if p_action='send' then
  req:=(p_args->>'requestId')::uuid;game_mode:=p_args->>'mode';sport:=(p_args->>'sportId')::uuid;level_no:=(p_args->>'difficulty')::int;
  if req is null or game_mode is null or game_mode not in ('daily-grid','ludo-four','snakes-race') or level_no is null or level_no not between 1 and 4 or sport is null
   then return jsonb_build_object('error','Invalid challenge setup');end if;
  if game_mode='daily-grid' then level_no:=2;end if;
  peer:=case when p_actor=c.account_a then c.account_b else c.account_a end;
  select * into ch from fanzeno_social_private.challenges x where x.sender=p_actor and x.request_id=req;
  if found then
   if ch.connection_id<>c.id or ch.recipient<>peer or ch.mode<>game_mode or ch.sport_id<>sport or ch.difficulty<>level_no then return jsonb_build_object('error','Request already used');end if;
   projection:=fanzeno_social_private.challenge_view(ch,c,p_actor,now_at);
   if projection is null then return jsonb_build_object('error','Challenge closed or expired');end if;
   return jsonb_build_object('challenge',projection,'duplicate',true);
  end if;
  if not exists(select 1 from public.sports s where s.id=sport and s.enabled) then return jsonb_build_object('error','Sport unavailable');end if;
  if game_mode='ludo-four' and not coalesce(public.can_host_game(p_user_id=>p_actor,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','Host requires Fanzeno Pro');end if;
  if exists(select 1 from fanzeno_social_private.challenges x where x.connection_id=c.id and x.state='pending' and x.expires_at>now_at and x.created_at>=c.requested_at) then
   return jsonb_build_object('error','An invitation with this friend is already pending');end if;
  if (select count(*) from fanzeno_social_private.challenges x where x.sender=p_actor and x.created_at>now_at-interval '24 hours')>=20
   or (select count(*) from fanzeno_social_private.challenges x where x.sender=p_actor and x.state='pending' and x.expires_at>now_at)>=5 then
   return jsonb_build_object('error','Challenge limit reached. Try again later');end if;
  insert into fanzeno_social_private.challenges(connection_id,sender,recipient,request_id,mode,sport_id,difficulty,created_at,updated_at,expires_at)
   values(c.id,p_actor,peer,req,game_mode,sport,level_no,now_at,now_at,now_at+interval '15 minutes') returning * into ch;
  return jsonb_build_object('challenge',fanzeno_social_private.challenge_view(ch,c,p_actor,now_at));
 end if;
 select * into ch from fanzeno_social_private.challenges x where x.id=challenge_key and x.connection_id=c.id and p_actor in (x.sender,x.recipient) for update;
 if not found then return jsonb_build_object('error','Challenge unavailable');end if;
 now_at:=clock_timestamp();
 projection:=fanzeno_social_private.challenge_view(ch,c,p_actor,now_at);
 if projection is null then return jsonb_build_object('error','Challenge unavailable');end if;
 if p_action='accept' and p_actor=ch.recipient and ch.state='accepted' then return jsonb_build_object('challenge',projection,'duplicate',true);end if;
 if ch.state<>'pending' or (p_args->>'revision')::int is distinct from ch.revision then return jsonb_build_object('error','Invitation changed. Refresh before retrying');end if;
 if p_action='accept' and p_actor=ch.recipient then
  -- The sender's existing request-row lock serializes the host capacity check
  -- against normal create/rematch. NOWAIT avoids a reciprocal account deadlock.
  begin
   perform 1 from fanzeno_tactical_private.requests q where q.actor=ch.sender for update nowait;
   if not found then return jsonb_build_object('error','Host unavailable. Ask for a new invitation');end if;
  exception when lock_not_available then return jsonb_build_object('error','Host is busy. Refresh and retry');end;
  now_at:=clock_timestamp();
  if ch.expires_at<=now_at then return jsonb_build_object('error','Invitation expired');end if;
  if not exists(select 1 from public.sports s where s.id=ch.sport_id and s.enabled) then return jsonb_build_object('error','Sport unavailable');end if;
  if ch.mode='ludo-four' and not coalesce(public.can_host_game(p_user_id=>ch.sender,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','Host requires Fanzeno Pro');end if;
  if (select count(*) from fanzeno_group_private.rooms r where r.host_id=ch.sender and r.expires_at>now_at and r.status<>'finished')>=3 then
   return jsonb_build_object('error','Host must finish an existing room first');end if;
  insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,expires_at,locked_roster)
   values(ch.sender,gen_random_uuid(),ch.mode,ch.sport_id,ch.difficulty,2,array[ch.sender,ch.recipient],
    array[false,false],array[false,false],array_fill(0,array[case ch.mode when 'daily-grid' then 18 when 'ludo-four' then 8 else 2 end]),
    now_at+interval '30 minutes',true) returning id into rid;
  update fanzeno_social_private.challenges set state='accepted',room_id=rid,updated_at=now_at,expires_at=now_at+interval '30 minutes',revision=revision+1 where id=ch.id returning * into ch;
  return jsonb_build_object('challenge',fanzeno_social_private.challenge_view(ch,c,p_actor,now_at));
 elsif (p_action='decline' and p_actor=ch.recipient) or (p_action='withdraw' and p_actor=ch.sender) then
  update fanzeno_social_private.challenges set state='closed',updated_at=now_at,revision=revision+1 where id=ch.id;
  return jsonb_build_object('removed',true);
 end if;
 return jsonb_build_object('error','Challenge action not available');
end $$;
revoke execute on function fanzeno_social_private.challenge_view(fanzeno_social_private.challenges,fanzeno_social_private.connections,uuid,timestamptz) from public,anon,authenticated;
grant execute on function fanzeno_social_private.challenge_view(fanzeno_social_private.challenges,fanzeno_social_private.connections,uuid,timestamptz) to service_role;
revoke execute on function public.fz_private_challenge_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_challenge_action(uuid,text,jsonb) to service_role;
