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
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_clubs_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_clubs_private.members','SELECT');
 assert not has_table_privilege('authenticated','fanzeno_clubs_private.invitations','SELECT');
 assert not has_function_privilege('authenticated','public.fz_private_club_action(uuid,text,jsonb)','EXECUTE');
end $$;
set local role service_role;
do $club$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';d uuid:='00000000-0000-4000-8000-000000000004';
 cid uuid;bc uuid;cc uuid;dc uuid;iid uuid;bid uuid;req uuid:=gen_random_uuid();invite_req uuid:=gen_random_uuid();
 x jsonb;v jsonb;rev int;i int;
begin
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 values(a,b,a,'connected','Red Fan','Blue Fan','group','snakes-race',1,2,clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '7 days') returning id into bc;
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 values(a,c,a,'connected','Red Fan','Gold Fan','group','snakes-race',1,2,clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '7 days') returning id into cc;
 insert into fanzeno_social_private.connections(account_a,account_b,requester,state,label_a,label_b,source_kind,source_mode,seat_a,seat_b,played_at,requested_at,updated_at,expires_at)
 values(a,d,a,'pending','Red Fan',null,'group','snakes-race',1,2,clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '7 days') returning id into dc;
 assert public.fz_private_club_action(a,'create',jsonb_build_object('name','<bad>','nickname','Red','requestId',req))?'error';
 x:=public.fz_private_club_action(a,'create',jsonb_build_object('name','Sport Friends','nickname','Red','requestId',req));v:=x->'club';cid:=(v->>'id')::uuid;
 assert cid is not null and v->>'role'='owner' and jsonb_array_length(v->'members')=1;
 assert v->'members'->0->>'nickname'='Red' and v->'members'->0->>'you'='true';
 assert not(v?'owner') and not((v->'members'->0)?'actor');
 x:=public.fz_private_club_action(a,'create',jsonb_build_object('name','Sport Friends','nickname','Red','requestId',req));
 assert x->>'duplicate'='true' and (x->'club'->>'id')::uuid=cid;
 assert public.fz_private_club_action(d,'read',jsonb_build_object('clubId',cid))?'error';
 assert jsonb_array_length(public.fz_private_club_action(d,'list','{}')->'clubs')=0;
 assert public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',0,'connectionId',dc,'requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',0,'connectionId',bc,'requestId',invite_req));v:=x->'club';
 assert jsonb_array_length(v->'members')=1 and jsonb_array_length(v->'pending')=1;
 iid:=(v->'pending'->0->>'id')::uuid;rev:=(v->>'revision')::int;
 x:=public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',rev,'connectionId',bc,'requestId',invite_req));assert x->>'duplicate'='true';
 x:=public.fz_private_club_action(b,'list','{}');assert jsonb_array_length(x->'clubs')=0 and jsonb_array_length(x->'invitations')=1;
 assert x->'invitations'->0->>'clubName'='Sport Friends' and not((x->'invitations'->0)?'members');
 assert public.fz_private_club_action(c,'accept',jsonb_build_object('invitationId',iid,'nickname','Gold'))?'error';
 assert public.fz_private_club_action(a,'accept',jsonb_build_object('invitationId',iid,'nickname','Red'))?'error';
 x:=public.fz_private_club_action(b,'accept',jsonb_build_object('invitationId',iid,'nickname','Blue'));v:=x->'club';
 assert v->>'role'='member' and jsonb_array_length(v->'members')=2 and jsonb_array_length(v->'pending')=0;
 assert v->'members'->1->>'nickname'='Blue';bid:=(v->'members'->1->>'id')::uuid;
 x:=public.fz_private_club_action(b,'accept',jsonb_build_object('invitationId',iid,'nickname','Different'));assert x->>'duplicate'='true';
 assert (select count(*) from fanzeno_clubs_private.members where club_id=cid)=2;
 rev:=(v->>'revision')::int;
 assert public.fz_private_club_action(b,'archive',jsonb_build_object('clubId',cid,'revision',rev))?'error';
 assert public.fz_private_club_action(b,'remove',jsonb_build_object('clubId',cid,'revision',rev,'memberId',bid))?'error';
 assert public.fz_private_club_action(b,'rename_club',jsonb_build_object('clubId',cid,'revision',rev,'name','Hijack'))?'error';
 assert public.fz_private_club_action(a,'rename_club',jsonb_build_object('clubId',cid,'revision',rev-1,'name','Stale'))?'error';
 x:=public.fz_private_club_action(b,'rename_self',jsonb_build_object('clubId',cid,'revision',rev,'nickname','Blue Captain'));v:=x->'club';
 assert v->'members'->1->>'nickname'='Blue Captain';
 x:=public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'connectionId',cc,'requestId',gen_random_uuid()));v:=x->'club';iid:=(v->'pending'->0->>'id')::uuid;
 assert jsonb_array_length(v->'pending')=1;
 x:=public.fz_private_club_action(b,'read',jsonb_build_object('clubId',cid));assert jsonb_array_length(x->'club'->'pending')=0;
 x:=public.fz_private_social_action(c,'block',jsonb_build_object('connectionId',cc,'revision',0));assert x->'connection'->>'status'='blocked';
 assert public.fz_private_club_action(c,'accept',jsonb_build_object('invitationId',iid,'nickname','Gold'))?'error';
 assert jsonb_array_length(public.fz_private_club_action(c,'list','{}')->'invitations')=0;
 x:=public.fz_private_club_action(a,'revoke',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'invitationId',iid));v:=x->'club';
 assert public.fz_private_club_action(c,'accept',jsonb_build_object('invitationId',iid,'nickname','Gold'))?'error';
 x:=public.fz_private_club_action(a,'remove',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'memberId',bid));v:=x->'club';
 assert jsonb_array_length(v->'members')=1;
 assert public.fz_private_club_action(b,'read',jsonb_build_object('clubId',cid))?'error';
 x:=public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'connectionId',bc,'requestId',gen_random_uuid()));v:=x->'club';iid:=(v->'pending'->0->>'id')::uuid;
 x:=public.fz_private_club_action(b,'decline',jsonb_build_object('invitationId',iid));assert x->>'removed'='true';
 assert public.fz_private_club_action(b,'accept',jsonb_build_object('invitationId',iid,'nickname','Blue'))?'error';
 x:=public.fz_private_club_action(a,'read',jsonb_build_object('clubId',cid));v:=x->'club';
 x:=public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'connectionId',bc,'requestId',gen_random_uuid()));v:=x->'club';iid:=(v->'pending'->0->>'id')::uuid;
 update fanzeno_clubs_private.invitations set expires_at=clock_timestamp()-interval '1 second' where id=iid;
 assert public.fz_private_club_action(b,'accept',jsonb_build_object('invitationId',iid,'nickname','Blue'))?'error';
 -- Full roster cannot admit another member or issue a reservation.
 insert into fanzeno_clubs_private.members(club_id,actor,nickname,joined_at)
 select cid,('90000000-0000-4000-8000-'||lpad(s.i::text,12,'0'))::uuid,'Member '||s.i,clock_timestamp() from generate_series(1,15) s(i);
 assert public.fz_private_club_action(a,'invite',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int,'connectionId',bc,'requestId',gen_random_uuid()))?'error';
 x:=public.fz_private_club_action(a,'archive',jsonb_build_object('clubId',cid,'revision',(v->>'revision')::int));assert x->>'removed'='true';
 assert jsonb_array_length(public.fz_private_club_action(a,'list','{}')->'clubs')=0;
 assert public.fz_private_club_action(a,'read',jsonb_build_object('clubId',cid))?'error';
end $club$;
rollback;
