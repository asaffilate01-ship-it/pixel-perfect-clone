ALTER POLICY "arcade ranks readable by signed-in users"
ON public.player_arcade_progress
TO authenticated
USING (user_id = (SELECT auth.uid()));
COMMENT ON POLICY "arcade ranks readable by signed-in users" ON public.player_arcade_progress IS 'Players may read only their own arcade progress; scoring service permissions are unchanged.';