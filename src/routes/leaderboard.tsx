import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Medal, Trophy, TrendingUp } from "lucide-react";
import { fetchLeaderboardPage, fetchRatingRank, fetchSports } from "@/lib/fanzeno";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { competitionAccess, rankingReturnPath } from "@/lib/privateCompetition";
import { CURRENT_RATING_SEASON, publicSlug, RATING_PAGE_SIZE, MAX_RATING_PAGE, parseRankPage, ratingPageRange } from "@/lib/competitiveHub";

export const Route = createFileRoute("/leaderboard")({
  validateSearch: (raw: Record<string, unknown>): { sport?: string; page?: number } => {
    const sport = publicSlug(raw["sport"]), page = parseRankPage(raw["page"]);
    return { ...(sport ? {sport} : {}), ...(page > 1 ? {page} : {}) };
  },
  head: () => ({ meta: [
    { title: "Ranks — Fanzeno global leaderboard" },
    { name: "description", content: "Season One sport ratings and verified monthly competitions on Fanzeno." },
    { property: "og:title", content: "Ranks — Fanzeno global leaderboard" },
  ] }),
  component: Leaderboard,
});

function Leaderboard() {
  const { user, loading: authLoading } = useAuth();
  const { sport, page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const sports = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const selected = sports.data?.find(s => s.slug === sport && s.enabled);
  const access = competitionAccess(authLoading, user?.id);
  const canLoad = !sport || !!selected;
  const rows = useQuery({
    queryKey: ["leaderboard-page", user?.id, CURRENT_RATING_SEASON, selected?.id ?? "all", page],
    enabled: access === "member" && canLoad, gcTime: 0,
    queryFn: ({signal}) => fetchLeaderboardPage(selected?.id, page, signal),
  });
  const mine = useQuery({
    queryKey: ["my-season-ratings", user?.id, CURRENT_RATING_SEASON, selected?.id ?? "all"],
    enabled: !!user && !authLoading && canLoad,
    queryFn: async ({ signal }) => {
      let q = supabase.from("player_ratings").select("rating,played,best_score,streak,sport_id,sports!inner(name)")
        .eq("user_id",user!.id).eq("season",CURRENT_RATING_SEASON).eq("sports.enabled",true);
      if (selected) q = q.eq("sport_id",selected.id);
      const {data} = await q.order("rating",{ascending:false}).order("sport_id").limit(100).abortSignal(signal).throwOnError();
      return data;
    },
  });
  const personalRating = selected ? mine.data?.[0]?.rating : undefined;
  const personalRank = useQuery({
    queryKey: ["my-rating-rank", user?.id, selected?.id, personalRating],
    enabled: !!user && !authLoading && !!selected && personalRating !== undefined && !mine.isError,
    queryFn: ({signal}) => fetchRatingRank(personalRating!, selected!.id, signal),
  });
  const ranks = rows.data?.ranks ?? [];
  const offset = ratingPageRange(page).from;
  const goPage = (nextPage: number) => void navigate({search: {...(sport ? {sport} : {}), ...(nextPage > 1 ? {page: nextPage} : {})},resetScroll:false});
  const choose = (slug?: string) => void navigate({search: slug ? {sport:slug} : {},resetScroll:false});
  return <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:py-10">
    <header className="panel stadium-line p-5 sm:p-7">
      <p className="eyebrow">Competitive arena · Season One</p>
      <h1 className="mt-2 text-4xl sm:text-5xl">Global ranks</h1>
      <p className="mt-3 max-w-lg text-sm text-muted-foreground">Browse {RATING_PAGE_SIZE} sport rating entries per page in {CURRENT_RATING_SEASON}. A player can have a separate rating in each sport. Equal ratings share a position.</p>
      <nav aria-label="Competitive destinations" className="mt-4 flex flex-wrap gap-2">
        <Button asChild><Link to="/competitions"><Trophy className="size-4" /> Monthly competitions</Link></Button>
        <Button asChild variant="outline"><Link to="/compete">Challenge a friend</Link></Button>
      </nav>
    </header>
    <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter rankings by sport">
      <Pill active={!sport} onClick={() => choose()}>All sports</Pill>
      {sports.data?.filter(s => s.enabled).map(s => <Pill key={s.id} active={sport===s.slug} onClick={() => choose(s.slug)}>{s.name}</Pill>)}
    </div>
    {sports.isError && <p role="alert" className="mt-3 text-sm">Sport filters could not load. <button className="min-h-11 text-primary underline" onClick={() => void sports.refetch()}>Retry</button></p>}
    {sport && sports.isPending && <p role="status" className="mt-4 text-sm">Loading sport…</p>}
    {sport && sports.isSuccess && !selected && <p role="alert" className="mt-4 text-sm">This sport filter is unavailable. <button className="min-h-11 text-primary underline" onClick={() => choose()}>Show all sports</button></p>}
    {canLoad && <div className="mt-6 grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <section className="panel overflow-hidden" aria-label="Sport rating standings">
        <div className="flex items-center gap-2 border-b border-border p-4"><Medal className="size-5 text-gold" aria-hidden/><h2 className="text-xl flex-1">{selected?.name ?? "All sports"} standings</h2><span className="text-xs text-muted-foreground">Page {page}</span></div>
        {access === "checking" ? <p role="status" className="p-5 text-sm">Checking account…</p> : access === "guest" ? <div className="p-6 sm:p-8"><Trophy className="size-9 text-gold" aria-hidden/><h3 className="mt-3 text-2xl">Sign in to view rankings</h3><p className="mt-2 max-w-sm text-sm text-muted-foreground">Player rankings are visible to signed-in members. You can still explore and practise as a guest.</p><Button asChild className="mt-4"><Link to="/auth" search={{next:rankingReturnPath(sport,page)}}>Sign in to ranks</Link></Button></div> : rows.isPending ? <p role="status" className="p-5 text-sm">Loading ranks…</p> :
          rows.isError ? <div role="alert" className="p-5 text-sm">Could not refresh rankings. <Button variant="outline" className="mt-3" onClick={() => void rows.refetch()}>Retry rankings</Button></div> :
          ranks.length === 0 ? <div className="p-8 text-center"><Trophy className="mx-auto size-8 text-gold"/><p className="mt-3 font-display text-2xl">{page === 1 ? "No ranked scores yet" : "No entries on this page"}</p><p className="mt-1 text-sm text-muted-foreground">{page === 1 ? "Complete a signed-in grid to establish a rating." : "Return to an earlier page."}</p></div> :
          <>{rows.data?.namesUnavailable && <p role="status" className="p-3 text-xs text-muted-foreground">Player names could not refresh. Ratings remain visible.</p>}<ol start={offset + 1} className="divide-y divide-border/70">{ranks.map(({row,rank}) => <li key={`${row.userId}:${row.sportId}`} className={`flex min-w-0 items-center gap-3 px-3 py-3 sm:px-5 ${user?.id===row.userId?"bg-primary/10":""}`}>
            <span className={`w-8 shrink-0 font-display text-2xl ${rank<=3?"text-gold":"text-muted-foreground"}`}>{rank}</span>
            <span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.name}{user?.id===row.userId?" (you)":""}</strong><small className="block text-muted-foreground">{row.sport} · {row.played} played · best {row.bestScore}/9</small></span>
            <span className="shrink-0 text-right"><strong className="block font-display text-2xl text-primary">{row.rating}</strong><small className="text-muted-foreground">{row.streak} streak</small></span>
          </li>)}</ol></>}
        {access === "member" && rows.isSuccess && <nav aria-label="Ranking pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3 sm:p-4"><Button variant="outline" disabled={page === 1} onClick={() => goPage(page-1)}><ChevronLeft className="size-4" /> Previous</Button><span className="text-xs text-muted-foreground">{ranks.length ? `${offset+1}–${offset+ranks.length}` : "No entries"}</span><Button variant="outline" disabled={!rows.data.hasNext} onClick={() => goPage(page+1)}>Next <ChevronRight className="size-4" /></Button>{page === MAX_RATING_PAGE && <p className="w-full text-xs text-muted-foreground">Browse limit reached. Select a sport for a narrower view.</p>}</nav>}
      </section>
      <aside className="panel p-4 sm:p-5" aria-label="Your season ratings">
        <div className="flex items-center gap-2"><TrendingUp className="size-5 text-primary" aria-hidden/><h2 className="text-xl">Your season form</h2></div>
        {authLoading ? <p role="status" className="mt-3 text-sm">Checking account…</p> : !user ? <><p className="mt-3 text-sm text-muted-foreground">Sign in to compare your own sport ratings.</p><Button asChild className="mt-3"><Link to="/auth" search={{next: rankingReturnPath(sport,page)}}>Sign in</Link></Button></> :
          mine.isPending ? <p role="status" className="mt-3 text-sm">Loading your form…</p> :
          mine.isError ? <p role="alert" className="mt-3 text-sm">Could not load your ratings. <button className="min-h-11 text-primary underline" onClick={() => void mine.refetch()}>Retry</button></p> :
          !mine.data?.length ? <p className="mt-3 text-sm text-muted-foreground">No rating in this selection yet.</p> :
          <ul className="mt-3 divide-y divide-border">{mine.data.map(r => <li key={r.sport_id} className="flex items-center justify-between gap-2 py-3"><span><strong className="block text-sm">{r.sports.name}</strong><small className="text-muted-foreground">{r.played} completed · best {r.best_score}/9</small></span><strong className="font-display text-2xl text-primary">{r.rating}</strong></li>)}</ul>}
        {access === "member" && selected && personalRating !== undefined && !mine.isError && <div className="mt-3 rounded-xl border border-primary/25 bg-primary/5 p-3"><p className="text-xs text-muted-foreground">Your {selected.name} rating rank</p>{personalRank.isPending ? <p role="status" className="mt-1 text-sm">Calculating…</p> : personalRank.isError ? <p role="alert" className="mt-1 text-sm">Rank unavailable. <button className="min-h-11 text-primary underline" onClick={() => void personalRank.refetch()}>Retry</button></p> : personalRank.data === null ? <p className="mt-1 text-sm">Rank unavailable</p> : <p className="mt-1 font-display text-3xl text-primary">#{personalRank.data}</p>}<p className="mt-1 text-xs text-muted-foreground">Equal ratings share a rank. Updates may shift standings between reads.</p></div>}
        {access === "member" && <Button asChild variant="outline" className="mt-3 w-full"><Link to="/profile">Training dashboard</Link></Button>}
        <p className="mt-3 text-xs text-muted-foreground">Your rating is shown even outside the current page. Choose a sport for your exact rating rank at the time of the count.</p>
      </aside>
    </div>}
  </main>;
}
function Pill({active,onClick,children}:{active:boolean;onClick:()=>void;children:React.ReactNode}) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`min-h-11 rounded-full border px-4 text-xs font-bold ${active?"border-primary bg-primary/15 text-foreground":"border-border text-muted-foreground hover:text-foreground"}`}>{children}</button>;
}
