import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Award, CalendarDays, ChevronRight, ScrollText, ShieldCheck, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { competitionStatus, parseDivision, parsePublicSlug, selectCompetition, verifiedStanding, visibleCompetitions, type DivisionFilter } from "@/lib/competitiveView";

type CompetitionSearch = { division?: DivisionFilter; event?: string };
export const Route = createFileRoute("/competitions")({
  validateSearch: (raw: Record<string, unknown>): CompetitionSearch => ({
    ...(parseDivision(raw["division"]) !== "all" ? { division: parseDivision(raw["division"]) } : {}),
    ...(parsePublicSlug(raw["event"]) ? { event: parsePublicSlug(raw["event"]) } : {}),
  }),
  head: () => ({ meta: [{ title: "Monthly skill competitions — Fanzeno" }, { name: "description", content: "Published monthly divisions, verified standings and competition history." }] }),
  component: CompetitionsPage,
});

async function fetchCompetitions(signal: AbortSignal) {
  const { data, error } = await supabase.from("monthly_competitions")
    .select("id,slug,name,division,starts_at,ends_at,prize_type,prize_description,official_rules_url,minimum_age,free_entry_available,status,scoring_rules")
    .in("status", ["open", "review", "final"])
    .order("starts_at", { ascending: false }).order("slug", { ascending: true }).abortSignal(signal);
  if (error) throw error;
  return data ?? [];
}
async function fetchScores(id: string, signal: AbortSignal) {
  const { data, error } = await supabase.from("monthly_competition_scores")
    .select("user_id,verified_points,verified_wins,verified_games,tie_break_ms,integrity_status")
    .eq("competition_id", id).eq("integrity_status", "verified")
    .order("verified_points", { ascending: false }).order("verified_wins", { ascending: false })
    .order("tie_break_ms", { ascending: true }).order("user_id", { ascending: true }).limit(50).abortSignal(signal);
  if (error) throw error;
  const rows = (data ?? []).filter(row => verifiedStanding(row.integrity_status));
  const names = new Map<string, string>();
  if (rows.length) {
    const { data: profiles } = await supabase.from("profiles").select("id,display_name").in("id", rows.map(row => row.user_id)).abortSignal(signal);
    for (const p of profiles ?? []) names.set(p.id, p.display_name ?? "Anonymous fan");
  }
  return rows.map(row => ({ ...row, name: names.get(row.user_id) ?? "Anonymous fan" }));
}
async function fetchMyScore(id: string, userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from("monthly_competition_scores")
    .select("verified_points,verified_wins,verified_games,integrity_status")
    .eq("competition_id", id).eq("user_id", userId).abortSignal(signal).maybeSingle();
  if (error) throw error;
  return data;
}
function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function safeRules(value: string) {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; } catch { return null; }
}
function CompetitionsPage() {
  const { user, loading: authLoading } = useAuth();
  const { division = "all", event } = Route.useSearch();
  const comps = useQuery({ queryKey: ["monthly-competitions"], queryFn: ({ signal }) => fetchCompetitions(signal) });
  const now = Date.now();
  const filtered = visibleCompetitions(comps.data ?? [], division);
  const selected = selectCompetition(filtered, event, now);
  const status = selected ? competitionStatus(selected, now) : null;
  const scores = useQuery({ queryKey: ["monthly-verified-scores", selected?.id], queryFn: ({ signal }) => fetchScores(selected!.id, signal), enabled: !!selected });
  const own = useQuery({ queryKey: ["monthly-own-score", selected?.id, user?.id], queryFn: ({ signal }) => fetchMyScore(selected!.id, user!.id, signal), enabled: !!selected && !!user && !authLoading });
  const rules = selected ? safeRules(selected.official_rules_url) : null;

  return <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10">
    <header className="panel border-primary/30 bg-gradient-to-br from-primary/10 via-surface to-background p-5 sm:p-7">
      <p className="eyebrow">Competitive play</p><h1 className="mt-2 text-4xl sm:text-5xl">Monthly competitions</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">Browse published divisions and previous results. Points come from server-validated online games. Public standings contain integrity-verified entries only.</p>
      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Competition division">{(["all","open","pro"] as const).map(value => <Button asChild key={value} variant={division === value ? "default" : "outline"}><Link to="/competitions" search={value === "all" ? {} : { division: value }} aria-current={division === value ? "page" : undefined}>{value === "all" ? "All divisions" : value === "open" ? "Open" : "Pro"}</Link></Button>)}</nav>
    </header>
    {comps.isPending ? <p role="status" className="panel mt-5 p-5">Loading competitions…</p> : comps.isError ? <div role="alert" className="panel mt-5 p-5"><p>Competitions could not refresh.</p><Button className="mt-3" onClick={() => void comps.refetch()}>Retry</Button></div> : <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(15rem,20rem)_minmax(0,1fr)]">
      <nav aria-label="Select competition" className="panel p-4">
        <h2 className="text-2xl">Events</h2>
        {!filtered.some(c => competitionStatus(c, now) === "open") && <p className="mt-2 text-xs text-gold">No competition in this division is open right now.</p>}
        {filtered.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No published events in this division.</p> : <div className="mt-3 grid max-h-[28rem] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-1">
          {filtered.map(c => <Link key={c.id} to="/competitions" search={{ ...(division === "all" ? {} : { division }), event: c.slug }} resetScroll={false} aria-current={selected?.id === c.id ? "page" : undefined} className={`flex min-h-16 items-center gap-2 rounded-xl border p-3 ${selected?.id === c.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/60"}`}><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{c.name}</strong><small className="block text-muted-foreground">{c.division} · {competitionStatus(c, now)} · {fmt(c.starts_at)}</small></span><ChevronRight className="size-4 shrink-0 text-primary" aria-hidden /></Link>)}
        </div>}
      </nav>
      {!selected ? <section className="panel p-5"><h2 className="text-2xl">{event ? "Event unavailable" : "Choose a competition"}</h2><p className="mt-2 text-sm text-muted-foreground">{event ? "This event is not published in the selected division." : "Published competitions will appear here."}</p>{event && <Button asChild variant="outline" className="mt-3"><Link to="/competitions" search={division === "all" ? {} : { division }}>Show available events</Link></Button>}</section> :
        <section className="panel min-w-0 p-4 sm:p-6" aria-label={selected.name}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-bold uppercase text-primary"><Trophy className="size-3" />{selected.division} · {status}</span><h2 className="mt-3 break-words text-3xl">{selected.name}</h2><p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground"><CalendarDays className="size-4 shrink-0" />{fmt(selected.starts_at)} – {fmt(selected.ends_at)} (UTC)</p></div><div className="max-w-xs text-xs text-muted-foreground"><p className="flex items-center gap-1"><Award className="size-4 text-gold" />{selected.prize_type} prize</p><p className="mt-1">{selected.prize_description}</p></div></div>
          <div className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
            <p className="flex items-start gap-2 rounded-xl border border-border p-3"><ShieldCheck className="size-4 shrink-0 text-primary" />Server-verified scores and integrity checks</p>
            <p className="flex items-start gap-2 rounded-xl border border-border p-3"><ScrollText className="size-4 shrink-0 text-primary" />{selected.free_entry_available ? "Free entry route available" : "Entry restricted"} · {selected.minimum_age}+ only</p>
            {rules ? <a href={rules} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 rounded-xl border border-border p-3 hover:border-primary"><ScrollText className="size-4 shrink-0 text-primary" />Official rules</a> : <p className="rounded-xl border border-border p-3">Official rules link unavailable</p>}
          </div>
          {user && !authLoading && <div className="mt-4 rounded-xl border border-primary/30 bg-primary/10 p-4"><h3 className="text-lg">Your competition record</h3>{own.isPending ? <p role="status" className="text-sm">Loading your record…</p> : own.isError ? <p role="alert" className="text-sm">Record unavailable. <button className="min-h-11 text-primary underline" onClick={() => void own.refetch()}>Retry</button></p> : own.data ? <><p className="mt-1 text-sm font-semibold">{own.data.verified_points} points · {own.data.verified_wins} wins · {own.data.verified_games} games</p><p className="mt-1 text-xs text-muted-foreground">Integrity status: {own.data.integrity_status}. Only verified records appear in public standings.</p></> : <p className="text-sm text-muted-foreground">No competition record for this account yet.</p>}</div>}
          <div className="mt-6"><h3 className="text-2xl">Verified standings</h3><p className="mt-1 text-xs text-muted-foreground">Top 50 verified entries, ordered by points, wins and recorded tie-break time. Display position is not a prize award.</p>
            {scores.isPending ? <p role="status" className="mt-3">Loading standings…</p> : scores.isError ? <div role="alert" className="mt-3"><p>Standings could not load.</p><Button variant="outline" onClick={() => void scores.refetch()}>Retry standings</Button></div> : scores.data.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No integrity-verified entries for this competition.</p> : <ol className="mt-3 divide-y divide-border/70">{scores.data.map((row,i) => <li key={row.user_id} className={`flex min-h-14 items-center gap-3 py-3 ${row.user_id === user?.id ? "text-primary" : ""}`}><span className="w-6 shrink-0 font-display text-xl text-muted-foreground">{i+1}</span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.name}{row.user_id === user?.id ? " (you)" : ""}</strong><small className="block text-muted-foreground">{row.verified_wins} wins · {row.verified_games} games</small></span><strong className="shrink-0 font-display text-xl tabular-nums">{row.verified_points}</strong></li>)}</ol>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">{status === "open" && <Button asChild><Link to="/arcade/rooms">Play online</Link></Button>}<Button asChild variant="outline"><Link to="/leaderboard">Season ranks</Link></Button></div>
        </section>}
    </div>}
    <p className="mt-6 text-xs text-muted-foreground">Recognition prizes only for now. Prize eligibility and official results depend on published rules and integrity review.</p>
  </div>;
}
