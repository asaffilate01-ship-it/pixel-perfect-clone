create or replace function public.fz_play_move(p_grid uuid, p_cell smallint, p_guess text, p_room uuid default null, p_mode text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid(); v_game uuid; v_res record; v_score smallint; v_sport uuid; v_mode text;
  v_status public.game_status; v_diff smallint; v_rule record; v_pts int := 0; v_rarity int := 0; v_points int := 0; v_rarity_score numeric;
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 8 then raise exception 'invalid cell'; end if;
  v_mode := case when p_room is not null then 'room' when p_mode in ('daily','endless','solo') then p_mode else 'daily' end;

  -- Serialize first moves as well as writes to an existing attempt.
  perform pg_advisory_xact_lock(hashtextextended(concat_ws('/', v_user, p_grid, v_mode, p_room), 0));
  select id, score, points, status into v_game, v_score, v_points, v_status from public.games
   where grid_id = p_grid and player_one = v_user and mode = v_mode
     and (p_room is null or room_id = p_room)
   order by started_at, id limit 1 for update;
  if v_game is null then
    insert into public.games(grid_id, room_id, mode, player_one)
    values (p_grid, p_room, v_mode, v_user) returning id, score, points into v_game, v_score, v_points;
  end if;

  if v_status in ('completed', 'abandoned') then
    raise exception 'This grid is closed. Your saved result is available.';
  end if;
  if exists (select 1 from public.game_moves where game_id = v_game and cell_index = p_cell) then
    raise exception 'This square already has a saved answer.';
  end if;

  select * into v_res from public.fz_check_answer(p_grid, p_cell, p_guess);
  select difficulty, sport_id into v_diff, v_sport from public.grids where id = p_grid;
  select * into v_rule from public.scoring_rules
    where mode_slug = case when v_mode = 'room' then 'grid-battle' else 'daily-9' end and difficulty = coalesce(v_diff, 3) and active limit 1;

  if v_res.accepted then
    v_pts := coalesce(round(v_rule.base_points * v_rule.multiplier)::int, 100);
    select rarity_score into v_rarity_score from public.grid_answers where grid_id = p_grid and cell_index = p_cell and athlete_id = v_res.athlete_id;
    v_rarity := coalesce(round(coalesce(v_rule.rarity_bonus_max, 0) * least(greatest(coalesce(v_rarity_score, 0), 0), 100) / 100.0)::int, 0);
  end if;

  insert into public.game_moves(game_id, player_id, cell_index, guess, athlete_id, accepted, difficulty_points, rarity_bonus)
  values (v_game, v_user, p_cell, btrim(p_guess), v_res.athlete_id, v_res.accepted, v_pts, v_rarity);

  if v_res.accepted then
    update public.games set score = score + 1, points = points + v_pts + v_rarity where id = v_game returning score, points into v_score, v_points;
  end if;

  if v_score >= 9 or (select count(*) from public.game_moves where game_id = v_game) >= 9 then
    update public.games set status = 'completed', completed_at = coalesce(completed_at, now()) where id = v_game;
    update public.grid_exposures set completed_at = now(), score = v_points where profile_id = v_user and grid_id = p_grid;
    insert into public.player_ratings(user_id, sport_id, played, best_score, rating, streak)
    values (v_user, v_sport, 1, v_score, 1500 + v_score * 20, 1)
    on conflict (user_id, sport_id, season) do update
      set played = public.player_ratings.played + 1,
          best_score = greatest(public.player_ratings.best_score, v_score),
          rating = public.player_ratings.rating + (v_score - 5) * 8,
          streak = public.player_ratings.streak + 1,
          updated_at = now();
  end if;

  return jsonb_build_object(
    'accepted', v_res.accepted,
    'athlete_name', v_res.athlete_name,
    'score', v_score,
    'points', v_points,
    'move_points', v_pts + v_rarity,
    'game_id', v_game
  );
end $$;
revoke all on function public.fz_play_move(uuid, smallint, text, uuid, text) from public, anon;
grant execute on function public.fz_play_move(uuid, smallint, text, uuid, text) to authenticated;