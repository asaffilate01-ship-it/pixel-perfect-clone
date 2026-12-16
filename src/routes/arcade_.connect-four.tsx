import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {LocalTacticalArena} from "@/components/game/LocalTacticalArena";
import {useAuth} from "@/hooks/useAuth";
import {hasPracticeCriteria} from "@/lib/practiceCriteria";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  Flag,
  Handshake,
  SkipForward,
  Sparkles,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EndGameSheet } from "@/components/game/EndGameSheet";
import {
  COLS,
  ROWS,
  connectWinner,
  dropToken,
  chooseConnectFourMove,
  CPU_LEVELS,
  type CpuLevel,
  type MatchResult,
  type Side,
} from "@/lib/matchEngine";
import { DIFFICULTIES, fetchSports } from "@/lib/fanzeno";
import { fetchClueBank } from "@/lib/arcadeQuiz";
import { QuestionCard, type QuestionOutcome } from "@/components/game/QuestionCard";
import { Chip, Label } from "@/components/game/ArcadeSetup";
import { practiceSecondsRemaining, canPracticeAct, type PracticeClock } from "@/lib/practiceSession";

export const Route = createFileRoute("/arcade_/connect-four")({
  validateSearch:(raw:Record<string,unknown>):{session?:"local";game?:"connect-four"|"tic-tac-toe"}=>raw["session"]==="local"?{session:"local",game:raw["game"]==="tic-tac-toe"?"tic-tac-toe":"connect-four"}:{},
  head: ({ match }) => {
    const local = match.search.session === "local";
    const ticTacToe = local && match.search.game === "tic-tac-toe";
    const name = ticTacToe ? "Tic-Tac-Toe" : "Connect Four";
    const title = `${name}${local ? " · Same-device practice" : ""} — Fanzeno Arcade`;
    const description = ticTacToe
      ? "Two players share a device, answer sports prompts and claim three squares in a row."
      : local
        ? "Two players share a device and answer sports prompts to connect four tokens in a row."
        : "Pick a column, answer its sports clue, drop your token. Connect four to win the match.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: ConnectFourPage,
});

const TURN_SECONDS = 30;

/** Finds the indices of a winning four-in-a-row on a gravity board, or an empty array. */
function findWinningCells(board: (Side | null)[], cols = COLS, rows = ROWS): number[] {
  const at = (r: number, c: number) => board[r * cols + c];
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = at(r, c);
      if (!v) continue;
      for (const [dr, dc] of dirs) {
        const cells = [r * cols + c];
        let ok = true;
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols || at(rr, cc) !== v) {
            ok = false;
            break;
          }
          cells.push(rr * cols + cc);
        }
        if (ok) return cells;
      }
    }
  }
  return [];
}

function ConnectFourPage() {
  const {session,game}=Route.useSearch();
  const {user,loading}=useAuth();
  if(session==="local"&&loading)return <div className="mx-auto max-w-xl p-5"><p role="status">Loading local game setup…</p></div>;
  return session==="local"?<LocalTacticalArena key={(user?.id??"guest")+":"+(game??"connect-four")} initialMode={game??"connect-four"} accountId={user?.id}/>:<ConnectFourCpu key={loading?"checking":user?.id??"guest"}/>;
}

function ConnectFourCpu() {
  const {user,loading:authLoading}=useAuth();
  const navigate = useNavigate();
  const [board, setBoard] = useState<(Side | null)[]>(() => Array(COLS * ROWS).fill(null));
  const [turn, setTurn] = useState<Side>("me");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [started, setStarted] = useState(false);
  const [clock, setClock] = useState<PracticeClock>("timed");
  const actionPending = useRef(false);
  const selectionPending=useRef(false);
  const deadline = useRef<number | null>(null);
  const [drawOffered, setDrawOffered] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [seconds, setSeconds] = useState(TURN_SECONDS);
  const [lastIndex, setLastIndex] = useState<number | null>(null);
  const [selectedCol, setSelectedCol] = useState<number | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [sportId, setSportId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState(2);
  const [cpuLevel, setCpuLevel] = useState<CpuLevel>("club");
  const botTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const {
    data: sports,
    isLoading: sportsLoading,
    isError: sportsError,
    refetch: retrySports,
  } = useQuery({ queryKey: ["sports"], queryFn: fetchSports, staleTime: 5 * 60_000 });
  const { data: bank, isPending:bankPending,isError:bankError,refetch:retryBank } = useQuery({
    queryKey: ["clue-bank"],
    queryFn: fetchClueBank,
    staleTime: 5 * 60_000,
  });

  const availableSports=(sports??[]).filter(s=>s.enabled&&(!!user||hasPracticeCriteria(bank,s.id)));
  const questionReady=!authLoading&&!!sportId&&!sportsLoading&&!sportsError&&(!!user||(!bankError&&hasPracticeCriteria(bank,sportId)));
  useEffect(() => {
    if (!started && !availableSports.some(s=>s.id===sportId)) setSportId(availableSports[0]?.id??null);
  }, [sportId,sports,bank,user,started]);

  const reset = () => {
    if (botTimer.current) clearTimeout(botTimer.current);
    botTimer.current = null;
    actionPending.current = false;
    selectionPending.current=false;
    deadline.current = null;
    setStarted(false);
    setConfirmResign(false);
    setHoveredCol(null);
    setBoard(Array(COLS * ROWS).fill(null));
    setTurn("me");
    setResult(null);
    setDrawOffered(false);
    setSeconds(TURN_SECONDS);
    setLastIndex(null);
    setSelectedCol(null);
  };

  // The optional practice clock starts only after explicit Start and uses elapsed wall time.
  useEffect(() => {
    if (!started || result || turn !== "me" || !sportId || clock === "untimed") {
      deadline.current = null;
      return;
    }
    const ends = Date.now() + TURN_SECONDS * 1000;
    deadline.current = ends;
    setSeconds(TURN_SECONDS);
    const tick = () => {
      const left = practiceSecondsRemaining(ends, Date.now());
      setSeconds(left);
      if (left === 0) {
        deadline.current = null;
        actionPending.current = true;
        setSelectedCol(null);
        setResult(current => current ?? { outcome: "loss", reason: "timeout" });
        clearInterval(id);
      }
    };
    const id = setInterval(tick, 250);
    return () => { clearInterval(id); if (deadline.current === ends) deadline.current = null; };
  }, [turn, result, sportId, started, clock]);

  const canAct = () => canPracticeAct(started, turn, !!result, actionPending.current, clock, deadline.current, Date.now());

  useEffect(
    () => () => {
      if (botTimer.current) clearTimeout(botTimer.current);
    },
    [],
  );

  const botReply = (from: (Side | null)[]) => {
    actionPending.current = true;
    setTurn("them");
    botTimer.current = setTimeout(() => {
      botTimer.current = null;
      actionPending.current = false;
      selectionPending.current=false;
      const col = chooseConnectFourMove(from, cpuLevel);
      if (col === null) {
        setResult({ outcome: "draw", reason: "board_full" });
        return;
      }
      const reply = dropToken(from, col, "them")!;
      setBoard(reply.board);
      setLastIndex(reply.index);
      if (connectWinner(reply.board) === "them") setResult({ outcome: "loss", reason: "line" });
      else if (reply.board.every(Boolean)) setResult({ outcome: "draw", reason: "board_full" });
      else setTurn("me");
    }, 650);
  };

  const chooseColumn = (col: number) => {
    if (!canAct() || selectedCol !== null || selectionPending.current) return;
    const move = dropToken(board, col, "me");
    if (!move) {
      toast("That column is full.");
      return;
    }
    selectionPending.current=true;
    setSelectedCol(col);
  };

  const play = (col: number) => {
    if (!canAct()) return;
    const move = dropToken(board, col, "me");
    if (!move) return;
    actionPending.current = true;
    setBoard(move.board);
    setLastIndex(move.index);
    setSelectedCol(null);
    setDrawOffered(false);
    if (connectWinner(move.board) === "me") {
      setResult({ outcome: "win", reason: "line" });
      return;
    }
    if (move.board.every(Boolean)) {
      setResult({ outcome: "draw", reason: "board_full" });
      return;
    }
    botReply(move.board);
  };

  const resolveQuestion = ({ correct, passed }: QuestionOutcome) => {
    if (selectedCol === null || !canAct()) return;
    const col = selectedCol;
    setSelectedCol(null);
    if (correct) {
      play(col);
      return;
    }
    toast(passed ? "Question passed — CPU turn." : "Incorrect — CPU turn.");
    botReply(board);
  };

  const pass = () => {
    if (!canAct() || selectedCol !== null || selectionPending.current) return;
    setSelectedCol(null);
    toast("Turn passed — the CPU will play.");
    botReply(board);
  };

  const offerDraw = () => {
    if (!canAct() || drawOffered || selectedCol !== null || selectionPending.current) return;
    setDrawOffered(true);
    // Resolve immediately to avoid a stale draw callback overtaking another move.
    const mine = board.filter(v => v === "me").length;
    const theirs = board.filter(v => v === "them").length;
    if (theirs <= mine && Math.random() < 0.5) {
      actionPending.current = true;
      setResult({ outcome: "draw", reason: "agreed_draw" });
    } else toast("CPU declined the draw — play on.");
  };

  const filled = board.filter(Boolean).length;
  const winningCells = findWinningCells(board);

  return (
    <div className="connect-four-arena mx-auto min-h-screen w-full max-w-5xl px-3 py-5 sm:px-4 sm:py-8">
      <div className="game-card relative flex items-center justify-between gap-2 overflow-hidden p-3 sm:p-4">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/10 via-surface to-gold/10 opacity-50" />
        <Button asChild variant="ghost" size="sm" className="relative z-10">
          <Link to="/arcade">
            <ChevronLeft className="size-4" /> Arcade
          </Link>
        </Button>
        <div className="relative z-10 text-center">
          <p className="text-[0.6rem] font-black uppercase tracking-[0.22em] text-primary">
            Tactical arena
          </p>
          <h1 className="font-display mt-1 text-3xl sm:text-4xl">Connect Four</h1>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="relative z-10"
          onClick={() => setConfirmResign(true)}
          disabled={!started || !!result || turn !== "me" || selectedCol !== null}
        >
          <Flag className="size-4" /> Resign
        </Button>
      </div>

      <div className="game-card mt-4 flex items-center justify-between gap-2 px-3 py-3 sm:px-5 sm:py-4">
        <PlayerChip label="You" me active={started && turn === "me" && !result} />
        <div className="text-center">
          <p className="font-display text-xl text-gold">VS</p>
          <p
            className={`flex items-center justify-center gap-1 font-mono text-sm tabular-nums ${
              seconds <= 5 ? "text-destructive" : "text-muted-foreground"
            }`}
            aria-live="polite"
          >
            <Timer className="size-3.5" /> {clock === "untimed" ? "Untimed" : `00:${String(seconds).padStart(2,"0")}`}
          </p>
        </div>
        <PlayerChip label="CPU" active={started && turn === "them" && !result} />
      </div>

      <div className="game-card mt-4 p-3 sm:p-4">
        <Label>Question difficulty and sport</Label>
        <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none]">
          {availableSports.map((sport) => (
            <Chip key={sport.id} on={sportId === sport.id} disabled={started} onClick={() => setSportId(sport.id)}>
              {sport.name}
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {DIFFICULTIES.map((d) => (
            <Chip key={d.level} on={difficulty === d.level} disabled={started} onClick={() => setDifficulty(d.level)}>
              {d.label}
            </Chip>
          ))}
        </div>
      </div>

      {!started&&<QuickGameGuide game="connect-four"/>}
      {!started && <div className="mt-4 grid gap-2 sm:grid-cols-2"><Button asChild variant="outline"><Link to="/arcade/connect-four" search={{session:"local"}}>Play on the same device</Link></Button><Button asChild variant="outline"><Link to="/compete">Play in a private room</Link></Button></div>}
      {!started && <div className="panel mt-4 p-4"><p className="text-sm font-bold">Solo vs CPU · Practice match</p><p className="mt-1 text-xs text-muted-foreground">Choose timed or untimed practice. Match results do not change grid ratings; signed-in verified answers may contribute to arcade progression.</p><Label>CPU strength (separate from question difficulty)</Label><div role="group" aria-label="CPU strength" className="mt-2 flex flex-wrap gap-2">{CPU_LEVELS.map(level => <Chip key={level.key} on={cpuLevel===level.key} onClick={()=>setCpuLevel(level.key)}>{level.label}</Chip>)}</div><p role="status" className="mt-2 text-xs text-muted-foreground">{CPU_LEVELS.find(level=>level.key===cpuLevel)?.description}</p><div role="group" aria-label="Practice clock" className="mt-3 flex flex-wrap gap-2"><Chip on={clock==="timed"} onClick={()=>setClock("timed")}>30-second turns</Chip><Chip on={clock==="untimed"} onClick={()=>setClock("untimed")}>Untimed</Chip></div><Button className="mt-3 w-full min-h-11" disabled={!questionReady} onClick={()=>{if(!questionReady)return;actionPending.current=false;setSeconds(TURN_SECONDS);setStarted(true);}}>Start practice match</Button></div>}
      {!started&&!user&&!authLoading&&(bankPending||bankError||!availableSports.length)&&<p role="status" className="mt-3 text-sm text-muted-foreground">{bankPending?"Loading practice criteria…":"No sport-specific practice criteria available."} <button className="min-h-11 text-primary underline" onClick={()=>void retryBank()}>Retry questions</button></p>}
      {sportsError && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-100">
          <span>Sports could not load. Check your connection and try again.</span>
          <Button variant="outline" size="sm" onClick={() => void retrySports()}>
            Try again
          </Button>
        </div>
      )}

      <p role="status" className="game-feedback game-feedback-info mt-4 w-full justify-center">
        <Sparkles className="size-4 text-gold" />
        <span>
          {!started ? "Choose your setup and start when ready." : result
            ? "Practice match over."
            : turn === "me"
              ? selectedCol === null
                ? "Tap an open column to reveal your question"
                : `Column ${selectedCol + 1} selected — answer to drop your token`
              : "CPU is choosing…"}
        </span>
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="min-w-0">
      <div className="game-panel game-panel-accent-primary mt-4 p-3 sm:p-4">
        <div
          className="grid grid-cols-7 gap-1.5"
          role="group"
          aria-label="Choose a Connect Four column"
        >
          {Array.from({ length: COLS }, (_, i) => i).map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => chooseColumn(i)}
              onMouseEnter={() => setHoveredCol(i)}
              onMouseLeave={() => setHoveredCol((c) => (c === i ? null : c))}
              onFocus={() => setHoveredCol(i)}
              onBlur={() => setHoveredCol((c) => (c === i ? null : c))}
              disabled={
                !started || sportsLoading ||
                !sportId ||
                turn !== "me" ||
                !!result ||
                selectedCol !== null ||
                !dropToken(board, i, "me")
              }
              className={`game-tile-pop min-h-12 text-[0.55rem] ${
                selectedCol === i
                  ? "game-tile-reward"
                  : "border-t-4 border-primary/30 text-primary hover:border-primary/60 hover:bg-primary/5"
              }`}
              aria-label={`Choose column ${i + 1}`}
              aria-pressed={selectedCol === i}
            >
              <ChevronDown
                className={`size-4 ${selectedCol === i ? "text-gold-foreground" : "text-primary"}`}
                aria-hidden
              />
              <span>Drop {i + 1}</span>
            </button>
          ))}
        </div>
      </div>

      {started && selectedCol !== null && turn === "me" && !result && (
        <QuestionCard
          modeSlug="connect-four"
          turnKey={`connect-four-${filled}-${selectedCol}`}
          sportId={sportId}
          categoryKey={null}
          difficulty={difficulty}
          bank={bank}
          accentClass="text-primary"
          onResolved={resolveQuestion}
          rewardLabel={(clue) =>
            `Column ${selectedCol + 1} · ${clue ? "hint used" : "answer to drop"}`
          }
        />
      )}

      </div>
      <div className="board-stage mt-5 px-2 pb-8 sm:px-4">
        <div className="relative mx-auto max-w-xl">
          {/* Ghost preview disc floating above the hovered / selected column */}
          <div
            className="pointer-events-none absolute -top-7 left-0 grid w-full grid-cols-7 gap-[1.4%] px-[3%] sm:-top-9"
            aria-hidden
          >
            {Array.from({ length: COLS }, (_, c) => {
              const activeCol = selectedCol ?? hoveredCol;
              const show = started && activeCol === c && turn === "me" && !result && dropToken(board, c, "me");
              return (
                <div key={c} className="grid place-items-center">
                  {show && (
                    <div
                      className={`disc-3d ${turn === "me" ? "disc-red" : "disc-yellow"} aspect-square w-[70%] motion-safe:animate-bounce opacity-60`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div
            className="board-tilt board-rim board-plastic-blue relative aspect-[7/6] p-[2.5%] sm:p-[3%]"
            role="group"
            aria-label="Connect Four board"
          >
            <div className="grid h-full w-full grid-cols-7 gap-[1.4%]">
              {board.map((v, i) => {
                const row = Math.floor(i / COLS);
                const col = i % COLS;
                const isLast = lastIndex === i;
                const isWinning = winningCells.includes(i);
                const isHoveredCol = (selectedCol ?? hoveredCol) === col;
                return (
                  <div
                    key={i}
                    role="img"
                    aria-label={`Row ${row + 1}, column ${col + 1}: ${v === "me" ? "Your token" : v === "them" ? "CPU token" : "Empty"}${isWinning ? ", winning token" : ""}`}
                    className={`board-hole relative aspect-square overflow-hidden transition-colors duration-200 ${
                      isHoveredCol && !v
                        ? "outline outline-2 outline-offset-1 outline-primary/40"
                        : ""
                    }`}
                  >
                    {v && (
                      <div
                        className={`disc-3d absolute inset-[4%] ${v === "me" ? "disc-red" : "disc-yellow"} ${
                          isLast ? "disc-dropping" : ""
                        } ${isWinning ? "ring-4 ring-[var(--color-gold)] motion-safe:animate-pulse" : ""}`}
                        style={
                          isLast
                            ? ({ "--drop-distance": `${(row + 1) * 52}px` } as React.CSSProperties)
                            : undefined
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Legs / feet so the frame stands like the real toy */}
          <div className="pointer-events-none absolute inset-x-0 -bottom-6 flex justify-between px-[8%] sm:-bottom-8">
            <div className="board-rim board-plastic-blue h-6 w-10 rounded-md sm:h-8 sm:w-14" />
            <div className="board-rim board-plastic-blue h-6 w-10 rounded-md sm:h-8 sm:w-14" />
          </div>
          {/* Floor shadow */}
          <div
            className="pointer-events-none absolute inset-x-[6%] -bottom-7 h-4 rounded-[100%] bg-black/30 blur-md sm:-bottom-9 sm:h-5"
            aria-hidden
          />
        </div>
      </div>

      </div>
      <div className="game-panel mt-5 flex flex-wrap items-center justify-center gap-2 p-3">
        <Button
          variant="outline"
          size="sm"
          className="rounded-full border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
          onClick={pass}
          disabled={!started || turn !== "me" || !!result || selectedCol !== null}
        >
          <SkipForward className="size-4" /> Pass turn
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full border-gold/40 text-gold hover:bg-gold/10 hover:text-gold"
          onClick={offerDraw}
          disabled={!started || turn !== "me" || !!result || drawOffered || selectedCol !== null}
        >
          <Handshake className="size-4" /> {drawOffered ? "Draw offered" : "Offer draw"}
        </Button>
        <span className="game-feedback game-feedback-info">
          {filled}/{COLS * ROWS} tokens
        </span>
      </div>

      <AlertDialog open={confirmResign} onOpenChange={setConfirmResign}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resign this match?</AlertDialogTitle>
            <AlertDialogDescription>
              The CPU wins this practice match. Your grid rating will not change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmResign(false);
                if (!canAct()) return;
                actionPending.current = true;
                setResult({ outcome: "loss", reason: "resigned" });
              }}
            >
              Resign
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EndGameSheet
        result={result}
        onRematch={reset}
        onExit={() => void navigate({ to: "/arcade" })}
      />
    </div>
  );
}

function PlayerChip({ label, me, active }: { label: string; me?: boolean; active: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] ${
        active
          ? me
            ? "border-gold/60 bg-gold/15 text-gold-foreground shadow-md shadow-gold/20"
            : "border-destructive/60 bg-destructive/15 text-destructive-foreground shadow-md shadow-destructive/20"
          : "border-border text-muted-foreground"
      }`}
    >
      <span className={`disc-3d ${me ? "disc-red" : "disc-yellow"} size-6`} aria-hidden />
      {label}
      {active && (
        <span
          className={`size-1.5 motion-safe:animate-pulse rounded-full ${me ? "bg-gold" : "bg-destructive"}`}
          aria-hidden
        />
      )}
    </div>
  );
}
