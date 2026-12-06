-- Run with psql against an empty disposable database.
\set ON_ERROR_STOP on
begin;
create role authenticated;
create role anon;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select '00000000-0000-4000-8000-000000000001'::uuid $$;
create type game_status as enum ('active','completed','abandoned');
create table games(id uuid primary key default gen_random_uuid(), grid_id uuid, player_one uuid, mode text, room_id uuid, score smallint default 0, points integer default 0, status game_status default 'active', started_at timestamptz default now(), completed_at timestamptz);
create table game_moves(game_id uuid, player_id uuid, cell_index smallint, guess text, athlete_id uuid, accepted boolean, difficulty_points integer, rarity_bonus integer);
create table grids(id uuid primary key, difficulty smallint, sport_id uuid);
create table scoring_rules(mode_slug text, difficulty smallint, active boolean, base_points integer, multiplier integer, rarity_bonus_max integer);
create table grid_answers(grid_id uuid, cell_index smallint, athlete_id uuid, rarity_score numeric);
create table grid_exposures(profile_id uuid, grid_id uuid, completed_at timestamptz, score integer);
create table player_ratings(user_id uuid, sport_id uuid, season text default 'S1', played integer, best_score integer, rating integer, streak integer, updated_at timestamptz, unique(user_id,sport_id,season));
create function fz_check_answer(uuid, smallint, text) returns table(accepted boolean, athlete_id uuid, athlete_name text)
language sql as $$ select $3 = 'correct', null::uuid, $3 $$;
\ir ../../supabase/migrations/20261129130000_close_saved_grid_attempts.sql
do $$
declare
  puzzle uuid := gen_random_uuid();
  cell integer;
begin
  insert into grids values(puzzle, 2, gen_random_uuid());
  perform fz_play_move(puzzle, 0::smallint, 'wrong');
  begin
    perform fz_play_move(puzzle, 0::smallint, 'correct');
    raise exception 'Duplicate answer was allowed';
  exception when raise_exception then
    if sqlerrm <> 'This square already has a saved answer.' then raise; end if;
  end;
  for cell in 1..8 loop
    perform fz_play_move(puzzle, cell::smallint, 'correct');
  end loop;
  begin
    perform fz_play_move(puzzle, 0::smallint, 'wrong');
    raise exception 'Closed grid accepted a move';
  exception when raise_exception then
    if sqlerrm <> 'This grid is closed. Your saved result is available.' then raise; end if;
  end;
  assert (select count(*) from game_moves) = 9;
  assert (select status = 'completed' and score = 8 and points = 800 from games);
  assert (select played = 1 and streak = 1 and best_score = 8 from player_ratings);
end $$;
rollback;
