import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Share2, Swords, Users } from "lucide-react";
import { createRoom, fetchDailyGrid, findRoom } from "@/lib/fanzeno";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isGridSport } from "@/lib/playerJourney";
import { gridChallengePath, normalizeGridCode } from "@/lib/competitiveView";
import { createActionGate } from "@/lib/resumePlay";

export const Route = createFileRoute("/compete")({
  validateSearch: (raw: Record<string, unknown>): { sport?: string; code?: string } => ({
    ...(isGridSport(raw["sport"]) ? { sport: raw["sport"] } : {}),
    ...(normalizeGridCode(raw["code"]) ? { code: normalizeGridCode(raw["code"]) } : {}),
  }),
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
  const { user } = useAuth();
  return <ChallengeSession key={user?.id ?? "guest"} />;
}

function ChallengeSession() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { prefs, hydrated } = useQuizPrefs();
  const { sport: requestedSport, code: invited } = Route.useSearch();
  const [chosenSport, setSport] = useState<string | null>(null);
  const sport = chosenSport ?? requestedSport ?? (hydrated && isGridSport(prefs.sport) ? prefs.sport : "football");
  const [code, setCode] = useState(invited ?? "");
  const [joinError, setJoinError] = useState("");
  const [gate] = useState(createActionGate);
  useEffect(() => { setCode(invited ?? ""); setJoinError(""); }, [invited]);
  const [created, setCreated] = useState<{ code: string; gridId: string; sport: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const competitionId = prefs.sport === sport ? prefs.competitionId : null;
  const gridQuery = useQuery({
    queryKey: ["daily-grid", sport, competitionId],
    queryFn: () => fetchDailyGrid(sport, { competitionId }),
  });

  const host = async () => {
    if (loading || !user || gate.isBusy() || gridQuery.isError) return;
    const grid = gridQuery.data;
    if (!grid) {
      toast.error("No published grid for that sport yet.");
      return;
    }
    if (!gate.acquire()) return;
    setBusy(true);
    try {
      const room = await createRoom(grid.id);
      if (!room || !normalizeGridCode(room.code)) throw new Error("The shared grid code could not be confirmed.");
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
    if (loading || gate.isBusy()) return;
    const clean = normalizeGridCode(code);
    if (!clean) { setJoinError("Enter a complete FZ code, such as FZ-9K2P."); return; }
    if (!gate.acquire()) return;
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
        search: { grid: room.gridId },
      });
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : "Could not open the shared grid. Try again.");
    } finally {
      gate.release();
      setBusy(false);
    }
  };

  const shareChallenge = async () => {
    if (!created) return;
    const path = gridChallengePath(created.code);
    if (!path) return;
    const url = new URL(path, window.location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: "Fanzeno grid challenge", text: "Solve the same sports grid and compare your results.", url }); return; } catch (error) { if (error instanceof Error && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast.success("Challenge link copied"); } catch { toast("Copy the room code shown on screen instead."); }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-10">
      <p className="eyebrow">Arena</p>
      <h1 className="mt-3 text-5xl">Challenge a friend</h1>
      <p className="mt-3 max-w-lg text-sm text-muted-foreground">
        Meet in an arcade room for live turns, or share a daily grid to solve independently. Shared grids are not live ranked duels.
      </p>

      <Link to="/arcade/rooms" className="play-lane mt-6">
        <Users />
        <span>
          <strong>Live arcade rooms</strong>
          <small>Quiz Ludo, Snakes &amp; Ladders and Sports Mastermind</small>
        </span>
      </Link>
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
          <p className="mt-2 text-xs text-muted-foreground">Both players receive the same puzzle. Compare results after playing.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {sports.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => { setSport(s.slug); setCreated(null); }}
                disabled={busy}
                aria-pressed={sport === s.slug}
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
          {gridQuery.isError && <p role="alert" className="mt-3 text-sm">Grid unavailable. <button className="min-h-11 text-primary underline" onClick={() => void gridQuery.refetch()}>Retry</button></p>}
          {!gridQuery.isPending && !gridQuery.isError && !gridQuery.data && <p className="mt-3 text-sm text-muted-foreground">No published grid for this selection.</p>}
          {!loading && !user ? <Button asChild className="mt-5 w-full"><Link to="/auth" search={{ next: "/compete?sport=" + encodeURIComponent(sport) }}>Sign in to create a challenge</Link></Button> : <Button className="mt-5 w-full" onClick={() => void host()} disabled={loading || busy || gridQuery.isPending || gridQuery.isError || !gridQuery.data}>{busy ? "Working…" : "Get grid code"}</Button>}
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
              <Button className="mt-3 w-full min-h-11" onClick={() => void shareChallenge()}><Share2 className="size-4" /> Share challenge link</Button>
              <Link
                to="/play/$sport"
                params={{ sport: created.sport }}
                search={{ grid: created.gridId }}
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
          {invited && <p role="status" className="mt-2 text-sm text-primary">Challenge received. Open the grid when ready.</p>}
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
              placeholder="FZ-9K2P"
              maxLength={12}
              className="min-w-0 flex-1 font-display text-xl tracking-[0.3em]"
            />
            <Button type="submit" variant="secondary" disabled={loading || busy || !normalizeGridCode(code)}>
              Open grid
            </Button>
          </form>
          {joinError && <p id="shared-grid-error" role="alert" className="mt-2 text-sm text-destructive">{joinError}</p>}
          {!loading && !user && normalizeGridCode(code) && <Link to="/auth" search={{ next: gridChallengePath(code) ?? "/compete" }} className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline">Sign in to save your result</Link>}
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
