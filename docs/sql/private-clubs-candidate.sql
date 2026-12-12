-- REVIEW CANDIDATE ONLY. Install after private-social-connections-candidate.sql.
-- Clubs have no public discovery, public roster, chat or ranked awards.
create schema fanzeno_clubs_private;
revoke all on schema fanzeno_clubs_private from public,anon,authenticated;
grant usage on schema fanzeno_clubs_private to service_role;
create table fanzeno_clubs_private.clubs(
 id uuid primary key default gen_random_uuid(),owner uuid not null,request_id uuid not null,
 name text not null check(char_length(name) between 1 and 40),
 state text not null default 'active' check(state in ('active','archived')),
 revision int not null default 0,created_at timestamptz not null,updated_at timestamptz not null,
 unique(owner,request_id)
);
create table fanzeno_clubs_private.members(
 id uuid primary key default gen_random_uuid(),club_id uuid not null references fanzeno_clubs_private.clubs(id) on delete cascade,
 actor uuid not null,nickname text not null check(char_length(nickname) between 1 and 24),joined_at timestamptz not null,
 unique(club_id,actor)
);
create table fanzeno_clubs_private.invitations(
 id uuid primary key default gen_random_uuid(),club_id uuid not null references fanzeno_clubs_private.clubs(id) on delete cascade,
 connection_id uuid not null references fanzeno_social_private.connections(id) on delete cascade,
 recipient uuid not null,request_id uuid not null,
 state text not null default 'pending' check(state in ('pending','accepted','closed')),
 created_at timestamptz not null,expires_at timestamptz not null,
 unique(club_id,request_id)
);
create index club_member_actor on fanzeno_clubs_private.members(actor,club_id);
create index club_invite_recipient on fanzeno_clubs_private.invitations(recipient,expires_at);
create index club_invite_club on fanzeno_clubs_private.invitations(club_id,created_at);
alter table fanzeno_clubs_private.clubs enable row level security;
alter table fanzeno_clubs_private.members enable row level security;
alter table fanzeno_clubs_private.invitations enable row level security;
revoke all on all tables in schema fanzeno_clubs_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema fanzeno_clubs_private to service_role;
create function fanzeno_clubs_private.view_club(c fanzeno_clubs_private.clubs,who uuid,at_time timestamptz)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select case when c.state<>'active' or not exists(select 1 from fanzeno_clubs_private.members m where m.club_id=c.id and m.actor=who) then null
 else jsonb_build_object('id',c.id,'name',c.name,'revision',c.revision,'role',case when c.owner=who then 'owner' else 'member' end,
 'members',(select jsonb_agg(jsonb_build_object('id',m.id,'nickname',m.nickname,'role',case when m.actor=c.owner then 'owner' else 'member' end,'you',m.actor=who) order by (m.actor=c.owner) desc,m.joined_at,m.id) from fanzeno_clubs_private.members m where m.club_id=c.id),
 'pending',case when c.owner=who then (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'nickname',case when f.account_a=c.owner then f.label_b else f.label_a end,'expiresAt',i.expires_at) order by i.created_at,i.id),'[]'::jsonb)
  from fanzeno_clubs_private.invitations i join fanzeno_social_private.connections f on f.id=i.connection_id
  where i.club_id=c.id and i.state='pending' and i.expires_at>at_time and f.state='connected' and not f.blocked_a and not f.blocked_b and i.created_at>=f.requested_at) else '[]'::jsonb end) end
$$;
create function public.fz_private_club_action(p_actor uuid,p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare c fanzeno_clubs_private.clubs%rowtype; inv fanzeno_clubs_private.invitations%rowtype;
 f fanzeno_social_private.connections%rowtype; now_at timestamptz:=clock_timestamp(); n int; cid uuid; iid uuid; req uuid; peer uuid; label text; title_text text;
begin
 if p_actor is null then return jsonb_build_object('error','Sign in required');end if;
 insert into fanzeno_tactical_private.requests as q(actor,window_at,attempts) values(p_actor,now_at,1)
 on conflict(actor) do update set attempts=case when q.window_at<now_at-interval '1 minute' then 1 else least(1000,q.attempts+1) end,
 window_at=case when q.window_at<now_at-interval '1 minute' then now_at else q.window_at end returning attempts into n;
 if n>90 then return jsonb_build_object('error','Too many requests. Retry in a minute.');end if;
 if p_action='list' then
  return jsonb_build_object('clubs',(select coalesce(jsonb_agg(fanzeno_clubs_private.view_club(z,p_actor,now_at) order by z.updated_at desc,z.id),'[]'::jsonb)
   from fanzeno_clubs_private.clubs z join fanzeno_clubs_private.members m on m.club_id=z.id where m.actor=p_actor and z.state='active'),
   'invitations',(select coalesce(jsonb_agg(q.item order by q.at_time desc,q.iid),'[]'::jsonb) from (
    select jsonb_build_object('id',i.id,'clubName',z.name,'hostNickname',m.nickname,'expiresAt',i.expires_at) item,i.created_at at_time,i.id iid
    from fanzeno_clubs_private.invitations i join fanzeno_clubs_private.clubs z on z.id=i.club_id
     join fanzeno_clubs_private.members m on m.club_id=z.id and m.actor=z.owner
     join fanzeno_social_private.connections friend on friend.id=i.connection_id
    where i.recipient=p_actor and i.state='pending' and i.expires_at>now_at and z.state='active'
     and friend.state='connected' and not friend.blocked_a and not friend.blocked_b and i.created_at>=friend.requested_at
    order by i.created_at desc,i.id limit 50) q));
 end if;
 if p_action in ('create','accept','rename_self') then
  label:=btrim(coalesce(p_args->>'nickname',''));
  if char_length(label) not between 1 and 24 or label !~ '^[[:alnum:] _-]+$' or label !~ '[[:alnum:]]' then return jsonb_build_object('error','Choose a nickname of 1 to 24 letters, numbers, spaces, underscores or hyphens');end if;
 end if;
 if p_action in ('create','rename_club') then
  title_text:=btrim(coalesce(p_args->>'name',''));
  if char_length(title_text) not between 1 and 40 or title_text !~ '^[[:alnum:] _-]+$' or title_text !~ '[[:alnum:]]' then return jsonb_build_object('error','Choose a club name of 1 to 40 letters, numbers, spaces, underscores or hyphens');end if;
 end if;
 if p_action='create' then
  req:=(p_args->>'requestId')::uuid;
  if req is null then return jsonb_build_object('error','Invalid creation request');end if;
  select * into c from fanzeno_clubs_private.clubs z where z.owner=p_actor and z.request_id=req;
  if found then
   if c.state<>'active' then return jsonb_build_object('error','This club was archived');end if;
   return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at),'duplicate',true);
  end if;
  if (select count(*) from fanzeno_clubs_private.clubs z where z.owner=p_actor and z.state='active')>=5 or
   (select count(*) from fanzeno_clubs_private.members m join fanzeno_clubs_private.clubs z on z.id=m.club_id where m.actor=p_actor and z.state='active')>=20 then return jsonb_build_object('error','Club limit reached');end if;
  insert into fanzeno_clubs_private.clubs(owner,request_id,name,created_at,updated_at) values(p_actor,req,title_text,now_at,now_at) returning * into c;
  insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(c.id,p_actor,label,now_at);
  return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at));
 end if;
 if p_action in ('accept','decline') then
  iid:=(p_args->>'invitationId')::uuid;
  select i.club_id into cid from fanzeno_clubs_private.invitations i where i.id=iid and i.recipient=p_actor;
 else cid:=(p_args->>'clubId')::uuid;end if;
 -- Every mutation locks the club first; capacity, role and invite checks are atomic.
 select * into c from fanzeno_clubs_private.clubs z where z.id=cid and z.state='active' for update;
 if not found then return jsonb_build_object('error','Club unavailable');end if;
 now_at:=clock_timestamp();
 if p_action in ('accept','decline') then
  select * into inv from fanzeno_clubs_private.invitations i where i.id=iid and i.club_id=c.id and i.recipient=p_actor for update;
  if not found then return jsonb_build_object('error','Invitation unavailable');end if;
  if inv.state='accepted' and p_action='accept' and exists(select 1 from fanzeno_clubs_private.members m where m.club_id=c.id and m.actor=p_actor) then
   return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at),'duplicate',true);end if;
  if inv.state<>'pending' or inv.expires_at<=now_at then return jsonb_build_object('error','Invitation unavailable');end if;
  if p_action='decline' then
   update fanzeno_clubs_private.invitations set state='closed' where id=inv.id;
   update fanzeno_clubs_private.clubs set revision=revision+1,updated_at=now_at where id=c.id;
   return jsonb_build_object('removed',true);
  end if;
  select * into f from fanzeno_social_private.connections x where x.id=inv.connection_id and c.owner in (x.account_a,x.account_b) and p_actor in (x.account_a,x.account_b) for update;
  if not found or f.state<>'connected' or f.blocked_a or f.blocked_b or inv.created_at<f.requested_at then return jsonb_build_object('error','Invitation unavailable');end if;
  now_at:=clock_timestamp();
  if inv.expires_at<=now_at then return jsonb_build_object('error','Invitation expired');end if;
  if (select count(*) from fanzeno_clubs_private.members m where m.club_id=c.id)>=16 or
   (select count(*) from fanzeno_clubs_private.members m join fanzeno_clubs_private.clubs z on z.id=m.club_id where m.actor=p_actor and z.state='active')>=20 then return jsonb_build_object('error','Membership limit reached');end if;
  insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at) values(c.id,p_actor,label,now_at) on conflict(club_id,actor) do nothing;
  update fanzeno_clubs_private.invitations set state='accepted' where id=inv.id;
 elsif not exists(select 1 from fanzeno_clubs_private.members m where m.club_id=c.id and m.actor=p_actor) then return jsonb_build_object('error','Club unavailable');
 else
  if p_action='read' then return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at));end if;
  if (p_args->>'revision')::int is distinct from c.revision then return jsonb_build_object('error','Club changed. Refresh before retrying');end if;
  if p_action='rename_self' then update fanzeno_clubs_private.members set nickname=label where club_id=c.id and actor=p_actor;
  elsif p_action='leave' and c.owner<>p_actor then
   delete from fanzeno_clubs_private.members where club_id=c.id and actor=p_actor;
   update fanzeno_clubs_private.clubs set revision=revision+1,updated_at=now_at where id=c.id;
   return jsonb_build_object('removed',true);
  elsif c.owner<>p_actor then return jsonb_build_object('error','Owner permission required');
  elsif p_action='rename_club' then update fanzeno_clubs_private.clubs set name=title_text where id=c.id;
  elsif p_action='archive' then
   update fanzeno_clubs_private.clubs set state='archived',revision=revision+1,updated_at=now_at where id=c.id;
   update fanzeno_clubs_private.invitations set state='closed' where club_id=c.id and state='pending';
   return jsonb_build_object('removed',true);
  elsif p_action='remove' then
   delete from fanzeno_clubs_private.members m where m.id=(p_args->>'memberId')::uuid and m.club_id=c.id and m.actor<>c.owner;
   if not found then return jsonb_build_object('error','Member unavailable');end if;
  elsif p_action='revoke' then
   update fanzeno_clubs_private.invitations set state='closed' where id=(p_args->>'invitationId')::uuid and club_id=c.id and state='pending';
   if not found then return jsonb_build_object('error','Invitation unavailable');end if;
  elsif p_action='invite' then
   req:=(p_args->>'requestId')::uuid;
   if req is null then return jsonb_build_object('error','Invalid invitation request');end if;
   select * into inv from fanzeno_clubs_private.invitations i where i.club_id=c.id and i.request_id=req;
   if found then
    if inv.connection_id is distinct from (p_args->>'connectionId')::uuid then return jsonb_build_object('error','Request already used');end if;
    return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at),'duplicate',true);
   end if;
   select * into f from fanzeno_social_private.connections x where x.id=(p_args->>'connectionId')::uuid and p_actor in (x.account_a,x.account_b) for update;
   if not found or f.state<>'connected' or f.blocked_a or f.blocked_b then return jsonb_build_object('error','Accepted friendship required');end if;
   peer:=case when f.account_a=p_actor then f.account_b else f.account_a end;
   if exists(select 1 from fanzeno_clubs_private.members m where m.club_id=c.id and m.actor=peer) then return jsonb_build_object('error','Player already belongs to club');end if;
   if exists(select 1 from fanzeno_clubs_private.invitations i where i.club_id=c.id and i.recipient=peer and i.state='pending' and i.expires_at>now_at and i.created_at>=f.requested_at) then return jsonb_build_object('error','Invitation already pending');end if;
   -- Invalidated pending invites must not silently reserve seats after a block/removal.
   update fanzeno_clubs_private.invitations i set state='closed'
    where i.club_id=c.id and i.state='pending' and not exists(
     select 1 from fanzeno_social_private.connections x where x.id=i.connection_id and x.state='connected'
      and not x.blocked_a and not x.blocked_b and i.created_at>=x.requested_at);
   if (select count(*) from fanzeno_clubs_private.members m where m.club_id=c.id)+
    (select count(*) from fanzeno_clubs_private.invitations i where i.club_id=c.id and i.state='pending' and i.expires_at>now_at)>=16 then return jsonb_build_object('error','Club seats reserved or full');end if;
   if (select count(*) from fanzeno_clubs_private.invitations i join fanzeno_clubs_private.clubs z on z.id=i.club_id where z.owner=p_actor and i.created_at>now_at-interval '24 hours')>=20 then return jsonb_build_object('error','Daily invitation limit reached');end if;
   insert into fanzeno_clubs_private.invitations(club_id,connection_id,recipient,request_id,created_at,expires_at) values(c.id,f.id,peer,req,now_at,now_at+interval '7 days');
  else return jsonb_build_object('error','Club action not available');end if;
 end if;
 update fanzeno_clubs_private.clubs set revision=revision+1,updated_at=now_at where id=c.id returning * into c;
 return jsonb_build_object('club',fanzeno_clubs_private.view_club(c,p_actor,now_at));
end $$;
revoke execute on all functions in schema fanzeno_clubs_private from public,anon,authenticated;
grant execute on all functions in schema fanzeno_clubs_private to service_role;
revoke execute on function public.fz_private_club_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fz_private_club_action(uuid,text,jsonb) to service_role;
