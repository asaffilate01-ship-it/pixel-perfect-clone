-- Reference tables: nothing in the app reads these directly; staff keep access through their existing staff policies.
DROP POLICY IF EXISTS "honours read" ON public.honours;
DROP POLICY IF EXISTS "olympic events read" ON public.olympic_events;
DROP POLICY IF EXISTS "olympic games read" ON public.olympic_games;
DROP POLICY IF EXISTS "coverage read" ON public.data_coverage;
DROP POLICY IF EXISTS "aliases read" ON public.athlete_aliases;
DROP POLICY IF EXISTS "scope links read" ON public.question_scope_links;
REVOKE SELECT ON public.honours, public.olympic_events, public.olympic_games, public.data_coverage, public.athlete_aliases, public.question_scope_links FROM anon;

-- Ratings: owner-only rows.
DROP POLICY IF EXISTS "ratings readable by signed-in users" ON public.player_ratings;
CREATE POLICY "players read own ratings" ON public.player_ratings
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Profiles: owner, plus staff for support lookups.
DROP POLICY IF EXISTS "profiles readable by signed-in users" ON public.profiles;
CREATE POLICY "players and staff read profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.has_staff_role()));

-- Leaderboard page: only display name and ranking fields leave the database.
CREATE OR REPLACE FUNCTION public.fz_leaderboard_page(p_season text, p_sport_id uuid, p_offset integer, p_limit integer)
RETURNS TABLE(user_id uuid, sport_id uuid, sport_name text, display_name text, rating integer, played integer, best_score smallint, streak integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.user_id, r.sport_id, s.name, p.display_name, r.rating, r.played, r.best_score, r.streak
  FROM public.player_ratings r
  JOIN public.sports s ON s.id = r.sport_id AND s.enabled
  LEFT JOIN public.profiles p ON p.id = r.user_id
  WHERE auth.uid() IS NOT NULL
    AND r.season = p_season
    AND (p_sport_id IS NULL OR r.sport_id = p_sport_id)
  ORDER BY r.rating DESC, r.user_id ASC, r.sport_id ASC
  OFFSET LEAST(GREATEST(COALESCE(p_offset, 0), 0), 5000)
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 26), 1), 101)
$$;

-- Number of ratings strictly above a value, for shared rank positions.
CREATE OR REPLACE FUNCTION public.fz_rating_higher_count(p_season text, p_rating integer, p_sport_id uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE (
    SELECT count(*)::integer
    FROM public.player_ratings r
    JOIN public.sports s ON s.id = r.sport_id AND s.enabled
    WHERE r.season = p_season
      AND r.rating > p_rating
      AND (p_sport_id IS NULL OR r.sport_id = p_sport_id)
  ) END
$$;

-- Display names for the verified monthly standings only.
CREATE OR REPLACE FUNCTION public.fz_monthly_standing_names(p_competition_id uuid)
RETURNS TABLE(user_id uuid, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT m.user_id, p.display_name
  FROM public.monthly_competition_scores m
  JOIN public.profiles p ON p.id = m.user_id
  WHERE auth.uid() IS NOT NULL
    AND m.competition_id = p_competition_id
    AND m.integrity_status = 'verified'
  ORDER BY m.verified_points DESC, m.verified_wins DESC, m.tie_break_ms ASC, m.user_id
  LIMIT 200
$$;

REVOKE EXECUTE ON FUNCTION public.fz_leaderboard_page(text, uuid, integer, integer) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.fz_rating_higher_count(text, integer, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.fz_monthly_standing_names(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.fz_leaderboard_page(text, uuid, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fz_rating_higher_count(text, integer, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fz_monthly_standing_names(uuid) TO authenticated, service_role;