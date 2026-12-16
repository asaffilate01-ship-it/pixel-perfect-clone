-- REVIEW CANDIDATE ONLY. Install after the private league and group-room candidates.
-- Pre-provisioned partner identities; explicit sharing of ONE own settled friendly result.
-- No URL, secret, network dispatch, reward, payment or public registration in this candidate.
create schema fanzeno_connect_private;
revoke all on schema fanzeno_connect_private from public,anon,authenticated;
grant usage on schema fanzeno_connect_private to service_role;
create table fanzeno_connect_private.integrations(
 tenant_id uuid not null,integration_id uuid primary key,label text not null check(char_length(label) between 1 and 64 and char_length(btrim(label))>0 and label !~ '[[:cntrl:]]'),
 enabled boolean not null default false,result_events boolean not null default false,revoked_at timestamptz,
 unique(tenant_id,integration_id)
);
create table fanzeno_connect_private.sessions(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,integration_id uuid not null,
 actor uuid not null,player_ref uuid not null default gen_random_uuid(),expires_at timestamptz not null,revoked_at timestamptz,
 foreign key(tenant_id,integration_id) references fanzeno_connect_private.integrations(tenant_id,integration_id),
 unique(integration_id,actor),unique(integration_id,player_ref),unique(tenant_id,integration_id,id)
);
create index connect_session_actor on fanzeno_connect_private.sessions(actor);
create table fanzeno_connect_private.outbox(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,integration_id uuid not null,session_id uuid not null,
 fixture_id uuid not null references fanzeno_leagues_private.fixtures(id),match_ref uuid not null default gen_random_uuid(),
 outcome text not null check(outcome in ('win','loss')),occurred_at timestamptz not null,approved_at timestamptz not null,
 state text not null default 'queued' check(state in ('queued','leased','delivered','cancelled','dead')),
 attempts int not null default 0 check(attempts between 0 and 5),next_at timestamptz not null,
 lease_id uuid,lease_until timestamptz,authorized_at timestamptz,delivered_at timestamptz,
 foreign key(tenant_id,integration_id,session_id) references fanzeno_connect_private.sessions(tenant_id,integration_id,id),
 unique(session_id,fixture_id),unique(integration_id,match_ref),
 check((state='leased')=(lease_id is not null and lease_until is not null)),
 check((lease_id is null)=(lease_until is null)),check(authorized_at is null or state='leased'),check((state='delivered')=(delivered_at is not null))
);
create index connect_delivery_queue on fanzeno_connect_private.outbox(integration_id,state,next_at);
alter table fanzeno_connect_private.integrations enable row level security;
alter table fanzeno_connect_private.sessions enable row level security;
alter table fanzeno_connect_private.outbox enable row level security;
revoke all on all tables in schema fanzeno_connect_private from public,anon,authenticated;
grant select,insert,update on all tables in schema fanzeno_connect_private to service_role;

-- The only eligible source is a settled fixture of the caller's original membership.
-- Current membership is required; removed/rejoined accounts cannot use an old member ID.
create function fanzeno_connect_private.own_result(who uuid,fid uuid,at_time timestamptz)
returns table(outcome text,occurred_at timestamptz)
language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select case when (f.outcome='home' and p.member_id=f.home_member) or (f.outcome='away' and p.member_id=f.away_member)
 then 'win' else 'loss' end,f.settled_at
 from fanzeno_leagues_private.fixtures f
 join fanzeno_leagues_private.seasons z on z.id=f.season_id and z.state in ('active','complete') and z.format in ('single','double')
 join fanzeno_clubs_private.clubs c on c.id=z.club_id and c.state='active'
 join fanzeno_leagues_private.players p on p.season_id=z.id and p.actor=who and p.consented and p.member_id in (f.home_member,f.away_member)
 join fanzeno_clubs_private.members m on m.club_id=c.id and m.id=p.member_id and m.actor=who
 where f.id=fid and f.outcome in ('home','away') and f.room_id is not null
 and f.settled_at<=at_time and f.settled_at>at_time-interval '30 days'
$$;
create function fanzeno_connect_private.eligible(o fanzeno_connect_private.outbox,at_time timestamptz)
returns boolean language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select exists(select 1 from fanzeno_connect_private.integrations g
 join fanzeno_connect_private.sessions s on s.tenant_id=g.tenant_id and s.integration_id=g.integration_id and s.id=o.session_id
 cross join lateral fanzeno_connect_private.own_result(s.actor,o.fixture_id,at_time) r
 where g.tenant_id=o.tenant_id and g.integration_id=o.integration_id and g.enabled and g.result_events and g.revoked_at is null
 and s.revoked_at is null and s.expires_at>at_time
 and o.approved_at<=at_time and o.approved_at>at_time-interval '7 days'
 and r.outcome=o.outcome and r.occurred_at=o.occurred_at)
$$;

-- Called only by the authenticated server adapter. Actor comes from verified auth,
-- never request JSON. Listing exposes own pre-provisioned connections, not identities.
create function public.fz_connect_player_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare s fanzeno_connect_private.sessions%rowtype; g fanzeno_connect_private.integrations%rowtype;
 o fanzeno_connect_private.outbox%rowtype; result_row record; fid uuid; sid uuid; n int; at_time timestamptz:=clock_timestamp();
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required');end if;
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,at_time,1)
 on conflict(actor) do update set attempts=case when q.window_at<at_time-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<at_time-interval '1 minute' then at_time else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.');end if;
 fid:=(p_args->>'fixtureId')::uuid;
 if p_action='list' then
  return jsonb_build_object('connections',coalesce((select jsonb_agg(item order by item->>'label',item->>'id') from (
   select jsonb_build_object('id',ss.id,'label',gg.label,'available',gg.enabled and gg.result_events and gg.revoked_at is null and ss.revoked_at is null and ss.expires_at>at_time,
    'revoked',ss.revoked_at is not null,'eventState',oo.state) item
   from fanzeno_connect_private.sessions ss join fanzeno_connect_private.integrations gg on gg.tenant_id=ss.tenant_id and gg.integration_id=ss.integration_id
   left join fanzeno_connect_private.outbox oo on oo.session_id=ss.id and oo.fixture_id=fid
   where ss.actor=p_actor order by (ss.revoked_at is null) desc,gg.label,ss.id limit 20
  ) rows),'[]'::jsonb));
 end if;
 sid:=(p_args->>'sessionId')::uuid;
 select * into s from fanzeno_connect_private.sessions ss where ss.id=sid and ss.actor=p_actor;
 if not found then return jsonb_build_object('error','Connection unavailable');end if;
 -- Every queue/claim/revoke operation locks the same integration first.
 select * into g from fanzeno_connect_private.integrations gg where gg.tenant_id=s.tenant_id and gg.integration_id=s.integration_id for update;
 if not found then return jsonb_build_object('error','Connection unavailable');end if;
 select * into s from fanzeno_connect_private.sessions ss where ss.id=sid and ss.actor=p_actor for update;
 if not found then return jsonb_build_object('error','Connection unavailable');end if;
 at_time:=clock_timestamp();
 if p_action='revoke' then
  update fanzeno_connect_private.sessions set revoked_at=coalesce(revoked_at,at_time) where id=s.id;
  update fanzeno_connect_private.outbox set state='cancelled',lease_id=null,lease_until=null,authorized_at=null
   where session_id=s.id and state in ('queued','leased');
  return jsonb_build_object('revoked',true);
 end if;
 if p_action is distinct from 'share' or fid is null or not g.enabled or not g.result_events or g.revoked_at is not null or s.revoked_at is not null or s.expires_at<=at_time
 then return jsonb_build_object('error','Connection unavailable');end if;
 select * into result_row from fanzeno_connect_private.own_result(p_actor,fid,at_time);
 if not found then return jsonb_build_object('error','No eligible confirmed result');end if;
 select * into o from fanzeno_connect_private.outbox ob where ob.session_id=s.id and ob.fixture_id=fid;
 if found then return jsonb_build_object('eventState',o.state,'duplicate',true);end if;
 if (select count(*) from fanzeno_connect_private.outbox ob where ob.session_id=s.id and ob.approved_at>at_time-interval '24 hours')>=20
 or (select count(*) from fanzeno_connect_private.outbox ob where ob.session_id=s.id and ob.state in ('queued','leased'))>=100
 then return jsonb_build_object('error','Result queue limit reached');end if;
 insert into fanzeno_connect_private.outbox(tenant_id,integration_id,session_id,fixture_id,outcome,occurred_at,approved_at,next_at)
 values(s.tenant_id,s.integration_id,s.id,fid,result_row.outcome,result_row.occurred_at,at_time,at_time) returning * into o;
 return jsonb_build_object('eventState',o.state,'duplicate',false);
end $$;

-- Worker-only functions, not Data API endpoints. A claim returns a lease, NOT a payload.
-- No worker or outbound network call is installed. Expired leases recover with bounded attempts.
create function fanzeno_connect_private.claim(p_tenant uuid,p_integration uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare g fanzeno_connect_private.integrations%rowtype; o fanzeno_connect_private.outbox%rowtype; at_time timestamptz; i int;
begin
 select * into g from fanzeno_connect_private.integrations gg where gg.tenant_id=p_tenant and gg.integration_id=p_integration for update;
 if not found then return null;end if;
 at_time:=clock_timestamp();
 for i in 1..20 loop
  select * into o from fanzeno_connect_private.outbox ob
   where ob.tenant_id=p_tenant and ob.integration_id=p_integration and
   ((ob.state='queued' and ob.next_at<=at_time) or (ob.state='leased' and ob.lease_until<=at_time))
   order by ob.next_at,ob.id limit 1 for update;
  if not found then return null;end if;
  if not fanzeno_connect_private.eligible(o,at_time) then
   update fanzeno_connect_private.outbox set state='cancelled',lease_id=null,lease_until=null,authorized_at=null where id=o.id;
  elsif o.attempts>=5 then
   update fanzeno_connect_private.outbox set state='dead',lease_id=null,lease_until=null,authorized_at=null where id=o.id;
  else
   update fanzeno_connect_private.outbox set state='leased',attempts=attempts+1,lease_id=gen_random_uuid(),lease_until=at_time+interval '60 seconds',authorized_at=null where id=o.id returning * into o;
   return jsonb_build_object('id',o.id,'leaseId',o.lease_id,'attempt',o.attempts,'leaseUntil',to_char(o.lease_until at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  end if;
 end loop;
 return null;
end $$;

-- Re-check all authorisation immediately before signing/sending. Revocation cannot recall
-- an already transmitted HTTP request. The future worker must check before every attempt.
create function fanzeno_connect_private.authorize(p_tenant uuid,p_integration uuid,p_id uuid,p_lease uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare o fanzeno_connect_private.outbox%rowtype; s fanzeno_connect_private.sessions%rowtype; at_time timestamptz;
begin
 perform 1 from fanzeno_connect_private.integrations g where g.tenant_id=p_tenant and g.integration_id=p_integration for update;
 if not found then return null;end if;
 select * into o from fanzeno_connect_private.outbox ob where ob.tenant_id=p_tenant and ob.integration_id=p_integration and ob.id=p_id and ob.state='leased' and ob.lease_id=p_lease for update;
 if not found then return null;end if;
 at_time:=clock_timestamp();
 if o.lease_until<=at_time then return null;end if;
 if not fanzeno_connect_private.eligible(o,at_time) then
  update fanzeno_connect_private.outbox set state='cancelled',lease_id=null,lease_until=null,authorized_at=null where id=o.id;
  return null;
 end if;
 update fanzeno_connect_private.outbox set authorized_at=at_time where id=o.id;
 select * into s from fanzeno_connect_private.sessions ss where ss.id=o.session_id;
 return jsonb_build_object('version',1,'type','game.result.finalized','id',o.integration_id::text||':'||o.id::text,
  'tenantId',o.tenant_id,'integrationId',o.integration_id,'occurredAt',to_char(o.occurred_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'data',jsonb_build_object('playerRef',s.player_ref,'matchRef',o.match_ref,'game','snakes','outcome',o.outcome));
end $$;

-- Only a trusted worker may acknowledge a lease. A stale acknowledgement is rejected.
-- Ambiguous/failed delivery retries with the SAME event ID; receiver deduplication is mandatory.
create function fanzeno_connect_private.finish(p_tenant uuid,p_integration uuid,p_id uuid,p_lease uuid,p_success boolean)
returns boolean language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare o fanzeno_connect_private.outbox%rowtype; at_time timestamptz;
begin
 if p_success is null then return false;end if;
 perform 1 from fanzeno_connect_private.integrations g where g.tenant_id=p_tenant and g.integration_id=p_integration for update;
 if not found then return false;end if;
 select * into o from fanzeno_connect_private.outbox ob where ob.tenant_id=p_tenant and ob.integration_id=p_integration and ob.id=p_id and ob.state='leased' and ob.lease_id=p_lease for update;
 if not found then return false;end if;
 at_time:=clock_timestamp();
 if o.lease_until<=at_time then return false;end if;
 if p_success and o.authorized_at is null then return false;end if;
 if p_success then
  update fanzeno_connect_private.outbox set state='delivered',lease_id=null,lease_until=null,authorized_at=null,delivered_at=at_time where id=o.id;
 elsif not fanzeno_connect_private.eligible(o,at_time) then
  update fanzeno_connect_private.outbox set state='cancelled',lease_id=null,lease_until=null,authorized_at=null where id=o.id;
 else
  update fanzeno_connect_private.outbox set state=case when attempts>=5 then 'dead' else 'queued' end,
   next_at=at_time+make_interval(secs=>30*power(2,attempts-1)::int),lease_id=null,lease_until=null,authorized_at=null where id=o.id;
 end if;
 return true;
end $$;

revoke execute on all functions in schema fanzeno_connect_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_connect_private to service_role;
revoke execute on function public.fz_connect_player_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_connect_player_action(uuid,text,jsonb) to service_role;
