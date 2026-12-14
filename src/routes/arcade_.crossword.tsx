import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { QuickGameGuide } from "@/components/game/QuickGameGuide";
import {
  Check,
  ChevronLeft,
  Lightbulb,
  LoaderCircle,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SideAdRail, TopAdBanner } from "@/components/site/AdSlots";
import { reserveCrossword, type CrosswordEntry as Entry } from "@/lib/arcadeContent";
import { DIFFICULTIES } from "@/lib/fanzeno";
import { Chip } from "@/components/game/ArcadeSetup";

export const Route = createFileRoute("/arcade_/crossword")({
  head: () => ({
    meta: [
      { title: "Sports Crossword — Fanzeno Arcade" },
      { name: "description", content: "Solve a colourful sports crossword from verified clues." },
    ],
  }),
  component: CrosswordPage,
});

const FALLBACK_ENTRIES: Entry[] = [
  {
    answer: "SKI",
    clue: "One piece of equipment used to glide across snow",
    row: 2,
    col: 4,
    vertical: true,
  },
  { answer: "WICKET", clue: "A dismissal target in cricket", row: 3, col: 1 },
  { answer: "TENNIS", clue: "Sport played at Wimbledon", row: 3, col: 6, vertical: true },
  { answer: "ARENA", clue: "A venue for indoor sporting contests", row: 5, col: 3 },
  { answer: "PIT", clue: "Where a racing car stops for service", row: 7, col: 5 },
];

/** Distinct offline practice grids, used only when the verified online pool is unavailable. */
const OFFLINE_PUZZLES: { size: number; label: string; entries: Entry[] }[] = [
  { size: 9, label: "Mixed sports", entries: FALLBACK_ENTRIES },
  {
    size: 9, label: "Sports basics",
    entries: [
      { answer: "RUGBY", clue: "A sport with tries, conversions and scrums", row: 3, col: 2 },
      { answer: "RUN", clue: "A cricket score or a short sprint", row: 3, col: 2, vertical: true },
      { answer: "USA", clue: "Three-letter abbreviation for the United States", row: 3, col: 3, vertical: true },
      { answer: "GOAL", clue: "A scoring target in football and hockey", row: 3, col: 4, vertical: true },
      { answer: "BOX", clue: "What a boxer does in the ring", row: 3, col: 5, vertical: true },
      { answer: "YARD", clue: "Three-foot distance unit used in gridiron football", row: 3, col: 6, vertical: true },
    ],
  },
  {
    size: 9, label: "Race day",
    entries: [
      { answer: "TRACK", clue: "Surface on which a motor or running race takes place", row: 2, col: 3 },
      { answer: "TRY", clue: "Five-point score in rugby union", row: 2, col: 3, vertical: true },
      { answer: "RACE", clue: "A contest to finish first", row: 2, col: 4, vertical: true },
      { answer: "ACE", clue: "A serve the opponent cannot touch in tennis", row: 2, col: 5, vertical: true },
      { answer: "CUP", clue: "A trophy often awarded to tournament winners", row: 2, col: 6, vertical: true },
      { answer: "KICK", clue: "A method of striking a ball with the foot", row: 2, col: 7, vertical: true },
    ],
  },
];

function cellKey(row: number, col: number) {
  return `${row}:${col}`;
}

function CrosswordPage() {
  const [entries, setEntries] = useState(FALLBACK_ENTRIES);
  const [size, setSize] = useState(9);
  const [difficulty, setDifficulty] = useState(2);
  const [puzzleLabel, setPuzzleLabel] = useState("Mixed sports");
  const [loadingPuzzle, setLoadingPuzzle] = useState(true);
  const [loadNotice, setLoadNotice] = useState<string | null>(null);
  const [puzzleVersion, setPuzzleVersion] = useState(0);
  const cells = useMemo(() => {
    const result = new Map<string, { letter: string; entries: number[] }>();
    entries.forEach((entry, entryIndex) => {
      [...entry.answer].forEach((letter, offset) => {
        const row = entry.row + (entry.vertical ? offset : 0);
        const col = entry.col + (entry.vertical ? 0 : offset);
        const key = cellKey(row, col);
        const previous = result.get(key);
        result.set(key, { letter, entries: [...(previous?.entries ?? []), entryIndex] });
      });
    });
    return result;
  }, [entries]);
  const clueNumbers = useMemo(() => {
    const starts = [...new Set(entries.map((entry) => cellKey(entry.row, entry.col)))].sort(
      (a, b) => {
        const [ar = 0, ac = 0] = a.split(":").map(Number);
        const [br = 0, bc = 0] = b.split(":").map(Number);
        return ar - br || ac - bc;
      },
    );
    const byCell = new Map(starts.map((key, index) => [key, index + 1]));
    return entries.map((entry) => byCell.get(cellKey(entry.row, entry.col)) ?? 0);
  }, [entries]);
  const [letters, setLetters] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [hints, setHints] = useState<Set<number>>(new Set());

  useEffect(() => {
    let live = true;
    setLoadingPuzzle(true);
    setLoadNotice(null);
    setLetters({});
    setHints(new Set());
    setChecked(false);
    void reserveCrossword(difficulty)
      .then((puzzle) => {
        if (!live) return;
        if (puzzle?.entries.length) {
          setEntries(puzzle.entries);
          setSize(puzzle.size);
          setPuzzleLabel(puzzle.sportLabel);
        } else {
          const offline = OFFLINE_PUZZLES[puzzleVersion % OFFLINE_PUZZLES.length]!;
          setEntries(offline.entries);
          setSize(offline.size);
          setPuzzleLabel(offline.label);
          setLoadNotice("Verified puzzles are still being populated; showing offline practice.");
        }
      })
      .catch(() => {
        if (!live) return;
        const offline = OFFLINE_PUZZLES[puzzleVersion % OFFLINE_PUZZLES.length]!;
        setEntries(offline.entries);
        setSize(offline.size);
        setPuzzleLabel(offline.label);
        setLoadNotice("Offline practice puzzle. Scores are not sent to the ranked question bank.");
      })
      .finally(() => live && setLoadingPuzzle(false));
    return () => {
      live = false;
    };
  }, [difficulty, puzzleVersion]);

  const correct = [...cells].filter(([key, cell]) => letters[key] === cell.letter).length;
  const complete = correct === cells.size;
  const filled = [...cells.keys()].filter((key) => Boolean(letters[key])).length;
  // Do not leak correctness through live score changes as the player types.
  const score = checked ? Math.max(0, correct * 100 - hints.size * 150) : 0;

  const revealHint = (entryIndex: number) => {
    if (hints.has(entryIndex)) return;
    const entry = entries[entryIndex];
    if (!entry) return;
    const offset = [...entry.answer].findIndex((_, index) => {
      const key = cellKey(
        entry.row + (entry.vertical ? index : 0),
        entry.col + (entry.vertical ? 0 : index),
      );
      return !letters[key];
    });
    if (offset < 0) return;
    const key = cellKey(
      entry.row + (entry.vertical ? offset : 0),
      entry.col + (entry.vertical ? 0 : offset),
    );
    const letter = entry.answer[offset] ?? "";
    setLetters((current) => ({ ...current, [key]: letter }));
    setHints((current) => new Set(current).add(entryIndex));
    setChecked(false);
  };

  const reset = () => {
    setLetters({});
    setHints(new Set());
    setChecked(false);
  };

  const newPuzzle = () => {
    reset();
    setPuzzleVersion((value) => value + 1);
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-4 sm:py-9">
      <SideAdRail placement="arcade-crossword" />
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to arcade" asChild>
          <Link to="/arcade">
            <ChevronLeft className="size-5" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Fanzeno arcade</p>
          <h1 className="mt-1 truncate text-3xl sm:text-5xl">Sports Crossword</h1>
        </div>
        <Puzzle className="size-8 text-primary" />
      </div>
      <QuickGameGuide game="crossword-quiz"/>
      <TopAdBanner placement="arcade-crossword" />

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="panel overflow-hidden p-3 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[.16em] text-primary">
                {puzzleLabel} · {DIFFICULTIES.find((item) => item.level === difficulty)?.label}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tap a square and type. Intersections share letters.
              </p>
            </div>
            <div className="game-score-ring shrink-0">
              <div className="game-score-ring-inner text-center">
                <p className="font-display text-xl text-primary">{checked ? score : filled}</p>
                <p className="text-[.5rem] font-black uppercase tracking-wider text-muted-foreground">
                  {checked ? "pts" : `/${cells.size} filled`}
                </p>
              </div>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {DIFFICULTIES.map((item) => (
              <Chip
                key={item.level}
                on={difficulty === item.level}
                onClick={() => {
                  reset();
                  setDifficulty(item.level);
                }}
              >
                {item.label}
              </Chip>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={newPuzzle}
              disabled={loadingPuzzle}
              className="ml-auto"
            >
              {loadingPuzzle ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}{" "}
              New puzzle
            </Button>
          </div>
          {loadNotice && (
            <p className="mb-3 rounded-xl bg-gold/10 px-3 py-2 text-xs text-muted-foreground">
              {loadNotice}
            </p>
          )}

          <div className="board-stage mb-8 mt-2">
            <div className="board-tilt board-rim board-wood mx-auto w-full max-w-xl p-3 sm:p-4">
              <div
                className="grid aspect-square w-full gap-1 sm:gap-1.5"
                style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: size * size }, (_, index) => {
                  const row = Math.floor(index / size);
                  const col = index % size;
                  const key = cellKey(row, col);
                  const cell = cells.get(key);
                  if (!cell) return <div key={key} className="tile-pocket" />;
                  const wrong = checked && letters[key] && letters[key] !== cell.letter;
                  const right = checked && letters[key] === cell.letter;
                  const startingEntries = entries
                    .map((entry, entryIndex) => ({ entry, entryIndex }))
                    .filter(({ entry }) => entry.row === row && entry.col === col);
                  const firstStart = startingEntries[0];
                  const number = firstStart ? (clueNumbers[firstStart.entryIndex] ?? 0) : 0;
                  return (
                    <div key={key} className="relative">
                      {number > 0 && (
                        <span className="pointer-events-none absolute left-0 top-0 z-10 flex min-w-4 items-center justify-center gap-px rounded-br-md bg-primary px-0.5 py-px text-[0.48rem] font-black leading-none text-primary-foreground shadow-sm sm:min-w-5 sm:text-[0.58rem]">
                          {number}
                          <span aria-hidden="true" className="text-[0.4rem] opacity-85">
                            {startingEntries.length > 1
                              ? "↕"
                              : firstStart?.entry.vertical
                                ? "↓"
                                : "→"}
                          </span>
                        </span>
                      )}
                      <input
                        value={letters[key] ?? ""}
                        disabled={loadingPuzzle}
                        maxLength={1}
                        aria-label={`${number > 0 ? `Clue ${number}, ` : ""}crossword row ${row + 1}, column ${col + 1}`}
                        onChange={(event) => {
                          const value = event.target.value.toUpperCase().replace(/[^A-Z]/g, "");
                          setLetters((current) => ({ ...current, [key]: value }));
                          setChecked(false);
                        }}
                        className={`tile-ivory size-full min-h-0 min-w-0 border-0 text-center font-display text-lg uppercase outline-none sm:text-3xl ${
                          wrong ? "tile-ivory-wrong" : right ? "tile-ivory-correct" : ""
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={loadingPuzzle} onClick={() => setChecked(true)} className="flex-1 sm:flex-none">
              <Check className="mr-2 size-4" /> Check answers
            </Button>
            <Button variant="outline" onClick={reset}>
              <RotateCcw className="mr-2 size-4" /> Reset
            </Button>
          </div>
          {checked && (
            <div
              className={`mt-4 rounded-2xl border p-4 ${complete ? "border-gold bg-gold/10" : "border-primary/30 bg-primary/5"}`}
            >
              <p className="flex items-center gap-2 font-black">
                {complete && <Trophy className="size-5 text-gold" />}
                {complete ? "Crossword complete!" : `${correct} of ${cells.size} letters correct`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Hints cost 150 points, so solve unaided for the best score.
              </p>
            </div>
          )}
        </section>

        <aside className="space-y-5">
          {([false, true] as const).map((vertical) => (
            <section key={vertical ? "down" : "across"} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-lg bg-primary text-xs font-black text-primary-foreground">
                  {vertical ? "↓" : "→"}
                </span>
                <p className="eyebrow">{vertical ? "Down" : "Across"}</p>
              </div>
              {entries
                .map((entry, index) => ({ entry, index }))
                .filter(({ entry }) => Boolean(entry.vertical) === vertical)
                .map(({ entry, index }) => (
                  <div
                    key={`${entry.answer}-${index}`}
                    className="game-card game-tile-pop flex gap-3 p-4"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-xs font-black text-primary">
                      {clueNumbers[index]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{entry.clue}</p>
                      <p className="mt-1 text-[.65rem] font-black uppercase tracking-wider text-muted-foreground">
                        {entry.answer.length} letters
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => revealHint(index)}
                      aria-label={`Hint for clue ${clueNumbers[index]}`}
                      className="self-start rounded-lg p-2 text-gold hover:bg-gold/10"
                    >
                      <Lightbulb className="size-4" />
                    </button>
                  </div>
                ))}
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
}
