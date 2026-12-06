import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Medal, Trophy, TrendingUp } from "lucide-react";
import { fetchLeaderboard, fetchSports } from "@/lib/fanzeno";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CURRENT_RATING_SEASON, publicSlug, RATING_PAGE_SIZE, sharedRanks } from "@/lib/competitiveHub";

export const Route = createFileRoute("/leaderboard")({
  validateSearch: (raw: Record<string, unknown>): { sport?: string } => {
    const sport = publicSlug(raw["sport"]); return sport ? {sport} : {};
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
  const { sport } = Route.useSearch();
  const navigate = Route.useNavigate();
  const sports = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const selected = sports.data?.find(s => s.slug === sport);
  const canLoad = !sport || !!selected;
  const rows = useQuery({
    queryKey: ["leaderboard", CURRENT_RATING_SEASON, selected?.id ?? "all"],
    enabled: canLoad, queryFn: () => fetchLeaderboard(selected?.id),
  });
  const mine = useQuery({
    queryKey: ["my-season-ratings", user?.id, CURRENT_RATING_SEASON, selected?.id ?? "all"],
    enabled: !!user && !authLoading && canLoad,
    queryFn: async ({ signal }) => {
      let q = supabase.from("player_ratings").select("rating,played,best_score,streak,sport_id,sports!inner(name)")
        .eq("user_id",user!.id).eq("season",CURRENT_RATING_SEASON);
      if (selected) q = q.eq("sport_id",selected.id);
      const {data} = await q.order("rating",{ascending:false}).order("sport_id").limit(100).abortSignal(signal).throwOnError();
      return data;
    },
  });
  const ranks = sharedRanks(rows.data ?? [],(a,b) => a.rating === b.rating);
  const choose = (slug?: string) => void navigate({search: slug ? {sport:slug} : {},resetScroll:false});
  return <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:py-10">
    <header className="panel stadium-line p-5 sm:p-7">
      <p className="eyebrow">Competitive arena · Season One</p>
      <h1 className="mt-2 text-4xl sm:text-5xl">Global ranks</h1>
      <p className="mt-3 max-w-lg text-sm text-muted-foreground">Top {RATING_PAGE_SIZE} sport rating entries in {CURRENT_RATING_SEASON}. A player can have a separate rating in each sport. Equal ratings share a position.</p>
      <nav aria-label="Competitive destinations" className="mt-4 flex flex-wrap gap-2">
        <Button asChild><Link to="/competitions"><Trophy className="size-4" /> Monthly competitions</Link></Button>
        <Button asChild variant="outline"><Link to="/compete">Challenge a friend</Link></Button>
      </nav>
    </header>
    <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter rankings by sport">
      <Pill active={!sport} onClick={() => choose()}>All sports</Pill>
      {sports.data?.map(s => <Pill key={s.id} active={sport===s.slug} onClick={() => choose(s.slug)}>{s.name}</Pill>)}
    </div>
    {sports.isError && <p role="alert" className="mt-3 text-sm">Sport filters could not load. <button className="min-h-11 text-primary underline" onClick={() => void sports.refetch()}>Retry</button></p>}
    {sport && sports.isPending && <p role="status" className="mt-4 text-sm">Loading sport…</p>}
    {sport && sports.isSuccess && !selected && <p role="alert" className="mt-4 text-sm">This sport filter is unavailable. <button className="min-h-11 text-primary underline" onClick={() => choose()}>Show all sports</button></p>}
    {canLoad && <div className="mt-6 grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <section className="panel overflow-hidden" aria-label="Top sport ratings">
        <div className="flex items-center gap-2 border-b border-border p-4"><Medal className="size-5 text-gold" aria-hidden/><h2 className="text-xl">{selected?.name ?? "All sports"} standings</h2></div>
        {rows.isPending ? <p role="status" className="p-5 text-sm">Loading ranks…</p> :
          rows.isError ? <div role="alert" className="p-5 text-sm">Could not refresh rankings. <Button variant="outline" className="mt-3" onClick={() => void rows.refetch()}>Retry rankings</Button></div> :
          ranks.length === 0 ? <div className="p-8 text-center"><Trophy className="mx-auto size-8 text-gold"/><p className="mt-3 font-display text-2xl">No ranked scores yet</p><p className="mt-1 text-sm text-muted-foreground">Complete a signed-in grid to establish a rating.</p></div> :
          <ol className="divide-y divide-border/70">{ranks.map(({row,rank}) => <li key={`${row.userId}:${row.sportId}`} className={`flex min-w-0 items-center gap-3 px-3 py-3 sm:px-5 ${user?.id===row.userId?"bg-primary/10":""}`}>
            <span className={`w-8 shrink-0 font-display text-2xl ${rank<=3?"text-gold":"text-muted-foreground"}`}>{rank}</span>
            <span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.name}{user?.id===row.userId?" (you)":""}</strong><small className="block text-muted-foreground">{row.sport} · {row.played} played · best {row.bestScore}/9</small></span>
            <span className="shrink-0 text-right"><strong className="block font-display text-2xl text-primary">{row.rating}</strong><small className="text-muted-foreground">{row.streak} streak</small></span>
          </li>)}</ol>}
      </section>
      <aside className="panel p-4 sm:p-5" aria-label="Your season ratings">
        <div className="flex items-center gap-2"><TrendingUp className="size-5 text-primary" aria-hidden/><h2 className="text-xl">Your season form</h2></div>
        {authLoading ? <p role="status" className="mt-3 text-sm">Checking account…</p> : !user ? <><p className="mt-3 text-sm text-muted-foreground">Sign in to compare your own sport ratings.</p><Button asChild className="mt-3"><Link to="/auth" search={{next: sport ? "/leaderboard?"+new URLSearchParams({sport}) : "/leaderboard"}}>Sign in</Link></Button></> :
          mine.isPending ? <p role="status" className="mt-3 text-sm">Loading your form…</p> :
          mine.isError ? <p role="alert" className="mt-3 text-sm">Could not load your ratings. <button className="min-h-11 text-primary underline" onClick={() => void mine.refetch()}>Retry</button></p> :
          !mine.data?.length ? <p className="mt-3 text-sm text-muted-foreground">No rating in this selection yet.</p> :
          <ul className="mt-3 divide-y divide-border">{mine.data.map(r => <li key={r.sport_id} className="flex items-center justify-between gap-2 py-3"><span><strong className="block text-sm">{r.sports.name}</strong><small className="text-muted-foreground">{r.played} completed · best {r.best_score}/9</small></span><strong className="font-display text-2xl text-primary">{r.rating}</strong></li>)}</ul>}
        {user && <Button asChild variant="outline" className="mt-3 w-full"><Link to="/profile">Training dashboard</Link></Button>}
        <p className="mt-3 text-xs text-muted-foreground">Your rating is shown even outside the displayed top {RATING_PAGE_SIZE}. No global position is estimated.</p>
      </aside>
    </div>}
  </main>;
}
function Pill({active,onClick,children}:{active:boolean;onClick:()=>void;children:React.ReactNode}) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`min-h-11 rounded-full border px-4 text-xs font-bold ${active?"border-primary bg-primary/15 text-foreground":"border-border text-muted-foreground hover:text-foreground"}`}>{children}</button>;
}
