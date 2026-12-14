import {LocalPracticeResume} from "@/components/game/LocalPracticeResume";
import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import { PrivateTacticalArena } from "@/components/game/PrivateTacticalArena";
import { GroupRaceArena } from "@/components/game/GroupRaceArena";
import { PrivateConnections } from "@/components/game/PrivateConnections";
import { PrivateClubs } from "@/components/game/PrivateClubs";
import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Share2, Swords, Users } from "lucide-react";
import { createRoom, fetchDailyGrid, findRoom } from "@/lib/fanzeno";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clubAnchor, isGridSport } from "@/lib/playerJourney";
import { createActionGate } from "@/lib/resumePlay";
import { gridChallengeCode, gridChallengePath } from "@/lib/competitiveHub";

export const Route = createFileRoute("/compete")({
  validateSearch: (raw: Record<string, unknown>): { sport?: string; code?: string } => {
    const code = gridChallengeCode(raw["code"]);
    return { ...(isGridSport(raw["sport"]) ? { sport: raw["sport"] } : {}), ...(code ? {code} : {}) };
  },
  head: () => ({
    meta: [
      { title: "Arena — duel friends on the Fanzeno grid" },
      {
        name: "description",
        content:
          "Open a private room, share the code and settle who really knows the sport. Play the same published sports puzzle.",
      },
      { property: "og:title", content: "Arena — duel friends on the Fanzeno grid" },
      {
        property: "og:description",
        content: "Live arcade rooms and shared daily grids.",
      },
    ],
  }),
  component: Compete,
});

const sports = [
  { slug: "football", label: "Football" },
  { slug: "cricket", label: "Cricket" },
  { slug: "nba", label: "NBA" },
];

function Compete() {
  const { user, loading: authLoading } = useAuth();
  // Do not mount the invitation reader under a transient guest key before auth resolves.
  if (authLoading) return <main className="mx-auto max-w-6xl px-4 py-10" role="status">Opening the arena…</main>;
  return <CompeteSession key={user?.id ?? "guest"} />;
}

function CompeteSession() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const hash = useRouterState({ select: (state) => state.location.hash });
  const destination = clubAnchor(hash);
  useEffect(() => {
    // The signed-in session can mount after the initial anchor navigation.
    // Only scroll to named public sections, never an invitation fragment.
    if (destination) document.getElementById(destination)?.scrollIntoView({ block: "start" });
  }, [destination]);
  const { prefs, hydrated } = useQuizPrefs();
  const { sport: requestedSport, code: invitedCode } = Route.useSearch();
  const [chosenSport, setSport] = useState<string | null>(null);
  const sport = chosenSport ?? requestedSport ?? (hydrated && isGridSport(prefs.sport) ? prefs.sport : "football");
  const [code, setCode] = useState(invitedCode ?? "");
  const [joinError, setJoinError] = useState("");
  useEffect(() => { setCode(invitedCode ?? ""); setJoinError(""); }, [invitedCode]);
  const [created, setCreated] = useState<{ code: string; gridId: string; sport: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [gate] = useState(createActionGate);

  const competitionId = prefs.sport === sport ? prefs.competitionId : null;
  const gridQuery = useQuery({
    queryKey: ["daily-grid", sport, competitionId],
    queryFn: () => fetchDailyGrid(sport, { competitionId }),
  });

  const host = async () => {
    if (!user || authLoading || gridQuery.isError || gridQuery.isPending) return;
    const grid = gridQuery.data;
    if (!grid) {
      toast.error("No published grid for that sport yet.");
      return;
    }
    if (!gate.acquire()) return;
    setBusy(true);
    try {
      const room = await createRoom(grid.id);
      if (!room || !gridChallengeCode(room.code)) throw new Error("Grid invitation could not be confirmed.");
      setCreated({ code: room.code, gridId: grid.id, sport });
      toast.success(`Grid code ${room.code} is ready.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open a room.");
    } finally {
      gate.release();
      setBusy(false);
    }
  };

  const join = async () => {
    const clean = gridChallengeCode(code);
    if (authLoading || !clean || !gate.acquire()) return;
    setJoinError("");
    setBusy(true);
    try {
      const room = await findRoom(clean);
      if (!room) {
        setJoinError("No shared grid found with that code.");
        return;
      }
      await navigate({
        to: "/play/$sport",
        params: { sport: room.sportSlug },
        search: { grid: room.gridId, mode: "daily" },
      });
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : "Could not open the shared grid. Try again.");
    } finally {
      gate.release();
      setBusy(false);
    }
  };

  const share = async () => {
    if (!created) return;
    const url = new URL(gridChallengePath(created.code, created.sport), window.location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: "Fanzeno shared grid", text: "Try the same daily grid independently.", url }); return; }
      catch (error) { if (error instanceof Error && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast.success("Invitation link copied"); }
    catch { toast("Share the invitation code shown below."); }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10">
      <p className="eyebrow">Arena</p>
      <h1 className="mt-3 text-5xl">Challenge a friend</h1>
      <p className="mt-3 max-w-lg text-sm text-muted-foreground">
        Choose a private group for a simultaneous Daily 9 battle or a turn-based race when enabled. The original shared grid challenge remains an independent puzzle without a live scoreboard.
      </p>

      <div className="mt-5 grid gap-3 lg:grid-cols-3">
       <section className="game-card p-4 sm:p-5"><Users className="mb-3 size-6 text-primary" aria-hidden/><p className="eyebrow">Pass &amp; play</p><h2 className="mt-1 text-xl">Same device</h2><p className="mt-2 text-sm text-muted-foreground">Share one screen, take turns and track your local results.</p><div className="mt-4 grid gap-2"><Button asChild variant="outline"><Link to="/arcade/connect-four" search={{session:"local",game:"connect-four"}}>Connect Four</Link></Button><Button asChild variant="outline"><Link to="/arcade/connect-four" search={{session:"local",game:"tic-tac-toe"}}>Tic-Tac-Toe</Link></Button><Button asChild variant="outline"><Link to="/arcade/quiz-race" search={{game:"ludo"}}>Quiz Ludo</Link></Button><Button asChild variant="outline"><Link to="/arcade/quiz-race" search={{game:"snakes"}}>Snakes &amp; Ladders</Link></Button></div></section>
       <a href="#private-tactical" className="game-card p-4 sm:p-5"><Swords className="mb-3 size-6 text-gold" aria-hidden/><p className="eyebrow">Head-to-head</p><h2 className="mt-1 text-xl">Two devices</h2><p className="mt-2 text-sm text-muted-foreground">Private invitations, verified questions, tactical boards and mutual rematches when enabled.</p><span className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary">Explore private duels</span></a>
       <a href="#group-race" className="game-card p-4 sm:p-5"><Users className="mb-3 size-6 text-gold" aria-hidden/><p className="eyebrow">Two to four seats</p><h2 className="mt-1 text-xl">Group arena</h2><p className="mt-2 text-sm text-muted-foreground">Daily 9 battles, full-token races, group history and consented rematches when enabled.</p><span className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary">Explore group games</span></a>
      </div>
      <div className="mt-3 flex flex-wrap gap-2"><a href="#group-race" className="min-h-11 inline-flex items-center rounded-full border border-border px-4 text-sm font-semibold">Group games</a><a href="#private-tactical" className="min-h-11 inline-flex items-center rounded-full border border-border px-4 text-sm font-semibold">Head-to-head</a><a href="#private-connections" className="min-h-11 inline-flex items-center rounded-full border border-border px-4 text-sm font-semibold">Friends &amp; rivals</a><a href="#private-clubs" className="min-h-11 inline-flex items-center rounded-full border border-border px-4 text-sm font-semibold">Clubs &amp; leagues</a></div>
      <QuickGameGuide game="private-arena"/>
      {!authLoading&&<LocalPracticeResume key={user?.id??"guest"} accountId={user?.id}/>}
      <GroupRaceArena />
      <PrivateTacticalArena />
      <PrivateConnections />
      <PrivateClubs openOnArrival={destination === "private-clubs"} />
      <Link to="/arcade/rooms" className="play-lane mt-6">
        <Users />
        <span>
          <strong>Live arcade rooms</strong>
          <small>Quiz Ludo, Snakes &amp; Ladders and Sports Mastermind</small>
        </span>
      </Link>
      <Link to="/competitions" className="play-lane mt-3"><Swords aria-hidden /><span><strong>Monthly skill competitions</strong><small>View published divisions, rules and verified standings</small></span></Link>
      <a href="/practice/index.html" className="play-lane mt-3">
        <Swords />
        <span>
          <strong>Kit Pairs score challenge</strong>
          <small>Finish a solo board and send a friend the same layout to beat.</small>
        </span>
      </a>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="panel p-6">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/12">
            <Swords className="size-5 text-primary" />
          </span>
          <h2 className="mt-4 text-2xl">Share a daily grid</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {sports.map((s) => (
              <button
                key={s.slug}
                type="button"
                aria-pressed={sport === s.slug}
                disabled={busy}
                onClick={() => { setSport(s.slug); setCreated(null); }}
                className={`min-h-11 rounded-full border px-3 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.12em] ${
                  sport === s.slug
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {gridQuery.isError ? <p role="alert" className="mt-3 text-sm">Could not load the published grid. <button className="min-h-11 text-primary underline" onClick={() => void gridQuery.refetch()}>Retry</button></p> : gridQuery.isSuccess && !gridQuery.data ? <p className="mt-3 text-sm text-muted-foreground">No published grid for this sport.</p> : gridQuery.data?.scopeFallback ? <p className="mt-3 text-xs text-muted-foreground">No grid matches your league filter. The invitation uses the latest available sport grid.</p> : null}
          {!authLoading && !user ? <Button asChild className="mt-5 w-full"><Link to="/auth" search={{next:"/compete?"+new URLSearchParams({sport})}}>Sign in to create a challenge</Link></Button> : <Button className="mt-5 w-full" onClick={() => void host()} disabled={authLoading || busy || gridQuery.isPending || gridQuery.isError || !gridQuery.data}>
            {busy ? "Working…" : "Get grid code"}
          </Button>}
          {created && (
            <div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(created.code);
                    toast.success("Code copied");
                  } catch {
                    toast("Share the code shown on screen.");
                  }
                }}
                className="mt-4 flex w-full items-center justify-between rounded-xl border border-primary/50 bg-primary/10 px-4 py-3"
              >
                <span className="font-display text-3xl tracking-[0.3em] text-primary">
                  {created.code}
                </span>
                <Copy className="size-4 text-primary" />
              </button>
              <Button variant="outline" className="mt-3 w-full min-h-11" onClick={() => void share()}><Share2 className="size-4" aria-hidden/>Share invitation link</Button>
              <Link
                to="/play/$sport"
                params={{ sport: created.sport }}
                search={{ grid: created.gridId, mode: "daily" }}
                className="mt-2 inline-flex min-h-11 items-center text-primary underline"
              >
                Play this grid
              </Link>
            </div>
          )}
        </div>

        <div className="panel p-6">
          <span className="grid size-10 place-items-center rounded-xl bg-gold/12">
            <Users className="size-5 text-gold" />
          </span>
          <h2 className="mt-4 text-2xl">Open a shared grid</h2>
          <form
            className="mt-4 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            <Input
              value={code}
              onChange={(e) => { setCode(e.target.value.toUpperCase()); setJoinError(""); }}
              disabled={busy}
              autoComplete="off"
              aria-invalid={!!joinError}
              aria-describedby={joinError ? "shared-grid-error" : undefined}
              aria-label="Shared grid code"
              placeholder="FZ-1234"
              maxLength={8}
              className="min-w-0 flex-1 font-display text-xl tracking-[0.15em]"
            />
            <Button type="submit" variant="secondary" disabled={authLoading || busy || !gridChallengeCode(code)}>
              Open grid
            </Button>
          </form>
          {joinError && <p id="shared-grid-error" role="alert" className="mt-3 text-sm text-destructive">{joinError}</p>}
          {invitedCode && <p className="mt-3 text-xs text-muted-foreground">Invitation received. Select Open grid when you are ready.</p>}
          {!authLoading && !user && gridChallengeCode(code) && <Link to="/auth" search={{next:gridChallengePath(code,sport)}} className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline">Sign in first to save your result</Link>}
          <p className="mt-4 text-xs text-muted-foreground">
            Prefer solo? The{" "}
            <Link to="/play/$sport" params={{ sport }} className="text-primary underline">
              daily grid
            </Link>{" "}
            opens the latest published puzzle.
          </p>
        </div>
      </div>
    </div>
  );
}
