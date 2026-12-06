-- Keep undated legacy puzzles available behind dated releases. Existing RPC grants are retained.
CREATE OR REPLACE FUNCTION public.fz_clue_today(p_sport text)
RETURNS TABLE (puzzle_id uuid, sport_name text, scheduled_for date, clues text[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp.id,
         s.name,
         cp.scheduled_for,
         ARRAY(SELECT jsonb_array_elements_text(cp.clues_i18n -> 'en'))
  FROM public.clue_puzzles cp
  JOIN public.sports s ON s.id = cp.sport_id
  WHERE s.slug = p_sport
    AND cp.published_at <= now()
    AND (cp.scheduled_for IS NULL OR cp.scheduled_for <= (now() AT TIME ZONE 'UTC')::date)
  ORDER BY cp.scheduled_for DESC NULLS LAST
  LIMIT 1
$$;

-- Check a guess server-side; returns a hot/cold hint on a miss.
CREATE OR REPLACE FUNCTION public.fz_clue_guess(p_puzzle uuid, p_guess text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_answer public.athletes;
  v_guess public.athletes;
  v_hint text;
BEGIN
  SELECT a.* INTO v_answer
  FROM public.clue_puzzles cp
  JOIN public.athletes a ON a.id = cp.answer_athlete_id
  WHERE cp.id = p_puzzle AND cp.published_at <= now()
    AND (cp.scheduled_for IS NULL OR cp.scheduled_for <= (now() AT TIME ZONE 'UTC')::date);

  IF v_answer IS NULL THEN
    RETURN jsonb_build_object('correct', false, 'hint', 'That puzzle is not available.');
  END IF;

  IF public.fz_norm(p_guess) = public.fz_norm(v_answer.name)
     OR EXISTS (
       SELECT 1 FROM unnest(v_answer.aliases) alias
       WHERE public.fz_norm(alias) = public.fz_norm(p_guess)
     ) THEN
    RETURN jsonb_build_object('correct', true, 'answer', v_answer.name);
  END IF;

  SELECT a.* INTO v_guess
  FROM public.athletes a
  WHERE a.sport_id = v_answer.sport_id
    AND (public.fz_norm(a.name) = public.fz_norm(p_guess)
         OR EXISTS (SELECT 1 FROM unnest(a.aliases) alias
                    WHERE public.fz_norm(alias) = public.fz_norm(p_guess)))
  LIMIT 1;

  IF v_guess IS NULL THEN
    v_hint := 'COLD — we do not have that athlete in this sport.';
  ELSIF v_guess.country_code IS NOT NULL
        AND v_guess.country_code = v_answer.country_code THEN
    v_hint := 'WARM — same nationality as the answer.';
  ELSE
    v_hint := 'COLD — different nationality.';
  END IF;

  RETURN jsonb_build_object('correct', false, 'hint', v_hint);
END;
$$;
