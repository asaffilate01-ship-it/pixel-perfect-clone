-- REVIEW CANDIDATE ONLY; requires private-tactical-rooms-candidate.sql first.
-- Separate 2-4-seat private races. No ranked awards, public table access or SECURITY DEFINER.
create schema fanzeno_group_private;
revoke all on schema fanzeno_group_private from public,anon,authenticated;
grant usage on schema fanzeno_group_private to service_role;
create table fanzeno_group_private.rooms(
 id uuid primary key default gen_random_uuid(), host_id uuid not null, request_id uuid not null,
 mode text not null check(mode in ('ludo-four','snakes-race')), sport_id uuid not null,
 difficulty int not null check(difficulty between 1 and 4), capacity int not null check(capacity between 2 and 4),
 roster uuid[] not null, ready boolean[] not null, forfeited boolean[] not null, board int[] not null,
 pending_actor uuid, pending_code text, invite_hash bytea unique, invite_expires timestamptz,
 status text not null default 'lobby' check(status in ('lobby','active','finished')),
 revision int not null default 0, active_seat int not null default 1, turn_no int not null default 1,
 deadline timestamptz, expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
 winner int, reason text, finished_at timestamptz,
 reservation uuid, question_id uuid, target int, stride int, prompt text, options text[], answer_key text,
 unique(host_id,request_id),
 check(cardinality(roster)=capacity and cardinality(ready)=capacity and cardinality(forfeited)=capacity),
 check(cardinality(board)=case when mode='ludo-four' then capacity*4 else capacity end),
 check(roster[1] is not distinct from host_id), check(active_seat between 1 and capacity),
 check(winner is null or winner between 0 and capacity)
);
create table fanzeno_group_private.receipts(
 room_id uuid not null references fanzeno_group_private.rooms(id) on delete cascade,
 turn_no int not null, reservation uuid not null unique, actor uuid not null, correct boolean not null,
 primary key(room_id,turn_no)
);
create table fanzeno_group_private.questions(
 room_id uuid not null references fanzeno_group_private.rooms(id) on delete cascade,
 question_id uuid not null, primary key(room_id,question_id)
);
create index group_rooms_host on fanzeno_group_private.rooms(host_id,expires_at);
create index group_rooms_roster on fanzeno_group_private.rooms using gin(roster);
create index group_rooms_pending on fanzeno_group_private.rooms(pending_actor) where pending_actor is not null;
alter table fanzeno_group_private.rooms enable row level security;
alter table fanzeno_group_private.receipts enable row level security;
alter table fanzeno_group_private.questions enable row level security;
revoke all on all tables in schema fanzeno_group_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema fanzeno_group_private to service_role;

-- All player coordinates are seat-relative. A capture compares physical shared track cells.
create function fanzeno_group_private.move_board(b int[],mode_name text,cap int,seat int,target int,stride int,forfeited boolean[]) returns int[]
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
declare out_board int[]:=b; idx int; pos int; physical int; rival int; i int;
begin
 if cap is null or cap not between 2 and 4 or seat is null or seat not between 1 and cap or
    target is null or stride is null or stride not in (5,6) or cardinality(forfeited)<>cap or forfeited[seat] is distinct from false or array_lower(b,1) is distinct from 1 then return null; end if;
 if mode_name='ludo-four' then
  if cardinality(b)<>cap*4 or target not between 0 and 3 or exists(select 1 from unnest(b) x where x is null or x<0 or x>57) then return null; end if;
  idx:=(seat-1)*4+target+1;
  if b[idx]=57 or (b[idx]=0 and stride<>6) then return null; end if;
  pos:=case when b[idx]=0 then 1 else least(57,b[idx]+stride) end;
  out_board[idx]:=pos;
  if pos between 1 and 51 then
   physical:=mod((seat-1)*13+pos-1,52)+1;
   if physical not in (1,9,14,22,27,35,40,48) then
    for rival in 1..cap loop
     if rival=seat or forfeited[rival] then continue; end if;
     for i in (rival-1)*4+1..rival*4 loop
      if b[i] between 1 and 51 and mod((rival-1)*13+b[i]-1,52)+1=physical then out_board[i]:=0; end if;
     end loop;
    end loop;
   end if;
  end if;
 elsif mode_name='snakes-race' then
  if cardinality(b)<>cap or target<>0 or exists(select 1 from unnest(b) x where x is null or x<0 or x>100) or b[seat]=100 then return null; end if;
  pos:=least(100,b[seat]+stride);
  out_board[seat]:=case pos when 4 then 14 when 14 then 28 when 40 then 59 when 51 then 71 when 63 then 84
    when 17 then 7 when 32 then 12 when 48 then 26 when 69 then 49 when 88 then 68 when 96 then 76 else pos end;
 else return null;
 end if;
 return out_board;
end $$;

create function fanzeno_group_private.next_seat(cap int,seat int,forfeited boolean[]) returns int
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
declare i int; n int;
begin
 for i in 1..cap loop
  n:=mod(seat-1+i,cap)+1;
  if forfeited[n]=false then return n; end if;
 end loop;
 return null;
end $$;

create function fanzeno_group_private.snapshot(r fanzeno_group_private.rooms,actor uuid) returns jsonb
language sql volatile security invoker set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
 'id',r.id,'mode',r.mode,'sportId',r.sport_id,'difficulty',r.difficulty,'capacity',r.capacity,
 'status',r.status,'board',to_jsonb(r.board),'seat',coalesce(array_position(r.roster,actor),0),
 'activeSeat',r.active_seat,'revision',r.revision,'turn',r.turn_no,'deadline',r.deadline,
 'serverNow',clock_timestamp(),'expiresAt',r.expires_at,'winner',r.winner,'reason',r.reason,
 'seats',(select jsonb_agg(case when r.roster[i] is null then 'open' when r.forfeited[i] then 'forfeited' when r.ready[i] then 'ready' else 'seated' end order by i) from generate_series(1,r.capacity) i),
 'hasPending',r.pending_actor is not null,
 'hasInvite',r.host_id=actor and r.status='lobby' and r.invite_hash is not null and r.invite_expires>clock_timestamp(),
 'inviteExpires',case when r.host_id=actor and r.status='lobby' and r.invite_hash is not null then r.invite_expires else null end,
 'approvalCode',case when r.status='lobby' and (r.host_id=actor or r.pending_actor=actor) then r.pending_code else null end,
 'question',case when r.status='active' and r.reservation is not null and r.roster[r.active_seat]=actor and not r.forfeited[r.active_seat]
 then jsonb_build_object('reservation',r.reservation,'target',r.target,'stride',r.stride,'prompt',r.prompt,'choices',to_jsonb(r.options)) else null end)
$$;

-- Resolve a turn or forfeit under the room row lock. Clear the private answer key.
create function fanzeno_group_private.advance(r fanzeno_group_private.rooms,at_time timestamptz,forced_reason text default null) returns fanzeno_group_private.rooms
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare remaining int; winner_seat int:=null; finish_reason text:=null; next_player int; i int;
begin
 select count(*) into remaining from unnest(r.forfeited) x where not x;
 if remaining<=1 then
  winner_seat:=coalesce(array_position(r.forfeited,false),0);finish_reason:='last_player';
 elsif forced_reason is null then
  for i in 1..r.capacity loop
   if not r.forfeited[i] and ((r.mode='ludo-four' and r.board[(i-1)*4+1:i*4]=array[57,57,57,57]) or
      (r.mode='snakes-race' and r.board[i]=100)) then winner_seat:=i;finish_reason:='race_finish';exit; end if;
  end loop;
 end if;
 if finish_reason is null and r.turn_no>=400 then winner_seat:=0;finish_reason:='turn_limit';end if;
 next_player:=coalesce(fanzeno_group_private.next_seat(r.capacity,r.active_seat,r.forfeited),r.active_seat);
 update fanzeno_group_private.rooms set board=r.board,forfeited=r.forfeited,
  status=case when finish_reason is null then 'active' else 'finished' end,
  winner=winner_seat,reason=finish_reason,finished_at=case when finish_reason is null then null else at_time end,
  turn_no=r.turn_no+1,active_seat=next_player,revision=r.revision+1,
  deadline=case when finish_reason is null then at_time+interval '60 seconds' else null end,
  reservation=null,question_id=null,target=null,stride=null,prompt=null,options=null,answer_key=null
 where id=r.id returning * into r;
 return r;
end $$;

create function public.fz_private_group_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare r fanzeno_group_private.rooms%rowtype; rec fanzeno_group_private.receipts%rowtype;
 now_at timestamptz; token text; seat int; n int; cap int; mode_name text; sport uuid; level int; req uuid;
 pos int; steps int; preview int[]; qid uuid; qprompt text; qopts text[]; qkey text; correct boolean; remaining int;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required'); end if;
 now_at:=clock_timestamp();
 -- Share the existing per-account limit with the two-player tactical protocol.
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when q.window_at<now_at-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<now_at-interval '1 minute' then now_at else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.'); end if;
 if p_action='list' then
  return jsonb_build_object('rooms',coalesce((select jsonb_agg(s) from (
   select fanzeno_group_private.snapshot(t,p_actor)-'question'::text s from fanzeno_group_private.rooms t
   where (t.roster @> array[p_actor] or t.pending_actor=p_actor) and t.expires_at>now_at order by t.created_at desc limit 10) z),'[]'::jsonb));
 elsif p_action='create' then
  cap:=(p_args->>'capacity')::int;mode_name:=p_args->>'mode';sport:=(p_args->>'sportId')::uuid;level:=(p_args->>'difficulty')::int;req:=(p_args->>'requestId')::uuid;
  if cap is null or cap not between 2 and 4 or mode_name is null or mode_name not in ('ludo-four','snakes-race') or level is null or level not between 1 and 4 or req is null or not exists(select 1 from public.sports s where s.id=sport and s.enabled) then return jsonb_build_object('error','Invalid group setup'); end if;
  if mode_name='ludo-four' and not coalesce(public.can_host_game(p_user_id=>p_actor,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','Fanzeno Pro is required to host Ludo');end if;
  select * into r from fanzeno_group_private.rooms where host_id=p_actor and request_id=req;
  if found then
   if r.expires_at<=now_at then return jsonb_build_object('error','Room expired. Start a new setup.');end if;
   return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
  end if;
  if (select count(*) from fanzeno_group_private.rooms where host_id=p_actor and expires_at>now_at and status<>'finished')>=3 then return jsonb_build_object('error','Finish an existing group first');end if;
  insert into fanzeno_group_private.rooms(host_id,request_id,mode,sport_id,difficulty,capacity,roster,ready,forfeited,board,expires_at)
  values(p_actor,req,mode_name,sport,level,cap,array[p_actor]||array_fill(null::uuid,array[cap-1]),array[true]||array_fill(false,array[cap-1]),array_fill(false,array[cap]),array_fill(0,array[case when mode_name='ludo-four' then cap*4 else cap end]),now_at+interval '30 minutes') returning * into r;
  return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
 elsif p_action='join' then
  token:=lower(p_args->>'invite');
  if token is null or token !~ '^[a-f0-9]{32}$' then return jsonb_build_object('error','Invitation unavailable');end if;
  select * into r from fanzeno_group_private.rooms where invite_hash=sha256(convert_to(token,'UTF8')) for update;
  now_at:=clock_timestamp();
  if not found or r.status<>'lobby' or r.expires_at<=now_at or r.invite_expires<=now_at or r.pending_actor is not null or array_position(r.roster,null::uuid) is null or array_position(r.roster,p_actor) is not null then return jsonb_build_object('error','Invitation unavailable');end if;
  update fanzeno_group_private.rooms set pending_actor=p_actor,pending_code=upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),invite_hash=null,invite_expires=null,revision=revision+1 where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
 end if;
 select * into r from fanzeno_group_private.rooms where id=(p_args->>'roomId')::uuid and (roster @> array[p_actor] or pending_actor=p_actor) for update;
 now_at:=clock_timestamp();
 if not found or r.expires_at<=now_at then return jsonb_build_object('error','Group room unavailable');end if;
 seat:=coalesce(array_position(r.roster,p_actor),0);
 if r.status='active' and r.deadline<=now_at then
  r.forfeited[r.active_seat]:=true;
  r:=fanzeno_group_private.advance(r,now_at,'timeout');
 end if;
 if p_action='read' then return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));end if;
 -- Retry of a completed reservation returns the immutable receipt, not another move.
 if p_action='answer' and seat>0 then
  select * into rec from fanzeno_group_private.receipts where room_id=r.id and actor=p_actor and reservation=(p_args->>'reservation')::uuid;
  if found then return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor),'correct',rec.correct,'duplicate',true);end if;
 end if;
 if (p_args->>'revision')::int is distinct from r.revision then return jsonb_build_object('error','Room changed. Refresh before retrying.');end if;
 if r.status='lobby' then
  if p_action='invite' and seat=1 and r.pending_actor is null and array_position(r.roster,null::uuid) is not null then
   token:=replace(gen_random_uuid()::text,'-','');
   update fanzeno_group_private.rooms set invite_hash=sha256(convert_to(token,'UTF8')),invite_expires=least(expires_at,now_at+interval '10 minutes'),revision=revision+1 where id=r.id returning * into r;
   return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor),'invite',token);
  elsif p_action in ('approve','decline') and seat=1 and r.pending_actor is not null then
   if p_action='approve' then
    n:=array_position(r.roster,null::uuid);
    if n is null then return jsonb_build_object('error','No free seat');end if;
    r.roster[n]:=r.pending_actor;r.ready[n]:=false;
   end if;
   update fanzeno_group_private.rooms set roster=r.roster,ready=r.ready,pending_actor=null,pending_code=null,revision=revision+1 where id=r.id returning * into r;
  elsif p_action='ready' and seat>0 and jsonb_typeof(p_args->'ready')='boolean' then
   r.ready[seat]:=(p_args->>'ready')::boolean;
   update fanzeno_group_private.rooms set ready=r.ready,revision=revision+1 where id=r.id returning * into r;
  elsif p_action='leave' and seat=0 and r.pending_actor=p_actor then
   update fanzeno_group_private.rooms set pending_actor=null,pending_code=null,revision=revision+1 where id=r.id;
   return jsonb_build_object('left',true);
  elsif p_action='leave' and seat>1 then
   r.roster[seat]:=null;r.ready[seat]:=false;
   update fanzeno_group_private.rooms set roster=r.roster,ready=r.ready,revision=revision+1 where id=r.id;
   return jsonb_build_object('left',true);
  elsif p_action='leave' and seat=1 then
   update fanzeno_group_private.rooms set status='finished',reason='cancelled',winner=0,finished_at=now_at,pending_actor=null,pending_code=null,invite_hash=null,invite_expires=null,revision=revision+1 where id=r.id returning * into r;
  elsif p_action='start' and seat=1 then
   if r.pending_actor is not null or array_position(r.roster,null::uuid) is not null or array_position(r.ready,false) is not null then return jsonb_build_object('error','All seats must be approved and ready');end if;
   if r.mode='ludo-four' and not coalesce(public.can_host_game(p_user_id=>p_actor,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','Host requires Fanzeno Pro');end if;
   update fanzeno_group_private.rooms set status='active',invite_hash=null,invite_expires=null,deadline=now_at+interval '60 seconds',expires_at=now_at+interval '6 hours',revision=revision+1 where id=r.id returning * into r;
  else return jsonb_build_object('error','Lobby action not permitted');
  end if;
  return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
 end if;
 if r.status<>'active' or seat=0 or r.forfeited[seat] then return jsonb_build_object('error','No active seat');end if;
 if p_action='leave' then
  r.forfeited[seat]:=true;
  select count(*) into remaining from unnest(r.forfeited) x where not x;
  if seat=r.active_seat or remaining<=1 then r:=fanzeno_group_private.advance(r,now_at,'resigned');
  else
   update fanzeno_group_private.rooms set forfeited=r.forfeited,revision=revision+1 where id=r.id returning * into r;
  end if;
  return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
 end if;
 if seat<>r.active_seat then return jsonb_build_object('error','Not your turn');end if;
 if p_action='reserve' then
  if r.reservation is not null then return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));end if;
  pos:=(p_args->>'target')::int;steps:=(p_args->>'stride')::int;
  preview:=fanzeno_group_private.move_board(r.board,r.mode,r.capacity,seat,pos,steps,r.forfeited);
  if preview is null then return jsonb_build_object('error','Choose a legal token and movement');end if;
  select q.id,q.prompt_i18n->>'en',fanzeno_tactical_private.choice_key(q.answer_rule),
   array(select x from jsonb_array_elements_text(q.answer_rule->'options') x order by random())
  into qid,qprompt,qkey,qopts from public.question_bank q
  where q.sport_id=r.sport_id and q.active and q.verification_status='verified' and q.question_type='single_choice'
   and q.difficulty_percentile>=(r.difficulty-1)*0.25 and q.difficulty_percentile<=1 and (r.difficulty=4 or q.difficulty_percentile<r.difficulty*0.25)
   and (q.valid_from is null or q.valid_from::date<=now_at::date) and (q.valid_to is null or q.valid_to::date>=now_at::date)
   and length(trim(q.prompt_i18n->>'en')) between 12 and 500 and fanzeno_tactical_private.choice_key(q.answer_rule) is not null
   and not exists(select 1 from fanzeno_group_private.questions h where h.room_id=r.id and h.question_id=q.id)
  order by random() limit 1;
  if not found then return jsonb_build_object('error','No unused verified question in this sport and level. You can pass.');end if;
  insert into fanzeno_group_private.questions values(r.id,qid);
  update fanzeno_group_private.rooms set reservation=gen_random_uuid(),question_id=qid,target=pos,stride=steps,prompt=qprompt,options=qopts,answer_key=qkey,revision=revision+1 where id=r.id returning * into r;
 elsif p_action in ('answer','pass') then
  correct:=false;
  if p_action='answer' then
   if r.reservation is null or (p_args->>'reservation')::uuid is distinct from r.reservation or not coalesce(p_args->>'choice'=any(r.options),false) then return jsonb_build_object('error','Answer does not match the reserved question');end if;
   correct:=p_args->>'choice'=r.answer_key and exists(select 1 from public.question_bank q where q.id=r.question_id and q.active and q.verification_status='verified' and q.sport_id=r.sport_id and q.question_type='single_choice'
    and fanzeno_tactical_private.choice_key(q.answer_rule)=r.answer_key and q.prompt_i18n->>'en'=r.prompt and q.answer_rule->'options' @> to_jsonb(r.options) and to_jsonb(r.options) @> (q.answer_rule->'options')
    and (q.valid_from is null or q.valid_from::date<=now_at::date) and (q.valid_to is null or q.valid_to::date>=now_at::date));
   if correct then
    preview:=fanzeno_group_private.move_board(r.board,r.mode,r.capacity,seat,r.target,r.stride,r.forfeited);
    if preview is null then raise exception 'Invalid reserved move';end if;
    r.board:=preview;
   end if;
  end if;
  if r.reservation is not null then insert into fanzeno_group_private.receipts values(r.id,r.turn_no,r.reservation,p_actor,correct);end if;
  r:=fanzeno_group_private.advance(r,now_at);
  return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor),'correct',correct,'duplicate',false);
 else return jsonb_build_object('error','Unsupported group action');
 end if;
 return jsonb_build_object('room',fanzeno_group_private.snapshot(r,p_actor));
end $$;

revoke execute on all functions in schema fanzeno_group_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_group_private to service_role;
revoke execute on function public.fz_private_group_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_group_action(uuid,text,jsonb) to service_role;
