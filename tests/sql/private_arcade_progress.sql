-- Run with psql against an empty disposable database, never production.
\set ON_ERROR_STOP on
begin;
create role authenticated;
create role anon;
create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.user_id', true), '')::uuid
$$;
grant usage on schema auth to authenticated, anon;
create table public.player_arcade_progress(user_id uuid primary key, xp bigint not null default 0);
grant select on public.player_arcade_progress to authenticated;
grant all on public.player_arcade_progress to service_role;
alter table public.player_arcade_progress enable row level security;
create policy "arcade ranks readable by signed-in users" on public.player_arcade_progress
  for select to authenticated using ((select auth.uid()) is not null);
insert into public.player_arcade_progress(user_id, xp) values
  ('00000000-0000-4000-8000-000000000001', 100),
  ('00000000-0000-4000-8000-000000000002', 200);
\ir ../../drizzle/migrations/0005_private_arcade_progress_reads.sql
set local role authenticated;
set local request.user_id = '00000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select count(*) from public.player_arcade_progress) = 1, 'Only the owner row is readable';
  assert (select xp from public.player_arcade_progress) = 100, 'Own progress remains readable';
  assert not exists (select 1 from public.player_arcade_progress where user_id = '00000000-0000-4000-8000-000000000002'), 'Other progress is private';
end $$;
set local request.user_id = '00000000-0000-4000-8000-000000000002';
do $$ begin
  assert (select count(*) from public.player_arcade_progress) = 1;
  assert (select xp from public.player_arcade_progress) = 200;
end $$;
set local request.user_id = '';
do $$ begin
  assert not exists (select 1 from public.player_arcade_progress), 'No identity grants no rows';
  assert not has_table_privilege('anon', 'public.player_arcade_progress', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.player_arcade_progress', 'UPDATE');
end $$;
set local role service_role;
do $$ begin
  assert (select count(*) from public.player_arcade_progress) = 2, 'Trusted scoring retains access';
end $$;
rollback;