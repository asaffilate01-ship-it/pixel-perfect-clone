import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Trophy, UserRound } from "lucide-react";
import { fetchLeaderboardPage, fetchPersonalRatings, fetchSports } from "@/lib/fanzeno";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { MAX_RANK_PAGE, parsePublicSlug, parseRankPage, rankPageRange } from "@/lib/competitiveView";

type RankSearch = { sport?: string; page?: number };
export const Route = createFileRoute("/leaderboard")({
  validateSearch: (raw: Record<string, unknown>): RankSearch => ({
    ...(parsePublicSlug(raw["sport"]) ? { sport: parsePublicSlug(raw["sport"]) } : {}),
    ...(parseRankPage(raw["page"]) > 1 ? { page: parseRankPage(raw["page"]) } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Ranks — Fanzeno global leaderboard" },
      { name: "description", content: "Season one grid ratings, personal form and sport rankings across Fanzeno." },
    ],
  }),
  component: Leaderboard,
});

function Leaderboard() {
  const { sport, page = 1 } = Route.useSearch();
  const { user, loading: authLoading } = useAuth();
  const sports = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const selected = sports.data?.find(item => item.slug === sport);
  const validScope = !sport || !!selected;
  const sportId = selected?.id;
  const standings = useQuery({
    queryKey: ["leaderboard-page", sportId ?? "all", page],
    enabled: validScope && (!sport || sports.isSuccess),
    queryFn: ({ signal }) => fetchLeaderboardPage(sportId, page, signal),
  });
  const mine = useQuery({
    queryKey: ["personal-grid-ratings", user?.id, sportId ?? "all"],
    enabled: !!user && !authLoading && validScope && (!sport || sports.isSuccess),
    queryFn: ({ signal }) => fetchPersonalRatings(user!.id, sportId, signal),
  });
  const rows = standings.data?.rows ?? [];
  const offset = rankPageRange(page).from;
  const search = (nextPage: number): RankSearch => ({ ...(sport ? { sport } : {}), ...(nextPage > 1 ? { page: nextPage } : {}) });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10">
      <header className="panel border-primary/30 bg-gradient-to-br from-primary/10 via-surface to-background p-5 sm:p-7">
        <p className="eyebrow">Season one · Grid ratings</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-4xl sm:text-5xl">Global ranks</h1><p className="mt-2 max-w-lg text-sm text-muted-foreground">Compare server-recorded grid ratings. All sports lists individual sport entries, not a combined player rating.</p></div>
          <Button asChild variant="outline"><Link to="/competitions">Monthly competitions</Link></Button>
        </div>
      </header>
      <nav aria-label="Ranking sport" className="mt-5 flex flex-wrap gap-2">
        <Link to="/leaderboard" search={{}} className={pill(!sport)} aria-current={!sport ? "page" : undefined}>All sports</Link>
        {(sports.data ?? []).map(s => <Link key={s.id} to="/leaderboard" search={{ sport: s.slug }} className={pill(sport === s.slug)} aria-current={sport === s.slug ? "page" : undefined}>{s.name}</Link>)}
      </nav>
      {sports.isError && <p role="alert" className="mt-3 text-sm">Sport filters could not load. <button className="min-h-11 text-primary underline" onClick={() => void sports.refetch()}>Retry</button></p>}
      {sport && sports.isPending && <p role="status" className="mt-4">Loading sport filters…</p>}
      {sport && sports.isSuccess && !selected && <p role="alert" className="mt-4">This sport is unavailable. <Link to="/leaderboard" search={{}} className="text-primary underline">Show all sports</Link></p>}
      {validScope && <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        <section className="panel overflow-hidden" aria-labelledby="standings-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4 sm:px-5">
            <div><h2 id="standings-heading" className="text-2xl">{selected?.name ?? "All sports"} standings</h2><p className="mt-1 text-xs text-muted-foreground">Position ordered by rating; equal ratings have the same personal rating rank.</p></div>
            <span className="text-xs text-muted-foreground">Page {page}</span>
          </div>
          {standings.isPending ? <p role="status" className="p-5 text-sm">Loading ranks…</p> : standings.isError ? <div role="alert" className="p-5"><p>Ranks could not be refreshed. This does not mean the leaderboard is empty.</p><Button variant="outline" className="mt-3" onClick={() => void standings.refetch()}>Retry ranks</Button></div> : rows.length === 0 ? (
            <div className="p-8 text-center"><Trophy className="mx-auto size-8 text-gold" aria-hidden /><p className="mt-3 font-display text-2xl">{page === 1 ? "No ranked scores yet" : "No entries on this page"}</p><Link to={page === 1 ? "/" : "/leaderboard"} search={page === 1 ? {} : search(1)} className="mt-3 inline-flex min-h-11 items-center text-primary underline">{page === 1 ? "Play a grid" : "Return to first page"}</Link></div>
          ) : (
            <>
              {standings.data?.namesUnavailable && <p role="status" className="p-3 text-xs text-muted-foreground">Player names are temporarily unavailable. Ratings remain visible.</p>}
              <ol start={offset + 1} className="divide-y divide-border/70">
                {rows.map((row, i) => <li key={`${row.userId}-${row.sportId}`} className={`flex min-h-16 items-center gap-3 px-3 py-3 sm:px-5 ${row.userId === user?.id ? "bg-primary/10" : ""}`}>
                  <span className={`w-9 shrink-0 font-display text-xl tabular-nums ${offset+i < 3 ? "text-gold" : "text-muted-foreground"}`}>{offset+i+1}</span>
                  <span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.name}{row.userId === user?.id ? " (you)" : ""}</strong><small className="block text-muted-foreground">{row.sport} · {row.played} played · best {row.bestScore}/9 · streak {row.streak}</small></span>
                  <span className="shrink-0 font-display text-2xl text-primary tabular-nums" aria-label={`Rating ${row.rating}`}>{row.rating}</span>
                </li>)}
              </ol>
            </>
          )}
          {standings.isSuccess && <nav aria-label="Leaderboard pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3 sm:p-4">
            {page > 1 ? <Button asChild variant="outline"><Link to="/leaderboard" search={search(page-1)} resetScroll={false}><ChevronLeft className="size-4" /> Previous</Link></Button> : <Button variant="outline" disabled><ChevronLeft className="size-4" /> Previous</Button>}
            <span className="text-xs text-muted-foreground">{rows.length ? `${offset+1}–${offset+rows.length}` : "No results"}</span>
            {standings.data.hasNext ? <Button asChild variant="outline"><Link to="/leaderboard" search={search(page+1)} resetScroll={false}>Next <ChevronRight className="size-4" /></Link></Button> : <Button variant="outline" disabled>Next <ChevronRight className="size-4" /></Button>}
            {page === MAX_RANK_PAGE && <p className="w-full text-xs text-muted-foreground">Browse limit reached. Choose a sport for a narrower view.</p>}
          </nav>}
        </section>
        <aside className="panel p-4 sm:p-5" aria-label="Your ratings">
          <div className="flex items-center gap-2"><UserRound className="size-5 text-primary" aria-hidden /><h2 className="text-2xl">Your ratings</h2></div>
          {authLoading ? <p role="status" className="mt-3 text-sm">Checking account…</p> : !user ? <><p className="mt-3 text-sm text-muted-foreground">Sign in to see your own ratings, even outside the displayed page.</p><Button asChild className="mt-3 w-full"><Link to="/auth" search={{ next: "/leaderboard" + (sport ? "?sport=" + encodeURIComponent(sport) : "") }}>Sign in</Link></Button></> :
            mine.isPending ? <p role="status" className="mt-3 text-sm">Loading your ratings…</p> :
            mine.isError ? <div role="alert" className="mt-3 text-sm">Your ratings could not load. <button className="min-h-11 text-primary underline" onClick={() => void mine.refetch()}>Retry</button></div> :
            mine.data.rows.length ? <><ul className="mt-3 divide-y divide-border">{mine.data.rows.map(row => <li key={row.sport_id} className="flex items-center justify-between gap-2 py-3"><span className="min-w-0"><strong className="block break-words text-sm">{row.sports.name}</strong><small className="text-muted-foreground">{row.played} played · best {row.best_score}/9</small></span><strong className="text-primary tabular-nums">{row.rating}</strong></li>)}</ul>{sportId && <p className="mt-2 text-sm font-semibold">{mine.data.rank === null ? "Rating rank unavailable" : `Your rating rank: #${mine.data.rank}`}<small className="block font-normal text-muted-foreground">Equal ratings share a rank; positions in the table use a stable tie order.</small></p>}<Link to="/profile" className="mt-3 inline-flex min-h-11 items-center text-primary underline">View training centre</Link></> : <p className="mt-3 text-sm text-muted-foreground">No rating in this selection yet. Finish a signed-in grid to get started.</p>}
        </aside>
      </div>}
    </main>
  );
}
function pill(active: boolean) {
  return `inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs font-bold uppercase tracking-wide ${active ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`;
}
