-- REFERENCE RECEIVER ONLY: review in each receiving partner database.
-- No effect, credit, reward, ledger or public endpoint. This records acceptance once.
create schema fanzeno_receiver_private;
revoke all on schema fanzeno_receiver_private from public,anon,authenticated;
grant usage on schema fanzeno_receiver_private to service_role;
create table fanzeno_receiver_private.grants(
 tenant_id uuid not null,integration_id uuid not null,key_id text not null
  check(char_length(key_id) between 1 and 64 and key_id !~ '[^A-Za-z0-9_-]'),
 enabled boolean not null default false,revoked_at timestamptz,
 primary key(tenant_id,integration_id,key_id)
);
create table fanzeno_receiver_private.inbox(
 tenant_id uuid not null,integration_id uuid not null,event_id uuid not null,
 player_ref uuid not null,match_ref uuid not null,game text not null
 check(game in ('daily9','quiz-ludo','snakes','connect-four','tic-tac-toe')),
 outcome text not null check(outcome in ('win','loss','draw')),
 occurred_at timestamptz not null,received_at timestamptz not null,
 primary key(tenant_id,integration_id,event_id)
);
alter table fanzeno_receiver_private.grants enable row level security;
alter table fanzeno_receiver_private.inbox enable row level security;
revoke all on all tables in schema fanzeno_receiver_private from public,anon,authenticated;
grant select,insert on fanzeno_receiver_private.inbox to service_role;
grant select,insert,update on fanzeno_receiver_private.grants to service_role;

-- Call ONLY from a trusted signature-verifying server with operator-resolved key context.
-- Lock active key against revocation, deduplicate atomically, compare semantic payload.
-- A previously accepted event can be retried with another currently enabled key.
create function fanzeno_receiver_private.accept(
 p_tenant uuid,p_integration uuid,p_key text,p_event uuid,p_player uuid,p_match uuid,
 p_game text,p_outcome text,p_occurred timestamptz
) returns text language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare receipt fanzeno_receiver_private.inbox%rowtype; t timestamptz;
begin
 perform 1 from fanzeno_receiver_private.grants g
 where g.tenant_id=p_tenant and g.integration_id=p_integration and g.key_id=p_key and g.enabled and g.revoked_at is null for update;
 if not found then return 'denied';end if;
 t:=clock_timestamp();
 if p_event is null or p_player is null or p_match is null or p_occurred is null
 or p_occurred>t+interval '5 minutes' or p_occurred<t-interval '37 days'
 or p_game is null or p_game not in ('daily9','quiz-ludo','snakes','connect-four','tic-tac-toe')
 or p_outcome is null or p_outcome not in ('win','loss','draw') then return 'denied';end if;
 insert into fanzeno_receiver_private.inbox(tenant_id,integration_id,event_id,player_ref,match_ref,game,outcome,occurred_at,received_at)
 values(p_tenant,p_integration,p_event,p_player,p_match,p_game,p_outcome,p_occurred,t)
 on conflict(tenant_id,integration_id,event_id) do nothing;
 if found then return 'accepted';end if;
 select * into receipt from fanzeno_receiver_private.inbox i
 where i.tenant_id=p_tenant and i.integration_id=p_integration and i.event_id=p_event;
 if found and receipt.player_ref=p_player and receipt.match_ref=p_match and receipt.game=p_game
 and receipt.outcome=p_outcome and receipt.occurred_at=p_occurred then return 'duplicate';end if;
 return 'conflict';
end $$;
revoke execute on all functions in schema fanzeno_receiver_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_receiver_private to service_role;
