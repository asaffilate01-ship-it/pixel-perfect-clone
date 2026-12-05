import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Swords, Users } from "lucide-react";
import { createRoom, fetchDailyGrid, findRoom } from "@/lib/fanzeno";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isGridSport } from "@/lib/playerJourney";

export const Route = createFileRoute("/compete")({
  validateSearch: (raw: Record<string, unknown>): { sport?: string } =>
    isGridSport(raw["sport"]) ? { sport: raw["sport"] } : {},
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
  const navigate = useNavigate();
  const { prefs, hydrated } = useQuizPrefs();
  const { sport: requestedSport } = Route.useSearch();
  const [chosenSport, setSport] = useState<string | null>(null);
  const sport = chosenSport ?? requestedSport ?? (hydrated && isGridSport(prefs.sport) ? prefs.sport : "football");
  const [code, setCode] = useState("");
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
    if (!user) {
      toast.error("Sign in to host a room.");
      return;
    }
    const grid = gridQuery.data;
    if (!grid) {
      toast.error("No published grid for that sport yet.");
      return;
    }
    setBusy(true);
    try {
      const room = await createRoom(grid.id);
      setCreated({ code: room.code, gridId: grid.id, sport });
      toast.success(`Grid code ${room.code} is ready.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open a room.");
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (code.trim().length < 4) return;
    setBusy(true);
    try {
      const room = await findRoom(code.trim());
      if (!room) {
        toast.error("No room with that code.");
        return;
      }
      await navigate({
        to: "/play/$sport",
        params: { sport: room.sportSlug },
        search: { grid: room.gridId },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not join that room.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <p className="eyebrow">Arena</p>
      <h1 className="mt-3 text-5xl">Challenge a friend</h1>
      <p className="mt-3 max-w-lg text-sm text-muted-foreground">
        Meet in an arcade room for live turns, or share a daily grid with a friend.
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
          <div className="mt-4 flex flex-wrap gap-2">
            {sports.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => { setSport(s.slug); setCreated(null); }}
                className={`rounded-full border px-3 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.12em] ${
                  sport === s.slug
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Button className="mt-5 w-full" onClick={() => void host()} disabled={busy || gridQuery.isPending}>
            Get grid code
          </Button>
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
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              aria-label="Shared grid code"
              placeholder="ABC123"
              maxLength={8}
              className="font-display text-xl tracking-[0.3em]"
            />
            <Button type="submit" variant="secondary" disabled={busy || code.trim().length < 4}>
              Open grid
            </Button>
          </form>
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
