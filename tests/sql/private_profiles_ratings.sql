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
create table public.user_roles(user_id uuid, role text);
create function public.has_staff_role() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid())
$$;
create table public.sports(id uuid primary key, name text, enabled boolean default true);
create table public.profiles(id uuid primary key, display_name text, country_code text);
create table public.player_ratings(user_id uuid, sport_id uuid, season text, rating integer, played integer, best_score smallint, streak integer);
create table public.monthly_competition_scores(competition_id uuid, user_id uuid, verified_points bigint, verified_wins integer, tie_break_ms bigint, integrity_status text);
create table public.honours(id uuid);
create table public.olympic_events(id uuid);
create table public.olympic_games(id uuid);
create table public.data_coverage(id uuid);
create table public.athlete_aliases(id uuid);
create table public.question_scope_links(id uuid);
grant select on public.profiles, public.player_ratings to authenticated;
grant select on public.honours, public.olympic_events, public.olympic_games, public.data_coverage, public.athlete_aliases, public.question_scope_links to anon, authenticated;
alter table public.profiles enable row level security;
alter table public.player_ratings enable row level security;
alter table public.honours enable row level security;
alter table public.olympic_events enable row level security;
alter table public.olympic_games enable row level security;
alter table public.data_coverage enable row level security;
alter table public.athlete_aliases enable row level security;
alter table public.question_scope_links enable row level security;
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using ((select auth.uid()) is not null);
create policy "ratings readable by signed-in users" on public.player_ratings for select to authenticated using ((select auth.uid()) is not null);
create policy "honours read" on public.honours for select using (true);
create policy "olympic events read" on public.olympic_events for select using (true);
create policy "olympic games read" on public.olympic_games for select using (true);
create policy "coverage read" on public.data_coverage for select using (true);
create policy "aliases read" on public.athlete_aliases for select using (true);
create policy "scope links read" on public.question_scope_links for select using (true);
create policy "staff honours" on public.honours for all to authenticated using (public.has_staff_role());
insert into public.sports values ('00000000-0000-4000-8000-0000000000a1', 'Football', true);
insert into public.profiles values
  ('00000000-0000-4000-8000-000000000001', 'Ada', 'GB'),
  ('00000000-0000-4000-8000-000000000002', 'Ben', 'FR'),
  ('00000000-0000-4000-8000-000000000003', 'Staff', 'GB');
insert into public.user_roles values ('00000000-0000-4000-8000-000000000003', 'moderator');
insert into public.player_ratings values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', 'S1', 1500, 4, 9, 2),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000a1', 'S1', 1700, 6, 9, 3);
insert into public.monthly_competition_scores values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000002', 50, 3, 1000, 'verified'),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001', 40, 2, 1000, 'pending');
insert into public.honours values (gen_random_uuid());
insert into public.athlete_aliases values (gen_random_uuid());
\ir ../../drizzle/migrations/0006_private_profiles_ratings_reference_reads.sql
set local role authenticated;
set local request.user_id = '00000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'Only the own profile is readable';
  assert (select display_name from public.profiles) = 'Ada';
  assert (select count(*) from public.player_ratings) = 1, 'Only own ratings are readable';
  assert (select rating from public.player_ratings) = 1500;
  assert not exists (select 1 from public.honours), 'Reference data is not readable by players';
  assert not exists (select 1 from public.athlete_aliases);
  -- Leaderboards still show every ranked player, names and scores only.
  assert (select count(*) from public.fz_leaderboard_page('S1', null, 0, 26)) = 2;
  assert (select display_name from public.fz_leaderboard_page('S1', null, 0, 1)) = 'Ben';
  assert (select count(*) from public.fz_leaderboard_page('S1', null, 1, 26)) = 1;
  assert public.fz_rating_higher_count('S1', 1500, null) = 1;
  assert public.fz_rating_higher_count('S1', 1700, '00000000-0000-4000-8000-0000000000a1') = 0;
  assert (select count(*) from public.fz_monthly_standing_names('00000000-0000-4000-8000-0000000000c1')) = 1, 'Only verified standings expose a name';
  assert (select display_name from public.fz_monthly_standing_names('00000000-0000-4000-8000-0000000000c1')) = 'Ben';
end $$;
set local request.user_id = '00000000-0000-4000-8000-000000000003';
do $$ begin
  assert (select count(*) from public.profiles) = 3, 'Staff can look players up';
  assert (select count(*) from public.player_ratings) = 0, 'Staff have no ratings of their own to read';
  assert (select count(*) from public.honours) = 1, 'Staff keep reference access';
end $$;
set local request.user_id = '';
do $$ begin
  assert not exists (select 1 from public.profiles), 'No identity grants no rows';
  assert not exists (select 1 from public.player_ratings);
  assert not exists (select 1 from public.fz_leaderboard_page('S1', null, 0, 26));
  assert public.fz_rating_higher_count('S1', 0, null) is null;
  assert not exists (select 1 from public.fz_monthly_standing_names('00000000-0000-4000-8000-0000000000c1'));
  assert not has_table_privilege('anon', 'public.honours', 'SELECT');
  assert not has_table_privilege('anon', 'public.question_scope_links', 'SELECT');
  assert not has_function_privilege('anon', 'public.fz_leaderboard_page(text, uuid, integer, integer)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.fz_monthly_standing_names(uuid)', 'EXECUTE');
end $$;
rollback;
