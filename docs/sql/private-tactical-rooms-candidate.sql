-- REVIEW CANDIDATE ONLY. Install through a recorded Fanzeno migration after schema/security review.
-- No public table access, no SECURITY DEFINER, no ranked XP or payments.
create schema fanzeno_tactical_private;
revoke all on schema fanzeno_tactical_private from public, anon, authenticated;
grant usage on schema fanzeno_tactical_private to service_role;

create table fanzeno_tactical_private.rooms (
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null, guest_id uuid, create_key uuid not null,
 approval_code text, host_rematch boolean not null default false, guest_rematch boolean not null default false,
 rematch_id uuid references fanzeno_tactical_private.rooms(id) on delete set null, starting_seat int not null default 1 check(starting_seat in (1,2)),
 mode text not null check(mode in ('connect-four','tic-tac-toe','ludo-four','snakes-race')),
 sport_id uuid not null, difficulty integer not null check(difficulty between 1 and 4),
 invite_hash bytea unique, invite_expires timestamptz not null,
 expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(), finished_at timestamptz,
 status text not null default 'lobby' check(status in ('lobby','active','finished')),
 board integer[] not null, active_seat int not null default 1 check(active_seat in (1,2)),
 revision int not null default 0, turn_no int not null default 1,
 deadline timestamptz, winner int check(winner in (0,1,2)), reason text,
 reservation uuid, question_id uuid, target int, move_stride int check(move_stride in (5,6)), prompt text, choices text[], correct_choice text,
 unique(host_id,create_key), check(guest_id is null or guest_id<>host_id)
);
create table fanzeno_tactical_private.receipts (
 room_id uuid not null references fanzeno_tactical_private.rooms(id) on delete cascade,
 turn_no int not null, reservation uuid not null unique, actor uuid not null,
 correct boolean not null, primary key(room_id,turn_no)
);
create table fanzeno_tactical_private.requests (
 actor uuid primary key, window_at timestamptz not null, attempts int not null
);
create table fanzeno_tactical_private.room_questions(
 room_id uuid not null references fanzeno_tactical_private.rooms(id) on delete cascade,
 question_id uuid not null, primary key(room_id,question_id)
);
alter table fanzeno_tactical_private.room_questions enable row level security;
revoke all on fanzeno_tactical_private.room_questions from public,anon,authenticated;
grant select,insert,delete on fanzeno_tactical_private.room_questions to service_role;

create index tactical_host_rooms on fanzeno_tactical_private.rooms(host_id,expires_at);
create index tactical_guest_rooms on fanzeno_tactical_private.rooms(guest_id,expires_at);
create index tactical_host_history on fanzeno_tactical_private.rooms(host_id,finished_at desc) where status='finished';
create index tactical_guest_history on fanzeno_tactical_private.rooms(guest_id,finished_at desc) where status='finished';
alter table fanzeno_tactical_private.rooms enable row level security;
alter table fanzeno_tactical_private.receipts enable row level security;
alter table fanzeno_tactical_private.requests enable row level security;
revoke all on all tables in schema fanzeno_tactical_private from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema fanzeno_tactical_private to service_role;

-- Exact unique, case-insensitive option keys; no fuzzy matching or numerical rounding.
-- Reject non-string arrays, ambiguous keys, empty labels and missing canonical offered answer.
create function fanzeno_tactical_private.choice_key(rule jsonb) returns text
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
declare opts text[]; accepted text[]; matches text[];
begin
 if jsonb_typeof(rule->'options') is distinct from 'array' or jsonb_typeof(rule->'accepted') is distinct from 'array' then return null; end if;
 if jsonb_array_length(rule->'options') not between 2 and 6 or jsonb_array_length(rule->'accepted') not between 1 and 30 then return null; end if;
 if exists(select 1 from jsonb_array_elements(rule->'options') x where jsonb_typeof(x)<>'string')
 or exists(select 1 from jsonb_array_elements(rule->'accepted') x where jsonb_typeof(x)<>'string') then return null; end if;
 select array_agg(x) into opts from jsonb_array_elements_text(rule->'options') x;
 select array_agg(x) into accepted from jsonb_array_elements_text(rule->'accepted') x;
 if exists(select 1 from unnest(opts) x where length(trim(x))=0 or length(x)>90)
 or (select count(distinct lower(trim(x))) from unnest(opts) x)<>cardinality(opts) then return null; end if;
 select array_agg(x) into matches from unnest(opts) x where exists(select 1 from unnest(accepted) y where lower(trim(x))=lower(trim(y)));
 if cardinality(matches)=1 then return matches[1]; end if;
 return null;
end $$;

create function fanzeno_tactical_private.line_winner(b int[],mode text) returns int
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
declare cols int:=case when mode='connect-four' then 7 else 3 end;
 rows int:=case when mode='connect-four' then 6 else 3 end;
 need int:=case when mode='connect-four' then 4 else 3 end;
 r int; c int; k int; dr int; dc int; rr int; cc int; v int; ok boolean;
begin
 if cardinality(b)<>cols*rows then return 0; end if;
 for r in 0..rows-1 loop for c in 0..cols-1 loop
  v:=b[r*cols+c+1]; if v not in (1,2) then continue; end if;
  for dr,dc in select * from (values(0,1),(1,0),(1,1),(1,-1)) d(a,b) loop
   ok:=true;
   for k in 1..need-1 loop
    rr:=r+dr*k; cc:=c+dc*k;
    if rr<0 or rr>=rows or cc<0 or cc>=cols or b[rr*cols+cc+1] is distinct from v then ok:=false; exit; end if;
   end loop;
   if ok then return v; end if;
  end loop;
 end loop; end loop;
 return 0;
end $$;

-- Race variants are distinct from the existing single-counter arcade rooms.
-- The private room stores positions rather than client-owned movement claims.
create function fanzeno_tactical_private.race_move(b int[],p_mode text,p_seat int,p_target int,p_stride int) returns int[]
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
declare next_board int[]:=b; pos int; physical int; rival int; i int; first_token int; last_token int;
begin
 if p_seat is null or p_seat not in (1,2) or p_target is null or p_stride is null or p_stride not in (5,6) or array_lower(b,1) is distinct from 1 then return null; end if;
 if p_mode='ludo-four' then
  if cardinality(b)<>8 or exists(select 1 from unnest(b) x where x is null or x<0 or x>57) then return null; end if;
  first_token:=(p_seat-1)*4+1; last_token:=first_token+3;
  if p_target not between first_token and last_token or b[p_target]=57 or (b[p_target]=0 and p_stride<>6) then return null; end if;
  pos:=case when b[p_target]=0 then 1 else least(57,b[p_target]+p_stride) end;
  next_board[p_target]:=pos;
  if pos between 1 and 51 then
   physical:=mod((p_seat-1)*13+pos-1,52)+1;
   if physical not in (1,9,14,22,27,35,40,48) then
    rival:=3-p_seat;
    for i in (rival-1)*4+1..rival*4 loop
     if b[i] between 1 and 51 and mod((rival-1)*13+b[i]-1,52)+1=physical then next_board[i]:=0; end if;
    end loop;
   end if;
  end if;
  return next_board;
 elsif p_mode='snakes-race' then
  if cardinality(b)<>2 or exists(select 1 from unnest(b) x where x is null or x<0 or x>100) or p_target<>p_seat or b[p_seat]>=100 then return null; end if;
  pos:=least(100,b[p_seat]+p_stride);
  next_board[p_seat]:=case pos when 4 then 14 when 14 then 28 when 40 then 59 when 51 then 71 when 63 then 84
    when 17 then 7 when 32 then 12 when 48 then 26 when 69 then 49 when 88 then 68 when 96 then 76 else pos end;
  return next_board;
 end if;
 return null;
end $$;

create function fanzeno_tactical_private.game_winner(b int[],p_mode text) returns int
language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $$
begin
 if p_mode='ludo-four' then
  if b[1:4]=array[57,57,57,57] then return 1; end if;
  if b[5:8]=array[57,57,57,57] then return 2; end if;
  return 0;
 elsif p_mode='snakes-race' then
  if b[1]=100 then return 1; end if;
  if b[2]=100 then return 2; end if;
  return 0;
 end if;
 return fanzeno_tactical_private.line_winner(b,p_mode);
end $$;

create function fanzeno_tactical_private.snapshot(r fanzeno_tactical_private.rooms,actor uuid) returns jsonb
language sql volatile security invoker set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('id',r.id,'mode',r.mode,'sportId',r.sport_id,'difficulty',r.difficulty,
  'status',r.status,'board',to_jsonb(r.board),'seat',case when r.host_id=actor then 1 else 2 end,
  'hasGuest',r.guest_id is not null,'activeSeat',r.active_seat,'revision',r.revision,'turn',r.turn_no,
  'approvalCode',case when r.status='lobby' then r.approval_code else null end,
  'rematchId',r.rematch_id,'rematchRequested',case when r.host_id=actor then r.host_rematch else r.guest_rematch end,
  'opponentRematchRequested',case when r.host_id=actor then r.guest_rematch else r.host_rematch end,
  'serverNow',clock_timestamp(),
  'deadline',r.deadline,'winner',r.winner,'reason',r.reason,'expiresAt',r.expires_at,
  'question',case when r.status='active' and r.reservation is not null and
   ((r.active_seat=1 and r.host_id=actor) or (r.active_seat=2 and r.guest_id=actor))
   then jsonb_build_object('reservation',r.reservation,'prompt',r.prompt,'choices',to_jsonb(r.choices),'target',r.target,'stride',r.move_stride)
   else null end)
$$;

-- Called only by the authenticated server handler. p_actor comes from validated auth,
-- not from client JSON. All mutations of a match are locked in this transaction.
create function public.fz_private_tactical_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare r fanzeno_tactical_private.rooms%rowtype;
 now_at timestamptz; token text; seat int; n int; idx int; row_no int; col int; key text;
 qid uuid; qprompt text; qoptions text[]; receipt fanzeno_tactical_private.receipts%rowtype;
 correct boolean; won int; full_board boolean; race_board int[]; stride int; mode_name text; sport uuid; level int; create_key_value uuid; child_id uuid;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required'); end if;
 now_at:=clock_timestamp();
 insert into fanzeno_tactical_private.requests as req(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when req.window_at<now_at-interval '1 minute' then 1 else least(1000,req.attempts+1) end,
 window_at=case when req.window_at<now_at-interval '1 minute' then now_at else req.window_at end
 returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.'); end if;
 if p_action='list' then
  return jsonb_build_object('rooms',coalesce((select jsonb_agg(s) from
    (select fanzeno_tactical_private.snapshot(t,p_actor) - 'question' as s from fanzeno_tactical_private.rooms t
     where (host_id=p_actor or guest_id=p_actor) and expires_at>now_at order by created_at desc limit 10) z),'[]'::jsonb));
 elsif p_action='history' then
  -- The only history view is actor-scoped and contains no board, reservation,
  -- invitation, answer text, opponent identity or privileged question data.
  return jsonb_build_object('history',coalesce((select jsonb_agg(item order by ended desc,mid desc) from (
    select t.id mid,t.finished_at ended,jsonb_build_object(
      'id',t.id,'mode',t.mode,'sportId',t.sport_id,'difficulty',t.difficulty,
      'finishedAt',t.finished_at,'reason',t.reason,'turns',greatest(t.turn_no-1,0),
      'outcome',case when t.winner=0 then 'draw'
        when (t.winner=1 and t.host_id=p_actor) or (t.winner=2 and t.guest_id=p_actor) then 'win' else 'loss' end
      ) item
    from fanzeno_tactical_private.rooms t
    where (t.host_id=p_actor or t.guest_id=p_actor) and t.status='finished'
     and t.guest_id is not null and t.winner is not null and t.reason in ('line','board_full','race_finish','timeout','turn_limit','resigned')
     and t.finished_at>=now_at-interval '30 days' and t.finished_at<=now_at
    order by t.finished_at desc,t.id desc limit 50
  ) h),'[]'::jsonb));
 elsif p_action='create' then
  mode_name:=p_args->>'mode'; sport:=(p_args->>'sportId')::uuid; level:=(p_args->>'difficulty')::int;
  create_key_value:=(p_args->>'requestId')::uuid;
  if mode_name is null or mode_name not in ('connect-four','tic-tac-toe','ludo-four','snakes-race') or level is null or level not between 1 and 4 or create_key_value is null
     or not exists(select 1 from public.sports s where s.id=sport and s.enabled) then return jsonb_build_object('error','Invalid match setup'); end if;
  if mode_name='ludo-four' and not coalesce(public.can_host_game(p_user_id=>p_actor,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','Fanzeno Pro is required to host four-token Ludo'); end if;
  select * into r from fanzeno_tactical_private.rooms where host_id=p_actor and create_key=create_key_value;
  if found then return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor)); end if;
  if (select count(*) from fanzeno_tactical_private.rooms where host_id=p_actor and expires_at>now_at and status<>'finished')>=3 then return jsonb_build_object('error','Finish an existing room first'); end if;
  token:=replace(gen_random_uuid()::text,'-','');
  insert into fanzeno_tactical_private.rooms(host_id,create_key,mode,sport_id,difficulty,invite_hash,invite_expires,expires_at,board)
   values(p_actor,create_key_value,mode_name,sport,level,sha256(convert_to(token,'UTF8')),now_at+interval '30 minutes',now_at+interval '30 minutes',
    array_fill(0,array[case mode_name when 'connect-four' then 42 when 'tic-tac-toe' then 9 when 'ludo-four' then 8 else 2 end])) returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor),'invite',token);
 elsif p_action='join' then
  token:=lower(p_args->>'invite');
  if token is null or token !~ '^[0-9a-f]{32}$' then return jsonb_build_object('error','Invitation unavailable'); end if;
  select * into r from fanzeno_tactical_private.rooms where invite_hash=sha256(convert_to(token,'UTF8')) for update;
  now_at:=clock_timestamp();
  if not found or r.status<>'lobby' or r.invite_expires<=now_at or r.expires_at<=now_at or r.guest_id is not null or r.host_id=p_actor then return jsonb_build_object('error','Invitation unavailable'); end if;
  -- Consume the secret, but do not admit the guest to gameplay until the host approves.
  update fanzeno_tactical_private.rooms set guest_id=p_actor,invite_hash=null,approval_code=upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),revision=revision+1 where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 end if;
 select * into r from fanzeno_tactical_private.rooms where id=(p_args->>'roomId')::uuid and (host_id=p_actor or guest_id=p_actor) for update;
 now_at:=clock_timestamp();
 if not found or r.expires_at<=now_at then return jsonb_build_object('error','Room unavailable'); end if;
 seat:=case when r.host_id=p_actor then 1 else 2 end;
 if r.status='active' and r.deadline<=now_at then
  update fanzeno_tactical_private.rooms set status='finished',finished_at=now_at,winner=3-active_seat,reason='timeout',revision=revision+1,
   reservation=null,question_id=null,target=null,move_stride=null,prompt=null,choices=null,correct_choice=null where id=r.id returning * into r;
 end if;
 if p_action='read' then return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor)); end if;
 if p_action='rivalry' then
  if r.guest_id is null or r.status='lobby' or r.reason='cancelled' then return jsonb_build_object('error','Rivalry available after host approval'); end if;
  return jsonb_build_object('rivalry',(select jsonb_build_object(
    'matches',count(*),'wins',count(*) filter(where winner_id=p_actor),
    'losses',count(*) filter(where winner_id is not null and winner_id<>p_actor),
    'draws',count(*) filter(where winner_id is null))
   from (select case t.winner when 1 then t.host_id when 2 then t.guest_id else null end winner_id
    from fanzeno_tactical_private.rooms t
    where ((t.host_id=r.host_id and t.guest_id=r.guest_id) or (t.host_id=r.guest_id and t.guest_id=r.host_id))
      and t.status='finished' and t.winner is not null and t.reason in ('line','board_full','race_finish','timeout','turn_limit','resigned')
      and t.finished_at>=now_at-interval '30 days' and t.finished_at<=now_at
    order by t.finished_at desc,t.id desc limit 50) recent));
 end if;
 if p_action in ('approve','decline','withdraw') then
  if r.status<>'lobby' or r.guest_id is null or (p_args->>'revision')::int is distinct from r.revision then return jsonb_build_object('error','Join request changed. Refresh the room.'); end if;
  if (p_action in ('approve','decline') and seat<>1) or (p_action='withdraw' and seat<>2) then return jsonb_build_object('error','Not permitted'); end if;
  if p_action='approve' then
   if r.mode='ludo-four' and not coalesce(public.can_host_game(p_user_id=>r.host_id,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','The host requires Fanzeno Pro to start Ludo'); end if;
   update fanzeno_tactical_private.rooms set status='active',approval_code=null,deadline=now_at+interval '60 seconds',expires_at=now_at+interval '2 hours',revision=revision+1 where id=r.id returning * into r;
  else
   update fanzeno_tactical_private.rooms set guest_id=null,approval_code=null,invite_hash=null,revision=revision+1 where id=r.id returning * into r;
   if p_action='withdraw' then return jsonb_build_object('left',true); end if;
  end if;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 end if;
 if p_action='rematch' then
  -- Consent is recorded against the finished room. Never reset its board or receipts.
  if r.status<>'finished' or r.guest_id is null or r.reason is null or r.reason='cancelled' then return jsonb_build_object('error','Rematch unavailable'); end if;
  if r.rematch_id is not null then return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor)); end if;
  if r.mode='ludo-four' and not coalesce(public.can_host_game(p_user_id=>r.host_id,p_mode_slug=>'quiz-ludo'),false) then return jsonb_build_object('error','The host requires Fanzeno Pro for a Ludo rematch'); end if;
  if (p_args->>'revision')::int is distinct from r.revision or jsonb_typeof(p_args->'ready') is distinct from 'boolean' then return jsonb_build_object('error','Match changed. Refresh before choosing.'); end if;
  update fanzeno_tactical_private.rooms set host_rematch=case when seat=1 then (p_args->>'ready')::boolean else host_rematch end,
   guest_rematch=case when seat=2 then (p_args->>'ready')::boolean else guest_rematch end,revision=revision+1 where id=r.id returning * into r;
  if r.host_rematch and r.guest_rematch then
   insert into fanzeno_tactical_private.rooms(host_id,guest_id,create_key,mode,sport_id,difficulty,invite_expires,expires_at,status,board,active_seat,starting_seat,deadline)
   values(r.host_id,r.guest_id,gen_random_uuid(),r.mode,r.sport_id,r.difficulty,now_at,now_at+interval '2 hours','active',array_fill(0,array[cardinality(r.board)]),3-r.starting_seat,3-r.starting_seat,now_at+interval '60 seconds') returning id into child_id;
   update fanzeno_tactical_private.rooms set rematch_id=child_id where id=r.id returning * into r;
  end if;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 end if;
 if p_action='answer' then
  select * into receipt from fanzeno_tactical_private.receipts where room_id=r.id and reservation=(p_args->>'reservation')::uuid and actor=p_actor;
  if found then return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor),'correct',receipt.correct,'duplicate',true); end if;
 end if;
 if p_action='rotate' and r.status='lobby' and seat=1 and r.guest_id is null then
  token:=replace(gen_random_uuid()::text,'-','');
  update fanzeno_tactical_private.rooms set invite_hash=sha256(convert_to(token,'UTF8')),invite_expires=least(expires_at,now_at+interval '30 minutes'),revision=revision+1 where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor),'invite',token);
 end if;
 if p_action='leave' and r.status in ('active','lobby') then
  if r.status='lobby' and seat=2 then return jsonb_build_object('error','Withdraw the pending join request instead'); end if;
  update fanzeno_tactical_private.rooms set status='finished',finished_at=now_at,winner=case when status='lobby' then 0 else 3-seat end,reason=case when status='lobby' then 'cancelled' else 'resigned' end,invite_hash=null,approval_code=null,
   reservation=null,question_id=null,target=null,move_stride=null,prompt=null,choices=null,correct_choice=null,revision=revision+1 where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 end if;
 if r.status<>'active' or seat<>r.active_seat then return jsonb_build_object('error','Not your active turn'); end if;
 if p_action='reserve' and r.reservation is not null then
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 end if;
 if (p_args->>'revision')::int is distinct from r.revision then return jsonb_build_object('error','Match changed. Refresh the board.'); end if;
 if p_action='reserve' then
  col:=(p_args->>'target')::int; idx:=null;
  stride:=case when r.mode in ('ludo-four','snakes-race') then coalesce((p_args->>'stride')::int,6) else null end;
  if (stride is not null and stride not in (5,6)) or (stride is null and p_args?'stride') then return jsonb_build_object('error','Invalid movement choice'); end if;
  if r.mode='tic-tac-toe' and col between 0 and 8 and r.board[col+1]=0 then idx:=col+1;
  elsif r.mode='connect-four' and col between 0 and 6 then
   for row_no in reverse 5..0 loop if r.board[row_no*7+col+1]=0 then idx:=row_no*7+col+1;exit;end if;end loop;
  elsif r.mode='ludo-four' and col between 0 and 3 then
   idx:=(seat-1)*4+col+1;
   if fanzeno_tactical_private.race_move(r.board,r.mode,seat,idx,stride) is null then idx:=null; end if;
  elsif r.mode='snakes-race' and col=0 then
   idx:=seat;
   if fanzeno_tactical_private.race_move(r.board,r.mode,seat,idx,stride) is null then idx:=null; end if;
  end if;
  if idx is null then return jsonb_build_object('error','Choose a legal open target'); end if;
  -- A room never repeats a question after settlement. Reserve only verified, active,
  -- currently valid English choice questions at the exact requested sport/band.
  select q.id,q.prompt_i18n->>'en',fanzeno_tactical_private.choice_key(q.answer_rule),
    array(select x from jsonb_array_elements_text(q.answer_rule->'options') x order by random())
    into qid,qprompt,key,qoptions from public.question_bank q
    where q.sport_id=r.sport_id and q.active and q.verification_status='verified' and q.question_type='single_choice'
      and q.difficulty_percentile >= (r.difficulty-1)*0.25 and q.difficulty_percentile <= 1
      and (r.difficulty=4 or q.difficulty_percentile < r.difficulty*0.25)
      and (q.valid_from is null or q.valid_from::date<=now_at::date) and (q.valid_to is null or q.valid_to::date>=now_at::date)
      and length(trim(q.prompt_i18n->>'en')) between 12 and 500 and fanzeno_tactical_private.choice_key(q.answer_rule) is not null
      and not exists(select 1 from fanzeno_tactical_private.room_questions h where h.room_id=r.id and h.question_id=q.id)
    order by random() limit 1;
  if not found then return jsonb_build_object('error','No unused verified choice question in this sport and level. You can pass.'); end if;
  insert into fanzeno_tactical_private.room_questions(room_id,question_id) values(r.id,qid);
  update fanzeno_tactical_private.rooms set reservation=gen_random_uuid(),question_id=qid,target=idx,move_stride=stride,prompt=qprompt,choices=qoptions,correct_choice=key,revision=revision+1
   where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor));
 elsif p_action in ('answer','pass') then
  if p_action='answer' then
   if r.reservation is null or (p_args->>'reservation')::uuid is distinct from r.reservation or not coalesce(p_args->>'choice'=any(r.choices),false) then return jsonb_build_object('error','Answer does not match the active reservation'); end if;
   -- Retired or edited keys cannot score; consume the turn with no placement.
   correct:=p_args->>'choice'=r.correct_choice and exists(select 1 from public.question_bank q where q.id=r.question_id and q.active and q.verification_status='verified'
    and fanzeno_tactical_private.choice_key(q.answer_rule)=r.correct_choice and q.prompt_i18n->>'en'=r.prompt
    and q.sport_id=r.sport_id and q.question_type='single_choice' and (q.answer_rule->'options') @> to_jsonb(r.choices) and to_jsonb(r.choices) @> (q.answer_rule->'options')
    and (q.valid_from is null or q.valid_from::date<=now_at::date) and (q.valid_to is null or q.valid_to::date>=now_at::date));
   insert into fanzeno_tactical_private.receipts(room_id,turn_no,reservation,actor,correct) values(r.id,r.turn_no,r.reservation,p_actor,correct);
   if correct then
    if r.mode in ('ludo-four','snakes-race') then
     race_board:=fanzeno_tactical_private.race_move(r.board,r.mode,seat,r.target,r.move_stride);
     if race_board is null then raise exception 'Invalid reserved race move'; end if;
     r.board:=race_board;
    else r.board[r.target]:=seat;
    end if;
   end if;
  else
   correct:=false;
   if r.reservation is not null then insert into fanzeno_tactical_private.receipts(room_id,turn_no,reservation,actor,correct) values(r.id,r.turn_no,r.reservation,p_actor,false); end if;
  end if;
  won:=fanzeno_tactical_private.game_winner(r.board,r.mode);
  full_board:=r.mode in ('connect-four','tic-tac-toe') and not (0=any(r.board));
  update fanzeno_tactical_private.rooms set board=r.board,active_seat=3-seat,revision=revision+1,turn_no=turn_no+1,deadline=now_at+interval '60 seconds',
   status=case when won>0 or full_board or r.turn_no>=120 then 'finished' else 'active' end,
   finished_at=case when won>0 or full_board or r.turn_no>=120 then now_at else null end,
   winner=case when won>0 then won when full_board or r.turn_no>=120 then 0 else null end,
   reason=case when won>0 then case when r.mode in ('ludo-four','snakes-race') then 'race_finish' else 'line' end when full_board then 'board_full' when r.turn_no>=120 then 'turn_limit' else null end,
   reservation=null,question_id=null,target=null,move_stride=null,prompt=null,choices=null,correct_choice=null where id=r.id returning * into r;
  return jsonb_build_object('room',fanzeno_tactical_private.snapshot(r,p_actor),'correct',correct,'duplicate',false);
 end if;
 return jsonb_build_object('error','Unsupported room action');
end $$;

revoke execute on all functions in schema fanzeno_tactical_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_tactical_private to service_role;
revoke execute on function public.fz_private_tactical_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_tactical_action(uuid,text,jsonb) to service_role;
