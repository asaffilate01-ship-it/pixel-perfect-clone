import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Lock, Thermometer, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/clue/$sport")({
  head: ({ params }) => {
    const name = params.sport.charAt(0).toUpperCase() + params.sport.slice(1);
    const title = `${name} Clue Ladder — Fanzeno`;
    const description = `Five clues, obscure to obvious. Name the ${name} mystery athlete in as few reveals as you can.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: ClueLadder,
});

type Puzzle = {
  puzzle_id: string;
  sport_name: string;
  scheduled_for: string | null;
  clues: string[];
};

async function fetchClue(sport: string): Promise<Puzzle | null> {
  const { data, error } = await supabase.rpc("fz_clue_today", { p_sport: sport });
  if (error) throw error;
  return (data ?? [])[0] ?? null;
}

function ClueLadder() {
  const { sport } = Route.useParams();
  const { user, loading } = useAuth();
  const {
    data: puzzle,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["clue", sport],
    queryFn: () => fetchClue(sport),
  });

  if (loading || isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-sm text-muted-foreground">
        Loading clues…
      </div>
    );
  }

  if (isError && !puzzle) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16" role="alert">
        <h1 className="text-3xl">Clues unavailable</h1>
        <Button className="mt-4" onClick={() => void refetch()}>
          Retry loading clues
        </Button>
      </section>
    );
  }

  if (!puzzle) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-3xl">No clue ladder yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {sport} has no published puzzle. Try football, cricket or NBA.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Back home</Link>
        </Button>
      </div>
    );
  }

  return (
    <AttemptLoader
      key={`${puzzle.puzzle_id}:${user?.id ?? "guest"}`}
      puzzle={puzzle}
      sport={sport}
      userId={user?.id}
    />
  );
}

type Attempt = { shown: number; guesses: string[]; solved: boolean; version: string | null };
type GameProps = { puzzle: Puzzle; sport: string; userId: string | undefined };
const fresh: Attempt = { shown: 1, guesses: [], solved: false, version: null };

function AttemptLoader(props: GameProps) {
  const { puzzle, userId } = props;
  const saved = useQuery({
    queryKey: ["clue-attempt", puzzle.puzzle_id, userId],
    enabled: Boolean(userId),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async (): Promise<Attempt> => {
      const { data, error } = await supabase
        .from("clue_attempts")
        .select("clues_revealed, guesses, solved, updated_at")
        .eq("puzzle_id", puzzle.puzzle_id)
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return fresh;
      return {
        shown: Math.max(1, Math.min(puzzle.clues.length, data.clues_revealed)),
        guesses: Array.isArray(data.guesses)
          ? data.guesses.filter((g): g is string => typeof g === "string")
          : [],
        solved: data.solved,
        version: data.updated_at,
      };
    },
  });
  if (userId && saved.isError)
    return (
      <section className="mx-auto max-w-xl px-4 py-12" role="alert">
        <h1 className="text-3xl">Your saved ladder could not be loaded</h1>
        <Button className="mt-4" onClick={() => void saved.refetch()}>
          Retry
        </Button>
      </section>
    );
  if (userId && (saved.isFetching || !saved.data))
    return (
      <p role="status" className="mx-auto max-w-xl px-4 py-12">
        Loading your ladder…
      </p>
    );
  return (
    <LadderGame {...props} initial={saved.data ?? fresh} reload={() => void saved.refetch()} />
  );
}

function LadderGame({
  puzzle,
  sport,
  userId,
  initial,
  reload,
}: GameProps & { initial: Attempt; reload: () => void }) {
  const [attempt, setAttempt] = useState(initial);
  const [guess, setGuess] = useState("");
  const [hint, setHint] = useState("");
  const [answer, setAnswer] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { shown, solved, guesses } = attempt;
  const misses = solved ? guesses.slice(0, -1) : guesses;
  const score = (6 - shown) * 100;
  const canReveal = shown < puzzle.clues.length;

  const play = async (reveal: boolean) => {
    const entry = guess.trim();
    if (lock.current || solved || conflict || (reveal ? !canReveal : !entry)) return;
    lock.current = true;
    setBusy(true);
    try {
      let correct = false;
      let feedback = "";
      let displayName = "";
      if (!reveal) {
        const { data, error } = await supabase.rpc("fz_clue_guess", {
          p_puzzle: puzzle.puzzle_id,
          p_guess: entry,
        });
        if (error) throw error;
        const result = data as { correct: boolean; hint?: string; answer?: string };
        if (
          typeof result?.correct !== "boolean" ||
          result.hint === "That puzzle is not available."
        ) {
          throw new Error("This puzzle could not be checked. Refresh to load the current ladder.");
        }
        correct = result.correct;
        feedback = result.hint ?? "";
        displayName = result.answer ?? entry;
      }
      const next: Attempt = {
        guesses: reveal ? guesses : [...guesses, entry],
        shown: !correct && canReveal ? shown + 1 : shown,
        solved: correct,
        version: attempt.version,
      };
      if (userId) {
        const row = {
          user_id: userId,
          puzzle_id: puzzle.puzzle_id,
          guesses: next.guesses,
          clues_revealed: next.shown,
          solved: correct,
          score: correct ? score : 0,
          completed_at: correct ? new Date().toISOString() : null,
        };
        const table = supabase.from("clue_attempts");
        const write = attempt.version
          ? table
              .update(row)
              .eq("user_id", userId)
              .eq("puzzle_id", puzzle.puzzle_id)
              .eq("updated_at", attempt.version)
          : table.insert(row);
        const { data, error } = await write.select("updated_at").maybeSingle();
        if (error?.code === "23505" || (!error && !data)) {
          setConflict(true);
          return;
        }
        if (error || !data) throw new Error("Could not save your turn. Try again.");
        next.version = data.updated_at;
      }
      setAttempt(next);
      if (!reveal) {
        setHint(feedback);
        setAnswer(displayName);
        setGuess("");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not check your guess. Try again.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <div className="panel flex items-start justify-between gap-4 border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-5 sm:p-7">
        <div>
          <p className="eyebrow">Daily clue ladder</p>
          <h1 className="mt-2 text-4xl">{puzzle.sport_name}</h1>
          {puzzle.scheduled_for && (
            <p className="mt-2 text-sm text-muted-foreground">
              Puzzle date · <time dateTime={puzzle.scheduled_for}>{puzzle.scheduled_for}</time>
            </p>
          )}
        </div>
        <div className="text-right">
          <span className="font-display text-4xl text-gold">{score}</span>
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            {solved ? "Points earned" : "Points on offer"}
          </p>
        </div>
      </div>

      <QuickGameGuide game="clue-ladder"/>
      <h2 className="mt-8 text-3xl">Who is the athlete?</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        A miss or a reveal opens the next clue and costs 100 points.
      </p>

      <p aria-live="polite" className="mt-5 text-sm font-bold text-primary">
        Clue {shown} of {puzzle.clues.length}
      </p>
      <ol className="mt-2 space-y-2">
        {puzzle.clues.map((clue, i) => {
          const open = i < shown;
          return (
            <li
              key={clue}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                open ? "border-border bg-surface/70" : "border-border/50 bg-background/40"
              }`}
            >
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold ${
                  open ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                {i + 1}
              </span>
              <span
                className={`flex-1 text-sm font-semibold ${open ? "" : "text-muted-foreground"}`}
              >
                {open ? clue : "Clue locked"}
              </span>
              {!open && <Lock className="size-4 text-muted-foreground" />}
            </li>
          );
        })}
      </ol>

      {hint && !solved && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs font-semibold"
        >
          <Thermometer className="size-4 text-gold" />
          {hint}
        </div>
      )}

      {solved ? (
        <div className="panel mt-6 p-6 text-center">
          <Trophy className="mx-auto size-7 text-gold" />
          <p className="mt-3 font-display text-3xl">{answer || guesses.at(-1) || "Solved"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Solved with {shown} clue{shown > 1 ? "s" : ""} revealed · {score} points
          </p>
          <Button asChild className="mt-5">
            <Link to="/play/$sport" params={{ sport }}>
              Play the daily grid
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <form
            className="mt-6 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void play(false);
            }}
          >
            <Input
              aria-label="Athlete name"
              className="min-h-11 min-w-40 flex-1"
              disabled={busy || conflict}
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="Type an athlete's name…"
            />
            <Button type="submit" className="min-h-11" disabled={busy || conflict || !guess.trim()}>
              {busy ? "Checking…" : "Guess"}
            </Button>
          </form>
          <button
            type="button"
            disabled={!canReveal || busy || conflict}
            onClick={() => void play(true)}
            className="mt-3 min-h-11 w-full rounded-xl border border-border disabled:opacity-60 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground hover:text-foreground"
          >
            {canReveal ? "Reveal next clue (−100 points)" : "All clues revealed"}
          </button>
        </>
      )}

      {conflict && (
        <div role="alert" className="panel mt-4 p-4">
          This ladder changed in another session.{" "}
          <Button onClick={reload}>Load saved progress</Button>
        </div>
      )}
      {misses.length > 0 && (
        <p className="mt-5 text-xs text-muted-foreground">Tried: {misses.join(", ")}</p>
      )}
      {!userId && (
        <p className="mt-4 text-xs text-muted-foreground">
          <Link to="/auth" search={{next: `/clue/${encodeURIComponent(sport)}`}} className="text-primary underline">
            Sign in
          </Link>{" "}
          to save your clue ladder results.
        </p>
      )}
    </div>
  );
}
