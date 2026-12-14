import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {gridIdOrUndefined,gridDifficulty,validGridCriteria,gameSessionKey,createGameOperationGate,BATTLE_STALEMATE_TURNS,nextUnclaimedTurns} from "@/lib/gridSessionSafety";
import {isGridSport} from "@/lib/playerJourney";
import { DailyGridShare } from "@/components/game/DailyGridShare";
import { DailyGridArchive } from "@/components/game/DailyGridArchive";
import { gridSignInPath } from "@/lib/competitiveHub";
import { GridAnswerReport } from "@/components/game/GridAnswerReport";
import { rejectedGuesses, reportSquare } from "@/lib/gridReports";
import { hasLine, pickCpuAnswer, type Owner } from "@/lib/gridCpu";
import { hasRejectedAnswer, rememberRejectedAnswer } from "@/lib/gridBattleRetry";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Cpu,
  Eye,
  Infinity as InfinityIcon,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Smartphone,
  X,
} from "lucide-react";
import { CriterionGlyph } from "@/components/game/CriterionGlyph";
import {
  BASE_POINTS,
  checkGuess,
  difficultyMeta,
  emptyBoard,
  fetchDailyGrid,
  fetchGridById,
  fetchMyGame,
  fetchReveal,
  generateEndlessGrid,
  submitGuess,
  type CellState,
  type PlayMode,
} from "@/lib/fanzeno";
import { scopeLabel, useQuizPrefs } from "@/lib/quizPrefs";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type PlaySearch = {
  square?: number | undefined;
  mode?: PlayMode;
  grid?: string;
  difficulty?: number;
  invalidGrid?: true;
};

const MODES: PlayMode[] = ["daily", "endless", "pass", "cpu"];

export const Route = createFileRoute("/play/$sport")({
  validateSearch: (raw: Record<string, unknown>): PlaySearch => {
    const out: PlaySearch = {};
    if (MODES.includes(raw["mode"] as PlayMode)) out.mode = raw["mode"] as PlayMode;
    const grid=gridIdOrUndefined(raw["grid"]);
    if(grid){out.grid=grid;out.square=reportSquare(raw["square"]);}
    else if(raw["grid"]!==undefined||raw["invalidGrid"]===true)out.invalidGrid=true;
    const d=gridDifficulty(raw["difficulty"]);
    if(d!==undefined)out.difficulty=d;
    return out;
  },
  head: ({ params }) => {
    const name = params.sport.charAt(0).toUpperCase() + params.sport.slice(1);
    const title = `${name} grid — Fanzeno`;
    const description = `Fill all nine squares of the ${name} knowledge grid. Play the daily puzzle, endless verified grids, or battle a friend or the CPU.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: PlayPage,
});

function PlayPage() {
  const {sport}=Route.useParams();const search=Route.useSearch();
  const {user,loading}=useAuth();const {prefs,hydrated}=useQuizPrefs();
  const mode=search.mode??"daily";
  if(loading||!hydrated)return <PageShell><p role="status">Loading your game setup…</p></PageShell>;
  if(search.invalidGrid)return <PageShell><h1 className="text-3xl">Invalid puzzle link</h1><p className="mt-3 text-sm">Choose a new game rather than using this incomplete link.</p><Button asChild className="mt-4"><Link to="/arcade">Back to games</Link></Button></PageShell>;
  if(!isGridSport(sport))return <PageShell><h1 className="text-3xl">Choose a supported grid sport</h1><p className="mt-3 text-sm">Daily grids and grid battles currently support Football, Cricket and NBA.</p><Button asChild className="mt-4"><Link to="/">Choose a sport</Link></Button><Button asChild variant="outline" className="mt-4 ml-2"><Link to="/arcade">Other games</Link></Button></PageShell>;
  if(mode==="endless"&&!user)return <PageShell><h1 className="text-3xl">Sign in to play Endless</h1><p className="mt-3 text-sm">An account is needed to generate and save your verified grids.</p><Button asChild className="mt-4"><Link to="/endless/$sport" params={{sport}} search={{difficulty:search.difficulty??2}}>Open Endless setup</Link></Button></PageShell>;
  if(mode==="endless"&&!search.grid)return <PageShell><h1 className="text-3xl">Choose an Endless grid</h1><Button asChild className="mt-4"><Link to="/endless/$sport" params={{sport}} search={{difficulty:search.difficulty??2}}>Generate a grid</Link></Button></PageShell>;
  return <PlaySession key={gameSessionKey({sport,mode,grid:search.grid??null,account:user?.id??null,competition:prefs.sport===sport?prefs.competitionId:null,...(search.difficulty!==undefined?{difficulty:search.difficulty}:{})})}/>;
}
function PlaySession() {
  const { sport } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const mode: PlayMode = search.mode ?? "daily";
  const battle = mode === "pass" || mode === "cpu";
  const persisted = mode === "daily" || mode === "endless";
  const { user } = useAuth();
  const { prefs, hydrated } = useQuizPrefs();

  const [board, setBoard] = useState<CellState[]>(emptyBoard);
  const [owners, setOwners] = useState<(Owner | undefined)[]>(() => Array(9).fill(undefined));
  const [turn, setTurn] = useState<Owner>("p1");
  const [winner, setWinner] = useState<Owner | "draw" | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [guess, setGuess] = useState("");
  const [pending, setPending] = useState(false);
  const [points, setPoints] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [revealed, setRevealed] = useState<Record<number, string[]> | null>(null);
  const [failedAnswers, setFailedAnswers] = useState<Record<number, string[]>>({});
  const roundVersion = useRef(0);
  const pendingVersion = useRef<number | null>(null);
  const [cpuError, setCpuError] = useState("");
  const answerBank = useRef<Record<number, string[]> | null>(null);
  const cpuGate=useRef(createGameOperationGate()),generationGate=useRef(createGameOperationGate()),revealGate=useRef(createGameOperationGate());
  const [cpuBusy,setCpuBusy]=useState(false),[revealBusy,setRevealBusy]=useState(false),[unclaimedTurns,setUnclaimedTurns]=useState(0),[stalemate,setStalemate]=useState(false);
  const [confirmChange,setConfirmChange]=useState<"restart"|"new-grid"|null>(null);

  const competitionId = prefs.sport === sport ? prefs.competitionId : null;
  const gridQuery = useQuery({
    queryKey:["play-grid",sport,search.grid??"daily",competitionId,user?.id??"guest",mode],
    queryFn:async()=>{
      const selected=search.grid?await fetchGridById(search.grid):await fetchDailyGrid(sport,{competitionId});
      if(!selected||selected.sport.slug!==sport)return null;
      if(!validGridCriteria(selected.rows,selected.cols))throw Error("This puzzle has incomplete criteria.");
      return {...selected,scopeFallback:"scopeFallback" in selected?selected.scopeFallback===true:false};
    },
    // Loading a board is read-only. Never replace an active puzzle on focus,
    // reconnect, or background query refresh. New grids require player action.
    enabled:hydrated,staleTime:Infinity,gcTime:0,refetchOnWindowFocus:false,refetchOnReconnect:false,refetchOnMount:false,
  });
  const grid = gridQuery.data;
  const difficulty = difficultyMeta(battle?search.difficulty??grid?.difficulty??2:grid?.difficulty??2);

  const saveKey = persisted && user && grid ? `${user.id}/${grid.id}/${mode}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [closed, setClosed] = useState(false);
  const [savedMoves, setSavedMoves] = useState(0);
  const [savedScore, setSavedScore] = useState(0);
  const gridId = grid?.id;
  const userId = user?.id;

  const resetLocal = () => {
    roundVersion.current++;
    pendingVersion.current = null;
    setPending(false);
    setGuess("");
    setCpuError("");
    setActive(null);
    setClosed(false);
    setSavedMoves(0);
    setBoard(emptyBoard());
    setOwners(Array(9).fill(undefined));
    setTurn("p1");
    setWinner(null);
    setRevealed(null);
    setFailedAnswers({});
    setPoints(0);
    answerBank.current = null;
    cpuGate.current.invalidate();generationGate.current.invalidate();revealGate.current.invalidate();
    setCpuBusy(false);setGenerating(false);setRevealBusy(false);setUnclaimedTurns(0);setStalemate(false);setConfirmChange(null);setSavedScore(0);
  };

  useEffect(() => {
    resetLocal();
    return () => { roundVersion.current++;cpuGate.current.invalidate();generationGate.current.invalidate();revealGate.current.invalidate(); };
  }, [sport, gridId, userId, mode]);

  // Restore a signed-in player's progress (daily / endless only).
  useEffect(() => {
    setLoadedKey(null);
    setLoadError(false);
    if (!gridId || !userId || !saveKey) return;
    let cancelled = false;
    void fetchMyGame(gridId, userId, mode === "endless" ? "endless" : "daily").then((game) => {
      if (cancelled) return;
      setLoadedKey(saveKey);
      setClosed(game?.status === "completed" || game?.status === "abandoned");
      setSavedMoves(game?.moves.length ?? 0);
      setSavedScore(game?.score ?? 0);
      const next = emptyBoard();
      for (const move of game?.moves ?? []) {
        next[move.cell_index] = {
          guess: move.guess,
          athlete: move.accepted ? move.guess : undefined,
          status: move.accepted ? "correct" : "wrong",
        };
      }
      setBoard(next);
      setPoints(game?.points ?? 0);
    }).catch(() => {
      if (!cancelled) setLoadError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [gridId, userId, saveKey, mode, reload]);

  const reviewable = rejectedGuesses(board, failedAnswers);
  const filled = board.filter((c) => c.status !== "empty").length;
  const correct = saveKey ? savedScore : board.filter((c) => c.status === "correct").length;
  const guessesLeft = Math.max(0, 9 - (saveKey ? savedMoves : filled));
  const finished = battle ? winner !== null : closed || guessesLeft === 0;
  const p1Count = owners.filter((o) => o === "p1").length;
  const p2Count = owners.filter((o) => o === "p2").length;
  const passTurnGate=useRef<string|null>(null);
  const battleTurnKey=roundVersion.current+":"+turn+":"+p1Count+":"+p2Count+":"+unclaimedTurns;

  const settle = (nextOwners: (Owner | undefined)[], mover: Owner) => {
    if (hasLine(nextOwners, mover)) {
      setWinner(mover);
      return true;
    }
    if (nextOwners.every(Boolean)) {
      setWinner("draw");
      return true;
    }
    return false;
  };

  /** The existing verified answer provider remains authoritative; retries are single-flight. */
  const cpuMove = async (currentBoard: CellState[], currentOwners: (Owner | undefined)[]) => {
    if(!grid)return;
    const token=cpuGate.current.begin();if(!token)return;
    const version=roundVersion.current;
    const current=()=>version===roundVersion.current&&cpuGate.current.current(token);
    setCpuBusy(true);setCpuError("");
    try{
      let answers=answerBank.current;
      if(!answers)answers=await fetchReveal(grid.id);
      if(!current())return;
      const choice=pickCpuAnswer(currentOwners,answers,difficulty.level>=3);
      if(!choice){answerBank.current=null;setCpuError("No verified CPU answer is available for the open squares. Retry or restart the match.");return;}
      answerBank.current=answers;
      await new Promise(r=>setTimeout(r,difficulty.level>=3?500:900));
      if(!current())return;
      const nextBoard=[...currentBoard],nextOwners=[...currentOwners];
      nextBoard[choice.cell]={guess:choice.athlete,athlete:choice.athlete,status:"correct"};
      nextOwners[choice.cell]="p2";
      setBoard(nextBoard);setOwners(nextOwners);setUnclaimedTurns(0);
      if(!settle(nextOwners,"p2"))setTurn("p1");
    }catch{
      if(current())setCpuError("Couldn’t load the CPU’s verified answers. Check your connection and retry.");
    }finally{if(cpuGate.current.finish(token)&&version===roundVersion.current)setCpuBusy(false);}
  };

  const advanceBattle=(claimed:boolean,nextBoard:CellState[],nextOwners:(Owner|undefined)[])=>{
    const misses=nextUnclaimedTurns(unclaimedTurns,claimed);
    setUnclaimedTurns(misses);
    if(claimed&&settle(nextOwners,turn))return;
    if(misses>=BATTLE_STALEMATE_TURNS){setStalemate(true);setWinner("draw");return;}
    const nextTurn:Owner=turn==="p1"?"p2":"p1";
    setTurn(nextTurn);
    if(mode==="cpu"&&nextTurn==="p2")void cpuMove(nextBoard,nextOwners);
  };
  const passBattle=()=>{
    if(!battle||!grid||finished||pendingVersion.current!==null||generationGate.current.pending()||cpuGate.current.pending()||(mode==="cpu"&&turn==="p2"))return;
    // Synchronous lock until React commits the new turn, including rapid taps.
    if(passTurnGate.current===battleTurnKey)return;
    passTurnGate.current=battleTurnKey;
    setActive(null);setGuess("");advanceBattle(false,board,owners);
  };

  const send = async () => {
    if (!grid || active === null || board[active]?.status!=="empty" || !guess.trim() || guess.trim().length>120 || pendingVersion.current !== null || generationGate.current.pending() || (saveKey&&loadedKey!==saveKey) || finished || (battle && (passTurnGate.current===battleTurnKey || (mode === "cpu" && turn === "p2")))) return;
    const version = roundVersion.current;
    const attempt = guess.trim();
    if (battle && hasRejectedAnswer(failedAnswers, active, attempt)) {
      toast.error("That answer was already rejected for this square. Try a new name.");
      return;
    }
    pendingVersion.current = version;
    setPending(true);
    try {
      const result = battle
        ? await checkGuess({ gridId: grid.id, cell: active, guess: attempt })
        : await submitGuess({
            gridId: grid.id,
            cell: active,
            guess: attempt,
            signedIn: !!user,
            mode: mode === "endless" ? "endless" : "daily",
          });

      if (version !== roundVersion.current) return;
      const nextBoard = [...board];
      nextBoard[active] = {
        guess: attempt,
        athlete: result.athlete_name ?? undefined,
        status: result.accepted ? "correct" : "wrong",
      };
      setBoard(nextBoard);

      if (battle) {
        const mover = turn;
        const nextOwners = [...owners];
        if (result.accepted) {
          nextOwners[active] = mover;
          setOwners(nextOwners);
          toast.success(`${result.athlete_name} — square claimed.`);
        } else {
          setFailedAnswers((current) => rememberRejectedAnswer(current, active, attempt));
          toast.error("Name not recognised for this square. It stays open for the next turn.");
          // A wrong guess frees the cell again for either player.
          nextBoard[active] = { status: "empty" };
          setBoard(nextBoard);
        }
        setActive(null);
        setGuess("");
        passTurnGate.current=battleTurnKey;
        advanceBattle(result.accepted,nextBoard,nextOwners);
        return;
      }

      if (saveKey) {
        setSavedMoves((n) => n + 1);
        setSavedScore(result.score ?? correct + Number(result.accepted));
      }
      if (result.accepted) {
        const gained = result.move_points ?? BASE_POINTS * difficulty.multiplier;
        setPoints((p) => (result.points !== undefined ? result.points : p + gained));
        toast.success(`${result.athlete_name} fits — +${gained} pts`);
      } else toast.error("The answer key did not recognise that name for this square.");
      setActive(null);
      setGuess("");
    } catch (error) {
      if (version !== roundVersion.current) return;
      if (saveKey) {
        setActive(null);
        setLoadedKey(null);
        setReload((n) => n + 1);
      }
      toast.error(error instanceof Error ? error.message : "Could not confirm the answer. Check the board before retrying.");
    } finally {
      if (version === roundVersion.current) {
        pendingVersion.current = null;
        setPending(false);
      }
    }
  };

  const reveal = async () => {
    if(!grid||!finished||pendingVersion.current!==null)return;
    const token=revealGate.current.begin();if(!token)return;
    const version=roundVersion.current;setRevealBusy(true);
    try{const result=await fetchReveal(grid.id);if(version===roundVersion.current&&revealGate.current.current(token))setRevealed(result);}
    catch{if(revealGate.current.current(token))toast.error("Could not load the answers. Retry after checking your connection.");}
    finally{if(revealGate.current.finish(token)&&version===roundVersion.current)setRevealBusy(false);}
  };

  const generateNext = async () => {
    if(!grid||!user||(!battle&&mode!=="endless")||pendingVersion.current!==null||cpuGate.current.pending())return;
    const token=generationGate.current.begin();if(!token)return;
    const version=roundVersion.current;setGenerating(true);setConfirmChange(null);
    try{
      const id=gridIdOrUndefined(await generateEndlessGrid({sportId:grid.sport.id,competitionId,difficulty:battle?difficulty.level:search.difficulty??difficulty.level}));
      if(!id)throw Error("No new verified grid was confirmed.");
      if(version!==roundVersion.current||!generationGate.current.current(token))return;
      await navigate({to:"/play/$sport",params:{sport},search:{mode,grid:id,difficulty:battle?difficulty.level:search.difficulty??difficulty.level}});
    }catch(error){if(generationGate.current.current(token))toast.error(error instanceof Error?error.message:"Could not generate a grid. Try another difficulty.");}
    finally{if(generationGate.current.finish(token)&&version===roundVersion.current)setGenerating(false);}
  };

  const modeLabel = useMemo(() => {
    if (mode === "endless") return `Endless · ${difficulty.label}`;
    if (mode === "pass") return `Pass & Play · ${turn === "p1" ? "Player 1" : "Player 2"}`;
    if (mode === "cpu") return `vs CPU · ${difficulty.label}`;
    return grid?.scheduled_for ?? "Daily 9";
  }, [mode, difficulty, turn, grid]);

  if (gridQuery.isLoading || !hydrated) {
    return <PageShell>Loading grid…</PageShell>;
  }

  if (gridQuery.isError && !grid) {
    return <div className="mx-auto max-w-lg px-4 py-10" role="alert">
      <h1 className="text-3xl">Grid unavailable</h1>
      <p className="my-4 text-sm text-muted-foreground">Check your connection to load the puzzle.</p>
      <Button onClick={() => void gridQuery.refetch()}>Retry grid</Button>
      <a href="/practice/index.html" className="ml-4 inline-flex min-h-11 items-center text-primary underline">Offline practice</a>
    </div>;
  }
  if (saveKey && loadedKey !== saveKey) {
    return <PageShell>{loadError ? (
      <div role="alert">
        <p>Your saved grid could not be loaded.</p>
        <Button className="mt-3" onClick={() => setReload((n) => n + 1)}>Retry saved grid</Button>
      </div>
    ) : <p role="status">Restoring your saved grid…</p>}</PageShell>;
  }
  if (!grid) {
    return (
      <PageShell>
        <h1 className="text-3xl">{search.grid ? "Grid unavailable" : "No grid published yet"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {search.grid ? "This puzzle could not be found for this sport." : `${sport} doesn’t have a live puzzle right now. Try football, cricket or NBA.`}
        </p>
        <Button asChild className="mt-6">
          {search.grid ? <Link to="/play/$sport" params={{ sport }} search={{}}>Open latest daily grid</Link> : <Link to="/">Back home</Link>}
        </Button>
      </PageShell>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            {mode === "endless" && <InfinityIcon className="size-3" />}
            {mode === "cpu" && <Cpu className="size-3" />}
            {mode === "pass" && <Smartphone className="size-3" />}
            {modeLabel}{battle?" · friendly match":` · ${difficulty.multiplier}× points`}
          </p>
          <h1 className="mt-2 text-4xl">{grid.sport.name} grid</h1>
          <Link
            to="/filters"
            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/60 px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-foreground"
          >
            <SlidersHorizontal className="size-3" />
            {competitionId ? scopeLabel(prefs, grid.sport.name) : `All ${grid.sport.name}`}
            {grid.scopeFallback && (
              <span className="normal-case tracking-normal text-gold">· no dedicated grid yet</span>
            )}
          </Link>
        </div>
        {battle ? (
          <div className="flex items-end gap-4 text-right">
            <Score
              label={mode === "cpu" ? "You" : "Player 1"}
              value={p1Count}
              on={turn === "p1" && !winner}
            />
            <Score
              label={mode === "cpu" ? "CPU" : "Player 2"}
              value={p2Count}
              on={turn === "p2" && !winner}
              tone="gold"
            />
          </div>
        ) : (
          <div className="text-right">
            <span className="font-display text-4xl text-primary">{correct}</span>
            <span className="font-display text-2xl text-muted-foreground">/9</span>
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              {points > 0 ? `${points.toLocaleString()} pts · ` : ""}
              {finished ? "Grid closed" : `${guessesLeft} guesses left`}
            </p>
          </div>
        )}
      </div>

      <QuickGameGuide game={battle?"tic-tac-toe":mode==="endless"?"endless-grid":"daily-nine"}/>
      {battle&&<section className="panel mt-4 space-y-2 p-4"><p role="status" className="font-semibold">{winner?"Match finished":mode==="cpu"?(turn==="p1"?"Your turn":"CPU turn"):(turn==="p1"?"Player 1’s turn":"Player 2’s turn")}</p><p className="text-sm text-muted-foreground">{search.grid?"Selected question grid":"Starting with the published daily grid. Signed-in players can request a fresh grid."} {unclaimedTurns}/{BATTLE_STALEMATE_TURNS} consecutive turns without a claimed square; the match draws at {BATTLE_STALEMATE_TURNS}.</p>{!winner&&<Button variant="outline" disabled={pending||generating||cpuBusy||(mode==="cpu"&&turn==="p2")} onClick={passBattle}>Pass turn</Button>}</section>}
      {!user && !battle && (
        <div className="panel mt-5 flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="text-muted-foreground">
            Playing as a guest — sign in to save your next attempt, streaks, points and ranks. Guest moves are not transferred.
          </span>
          <Button asChild size="sm" variant="outline" className="ml-auto">
            <Link to="/auth" search={{next: grid ? gridSignInPath(sport,grid.id,mode === "endless" ? "endless" : "daily") : "/"}}>Sign in</Link>
          </Button>
        </div>
      )}

      {mode === "cpu" && turn === "p2" && !winner && (
        <div className="panel mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p role="status">{cpuError || "CPU is choosing a verified answer…"}</p>
          {cpuError && <Button className="min-h-11" disabled={cpuBusy||generating} onClick={() => void cpuMove(board, owners)}>Retry CPU turn</Button>}
        </div>
      )}

      {battle && winner && (
        <div className="panel stadium-line mt-5 flex flex-wrap items-center gap-3 p-4">
          <p className="font-display text-2xl">
            {winner === "draw"
              ? stalemate ? "No square claimed in 12 turns — draw" : "Board full — it's a draw"
              : winner === "p1"
                ? mode === "cpu"
                  ? "You beat the CPU!"
                  : "Player 1 takes the line!"
                : mode === "cpu"
                  ? "The CPU got three in a row."
                  : "Player 2 takes the line!"}
          </p>
          <Button className="ml-auto" disabled={generating||revealBusy||pending} onClick={resetLocal}>
            <RotateCcw className="size-4" /> Rematch
          </Button>
        </div>
      )}

      {search.square && search.grid === grid.id && (
        <p id="reported-square" className="panel mx-2 mt-5 border-gold/50 p-3 text-sm">
          <strong className="text-gold">Reported square {search.square}</strong>
          {" · "}{grid.rows[Math.floor((search.square - 1) / 3)]} × {grid.cols[(search.square - 1) % 3]}
        </p>
      )}
      <div className="board-stage mx-2 mt-6 sm:mx-3">
        <div className="board-tilt board-rim board-wood p-3 sm:p-5">
          <div className="relative grid grid-cols-[repeat(4,minmax(0,1fr))] gap-x-1.5 gap-y-1.5">
            <div />
            {grid.cols.map((label) => (
              <div
                key={label}
                className="min-w-0 [overflow-wrap:anywhere] flex flex-col items-center gap-1 rounded-md border border-black/30 bg-black/35 px-1 sm:px-2 py-3 text-center text-[0.62rem] font-bold uppercase leading-tight tracking-[0.08em] text-white/85 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.06)]"
              >
                <CriterionGlyph label={label} />
                {label}
              </div>
            ))}

            {grid.rows.map((rowLabel, r) => (
              <div key={rowLabel} className="contents">
                <div className="min-w-0 [overflow-wrap:anywhere] flex flex-col justify-center items-center gap-1 rounded-md border border-black/30 bg-black/35 px-1 text-center sm:px-2 py-3 text-[0.62rem] font-bold uppercase leading-tight tracking-[0.08em] text-white/85 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.06)]">
                  <CriterionGlyph label={rowLabel} />
                  <span>{rowLabel}</span>
                </div>
                {[0, 1, 2].map((c) => {
                  const index = r * 3 + c;
                  const cell = board[index]!;
                  const owner = owners[index];
                  const locked =
                    finished || pending || generating || cell.status !== "empty" ||
                    (battle && (winner !== null || (mode === "cpu" && turn === "p2")));
                  const isRival = battle && owner === "p2";
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-label={`Square ${index + 1}: ${rowLabel} × ${grid.cols[c]}. ${cell.status === "empty" ? "Open" : cell.athlete ?? cell.guess}${owner?owner==="p1"?" · Player 1 claimed":" · Player 2 claimed":""}`}
                      aria-describedby={search.square === index + 1 && search.grid === grid.id ? "reported-square" : undefined}
                      disabled={locked}
                      onClick={() => {
                        setActive(index);
                        setGuess("");
                      }}
                      className={`relative aspect-square ${search.square === index + 1 && search.grid === grid.id ? "ring-2 ring-inset ring-gold" : ""} p-2 text-center text-[0.7rem] font-semibold transition-all ${c !== 2 ? "border-r-[3px]" : ""} ${r !== 2 ? "border-b-[3px]" : ""} border-black/50 ${
                        cell.status === "wrong"
                          ? "bg-[color-mix(in_oklab,var(--wood-dark)_88%,black)] shadow-[inset_0_3px_8px_rgba(0,0,0,0.65)]"
                          : "bg-[color-mix(in_oklab,var(--wood-dark)_75%,black)] shadow-[inset_0_3px_8px_rgba(0,0,0,0.55)] hover:bg-[color-mix(in_oklab,var(--wood-dark)_65%,black)] disabled:opacity-90"
                      }`}
                    >
                      {cell.status === "empty" ? (
                        <span className="text-xl text-white/65">+</span>
                      ) : cell.status === "correct" ? (
                        <span className="flex h-full flex-col items-center justify-center gap-1">
                          <span
                            className={`disc-3d size-9 ${isRival ? "" : ""}`}
                            style={
                              isRival
                                ? ({
                                    "--disc-light": "var(--token-rival-light)",
                                    "--disc-dark": "var(--token-rival-dark)",
                                  } as React.CSSProperties)
                                : ({
                                    "--disc-light": "var(--token-gold-light)",
                                    "--disc-dark": "var(--token-gold-dark)",
                                  } as React.CSSProperties)
                            }
                          />
                          {battle&&owner&&<span className="text-[0.62rem] font-bold text-white">{owner==="p1"?"P1":"P2"}</span>}
                          <span className="mt-0.5 line-clamp-2 rounded-sm bg-black/40 px-1.5 py-0.5 text-xs font-semibold text-white">
                            {cell.athlete ?? cell.guess}
                          </span>
                        </span>
                      ) : (
                        <span className="flex h-full flex-col items-center justify-center gap-1">
                          <span className="grid size-8 place-items-center rounded-full border-2 border-destructive/70 bg-destructive/25 shadow-[inset_0_2px_4px_rgba(0,0,0,0.5)]">
                            <X className="size-4 text-destructive" />
                          </span>
                          <span className="line-clamp-2 break-words text-xs text-white/80">
                            {cell.guess}
                          </span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        {!saveKey && <Button variant="outline" disabled={pending||generating||revealBusy} onClick={()=>filled>0||unclaimedTurns>0||cpuBusy?setConfirmChange("restart"):resetLocal()}>
          <RotateCcw className="size-4" /> {battle ? "Restart" : "Reset board"}
        </Button>}
        {mode === "endless" && (
          <Button onClick={()=>finished||filled===0?void generateNext():setConfirmChange("new-grid")} disabled={pending||generating||!user}>
            <InfinityIcon className="size-4" />{" "}
            {generating ? "Generating…" : "Generate another grid"}
          </Button>
        )}
        {battle && user && (
          <Button onClick={()=>winner||filled===0&&unclaimedTurns===0?void generateNext():setConfirmChange("new-grid")} disabled={pending||cpuBusy||generating}>
            <Shuffle className="size-4" /> {generating ? "Generating…" : "New question grid"}
          </Button>
        )}
        {finished && (
          <Button variant="secondary" disabled={pending||generating||revealBusy} onClick={() => void reveal()}>
            <Eye className="size-4" /> {revealBusy?"Loading answers…":"Show answers"}
          </Button>
        )}
        <Button asChild variant="ghost" className="ml-auto">
          <Link to="/modes/$sport" params={{ sport }}>
            Change mode
          </Link>
        </Button>
      </div>

      {confirmChange&&<div className="panel mt-4 space-y-3 p-4" role="group" aria-label="Confirm game change"><p className="text-sm"> {confirmChange==="restart"?"Restart this local board and clear its current progress?":"Open a new grid? The current local match will end; saved signed-in attempts remain saved."}</p><div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={pending||generating||(confirmChange==="new-grid"&&cpuBusy)} onClick={()=>confirmChange==="restart"?resetLocal():void generateNext()}>Confirm</Button><Button variant="outline" onClick={()=>setConfirmChange(null)}>Keep playing</Button></div></div>}
      {mode === "daily" && finished && !pending && <DailyGridShare key={`${grid.id}:${user?.id??"guest"}`} sport={sport} gridId={grid.id} status={board.map(cell=>cell.status)} score={correct} saved={Boolean(saveKey && loadedKey===saveKey)} />}

      {mode === "daily" && (
        <DailyGridArchive sport={sport} name={grid.sport.name} gridId={grid.id} specific={!!search.grid} />
      )}
      {user && reviewable.length > 0 && <GridAnswerReport key={user.id + grid.id + mode} grid={grid} userId={user.id} attempts={reviewable} />}

      {revealed && (
        <div className="panel mt-6 p-5">
          <h2 className="text-xl">Valid answers</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="rounded-lg border border-border/70 bg-background/50 p-3">
                <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                  Square {i + 1}
                </p>
                <p className="mt-1 text-xs">{(revealed[i] ?? []).join(", ") || "—"}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={active !== null} onOpenChange={(open) => {if(!open&&pendingVersion.current===null)setActive(null);}}>
        <DialogContent className="w-[calc(100%-1rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border-primary/30 bg-surface">
          <DialogHeader>
            <DialogTitle className="pr-6 text-3xl">Square {active === null ? "" : active + 1}</DialogTitle>
            <DialogDescription>Name an athlete who meets both criteria.</DialogDescription>
          </DialogHeader>
          {active !== null && <div className="grid gap-2 rounded-xl border border-primary/25 bg-background/60 p-3">
            {[grid.rows[Math.floor(active / 3)], grid.cols[active % 3]].map((label, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><CriterionGlyph label={label!} /></span>
                <strong className="text-base">{label}</strong>
              </div>
            ))}
          </div>}
          {battle && active !== null && (failedAnswers[active]?.length ?? 0) > 0 && (
            <p className="rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-gold">
              {failedAnswers[active]!.length} previous incorrect
              {failedAnswers[active]!.length === 1 ? " answer" : " answers"}. Choose a different
              player for this attempt.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="grid gap-3"
          >
            <div className="flex-1">
              <input
                value={guess}
                maxLength={120}
                onChange={(event) => setGuess(event.target.value)}
                placeholder="Athlete’s name"
                disabled={pending}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                aria-label="Your answer"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base font-semibold outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Use a full name or a recognised alias. Accents and punctuation are optional.
              </p>
            </div>
            <Button className="min-h-11" type="submit" disabled={pending || generating || !guess.trim()}>
              {pending ? "Checking…" : "Submit answer"}
            </Button>
            {battle&&<Button type="button" variant="outline" disabled={pending||generating||cpuBusy} onClick={passBattle}>Pass this turn</Button>}
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Score({
  label,
  value,
  on,
  tone = "primary",
}: {
  label: string;
  value: number;
  on: boolean;
  tone?: "primary" | "gold";
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${on ? (tone === "gold" ? "border-gold/70" : "border-primary/70") : "border-border/60"}`}
    >
      <span className={`font-display text-3xl ${tone === "gold" ? "text-gold" : "text-primary"}`}>
        {value}
      </span>
      <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-16">{children}</div>;
}
