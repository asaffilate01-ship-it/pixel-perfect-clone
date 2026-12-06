DROP POLICY IF EXISTS "profiles readable" ON public.profiles;
CREATE POLICY "profiles readable by signed-in users" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "ratings public read" ON public.player_ratings;
CREATE POLICY "ratings readable by signed-in users" ON public.player_ratings FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "public arcade ranks" ON public.player_arcade_progress;
CREATE POLICY "arcade ranks readable by signed-in users" ON public.player_arcade_progress FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL);
REVOKE SELECT ON public.profiles, public.player_ratings, public.player_arcade_progress FROM anon;