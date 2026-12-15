import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import {canSetupDart,legalDoubleCheckout,resolveDartVisit,createBoardActionGate,recommendDart,type DartChoice} from "@/lib/boardPlaySafety";
import {
  Award,
  BarChart3,
  Check,
  ChevronLeft,
  Flame,
  Flag,
  Gauge,
  Gem,
  Grid2x2,
  Hexagon,
  Heart,
  Layers,
  Medal,
  Network,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, Label } from "@/components/game/ArcadeSetup";
import { QuestionCard, type QuestionOutcome } from "@/components/game/QuestionCard";
import { fetchClueBank } from "@/lib/arcadeQuiz";
import { DIFFICULTIES, fetchSports } from "@/lib/fanzeno";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { useEntitlements } from "@/lib/entitlements";
import { SideAdRail } from "@/components/site/AdSlots";
import { QuickGameGuide } from "@/components/game/QuickGameGuide";
import { ConnectionsArena } from "@/components/game/ConnectionsArena";
import {useAuth} from "@/hooks/useAuth";
import {hasPracticeCriteria} from "@/lib/practiceCriteria";
import { Dartboard, type DartboardHighlight } from "@/components/arcade/Dartboard";

type Mode = "territory" | "501" | "connections" | "draft" | "bingo" | "tower" | "cards";
type Search = { mode: Mode };
const MODES: Mode[] = ["territory", "501", "connections", "draft", "bingo", "tower", "cards"];

export const Route = createFileRoute("/arcade_/board")({
  validateSearch: (raw: Record<string, unknown>): Search => {
    // The default search parser JSON-parses each value, so ?mode=501 arrives as the
    // number 501 rather than the string "501" — coerce back to a string before checking.
    const raw_mode = String(raw["mode"] ?? "");
    return { mode: (MODES as string[]).includes(raw_mode) ? (raw_mode as Mode) : "bingo" };
  },
  head: ({ match }) => {
    const c = CONFIG[match.search.mode];
    return {
      meta: [
        { title: `${c.title} — Fanzeno arcade` },
        {
          name: "description",
          content: `${c.rule} ${match.search.mode==="connections"?"Local unranked puzzle.":"Signed-in questions are server-checked; guest practice is human-checked."}`,
        },
        { property: "og:title", content: `${c.title} — Fanzeno arcade` },
        { property: "og:description", content: c.rule },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: BoardPage,
});

const CONFIG: Record<
  Mode,
  {
    title: string;
    slug: string;
    icon: LucideIcon;
    tone: string;
    accent: string;
    rule: string;
    pro: boolean;
  }
> = {
  territory: {
    title: "Territory",
    slug: "territory",
    icon: Hexagon,
    tone: "text-gold bg-gold/12",
    accent: "text-gold",
    rule: "Select a zone, then answer correctly to capture it. First to ten zones wins.",
    pro: true,
  },
  "501": {
    title: "Sports 501",
    slug: "sports-501",
    icon: Gauge,
    tone: "text-gold bg-gold/12",
    accent: "text-gold",
    rule: "Three questions per visit. Choose the difficulty, score up to 180, and finish exactly on a double.",
    pro: true,
  },
  connections: {
    title: "Connections",
    slug: "connections",
    icon: Network,
    tone: "text-primary bg-primary/12",
    accent: "text-primary",
    rule: "Select four sporting names that share one exact connection.",
    pro: false,
  },
  draft: {
    title: "Draft Five",
    slug: "draft-xi",
    icon: Users,
    tone: "text-gold bg-gold/12",
    accent: "text-gold",
    rule: "Answer correctly to sign the highlighted athlete. Build the full five.",
    pro: true,
  },
  bingo: {
    title: "Sports Bingo",
    slug: "bingo",
    icon: Grid2x2,
    tone: "text-primary bg-primary/12",
    accent: "text-primary",
    rule: "Select a square and answer correctly. Complete a line of four.",
    pro: false,
  },
  tower: {
    title: "Category Tower",
    slug: "category-tower",
    icon: Layers,
    tone: "text-secondary bg-secondary/12",
    accent: "text-secondary",
    rule: "Answer eight questions correctly before losing all three lives.",
    pro: true,
  },
  cards: {
    title: "Stat Cards",
    slug: "stat-cards",
    icon: BarChart3,
    tone: "text-secondary bg-secondary/12",
    accent: "text-secondary",
    rule: "Collect ten cards with correct answers before losing both lives.",
    pro: true,
  },
};


const BINGO = [
  "World champion",
  "Olympic medallist",
  "Premier League",
  "Grand Slam",
  "Test captain",
  "European champion",
  "100+ caps",
  "Major winner",
  "T20 champion",
  "Formula 1 winner",
  "NBA champion",
  "Rugby World Cup",
  "Ballon d'Or",
  "Ashes winner",
  "Super Bowl",
  "Ryder Cup",
];
const BINGO_ICONS: Record<string, LucideIcon> = {
  "World champion": Trophy,
  "Olympic medallist": Medal,
  "Premier League": Flag,
  "Grand Slam": Sparkles,
  "Test captain": Shield,
  "European champion": Star,
  "100+ caps": BarChart3,
  "Major winner": Trophy,
  "T20 champion": Zap,
  "Formula 1 winner": Gauge,
  "NBA champion": Target,
  "Rugby World Cup": Award,
  "Ballon d'Or": Award,
  "Ashes winner": Flame,
  "Super Bowl": Trophy,
  "Ryder Cup": Users,
};

const DRAFT = [
  { name: "Gianluigi Buffon", role: "GK", rating: 92 },
  { name: "Paolo Maldini", role: "DEF", rating: 94 },
  { name: "Zinedine Zidane", role: "MID", rating: 95 },
  { name: "Marta", role: "FWD", rating: 94 },
  { name: "Ronaldo Nazário", role: "FWD", rating: 96 },
];
const DART_SCORES = [25, 40, 50, 60] as const;
const DART_BEDS: DartboardHighlight[] = [
  { segment: 25, ring: "outer" },
  { segment: 20, ring: "double" },
  { segment: 50, ring: "bull" },
  { segment: 20, ring: "treble" },
];

function hasLine(cells: number[]) {
  const s = new Set(cells);
  const lines: number[][] = [];
  for (let r = 0; r < 4; r++) lines.push([0, 1, 2, 3].map((c) => r * 4 + c));
  for (let c = 0; c < 4; c++) lines.push([0, 1, 2, 3].map((r) => r * 4 + c));
  lines.push([0, 5, 10, 15], [3, 6, 9, 12]);
  return lines.some((l) => l.every((i) => s.has(i)));
}
function BoardPage() {
  const {mode}=Route.useSearch();
  const {user,loading}=useAuth();
  if(loading)return <main className="mx-auto max-w-2xl p-5"><p role="status">Checking player setup…</p></main>;
  if(mode==="connections")return <ConnectionsArena key={user?.id??"guest"} accountId={user?.id}/>;
  return <BoardSession key={mode+":"+(user?.id??"guest")} mode={mode}/>;
}
function BoardSession({mode}:{mode:Exclude<Mode,"connections">}) {
  const c = CONFIG[mode];
  const Icon = c.icon;
  const { pro,loading:membershipLoading,error:membershipError,retry:retryMembership } = useEntitlements();
  const {user,loading:authLoading}=useAuth();
  const { prefs } = useQuizPrefs();
  const sportsQuery=useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const bankQuery=useQuery({
    queryKey: ["clue-bank"],
    queryFn: fetchClueBank,
    staleTime: 5 * 60_000,
  });
  const sports=sportsQuery.data,bank=bankQuery.data;
  const [chosenSport,setChosenSport]=useState("");
  const playableSports=(sports??[]).filter(s=>s.enabled&&(!!user||hasPracticeCriteria(bank,s.id)));
  const sportId=playableSports.find(s=>s.id===chosenSport)?.id??playableSports.find(s=>s.slug===prefs.sport)?.id??playableSports[0]?.id??null;
  const questionReady=!authLoading&&!!sportId&&!sportsQuery.isError&&(!!user||!bankQuery.isError);
  const [gameEpoch,setGameEpoch]=useState(0);
  const [confirmReset,setConfirmReset]=useState(false);
  const actionGate=useRef(createBoardActionGate());
  const [difficulty, setDifficulty] = useState(2);
  const [lastBed, setLastBed] = useState<DartboardHighlight | null>(null);
  const [dartThrow, setDartThrow] = useState(0);

  const [round, setRound] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [questionSport,setQuestionSport]=useState<string|null>(null);
  const [mine, setMine] = useState<number[]>([]);
  const [rival, setRival] = useState<number[]>([]);
  const [remaining, setRemaining] = useState(501);
  const [visitStart, setVisitStart] = useState(501);
  const [visitQuestion, setVisitQuestion] = useState(0);
  const [visitScore, setVisitScore] = useState(0);
  const [checkout, setCheckout] = useState(false);
  const [setupDart, setSetupDart] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [squad, setSquad] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const [towerLevel, setTowerLevel] = useState(0);
  const [cardWins, setCardWins] = useState(0);
  const [lives, setLives] = useState(mode === "tower" ? 3 : 2);

  const finished =
    mode === "territory"
      ? mine.length >= 10 || rival.length >= 10
      : mode === "501"
        ? remaining === 0
        : mode === "bingo"
          ? hasLine(mine)
          : mode === "draft"
            ? squad.length === DRAFT.length
            : mode === "tower"
              ? towerLevel >= 8 || lives === 0
              : cardWins >= 10 || lives === 0;
  const won =
    mode === "territory"
      ? mine.length >= 10
      : mode === "tower"
        ? towerLevel >= 8
        : mode === "cards"
          ? cardWins >= 10
          : finished;
  const progress =
    mode === "501"
      ? `${remaining}`
      : mode === "draft"
          ? `${squad.length}/5 signed`
          : mode === "territory"
            ? `${mine.length}–${rival.length}`
            : mode === "tower"
              ? `${towerLevel}/8 levels`
              : mode === "cards"
                ? `${cardWins}/10 cards`
                : `${mine.length}/16`;

  const recommendation=mode==="501"?recommendDart(remaining):null;
  const questionKey=gameEpoch+":"+round;
  const selectTarget=(next:number)=>{
    if(finished||confirmReset||!questionReady||target!==null||!actionGate.current.select(questionKey,next))return false;
    setQuestionSport(sportId);setTarget(next);return true;
  };
  const cancelQuestion=()=>{
    if(target===null||!actionGate.current.cancel(questionKey))return;
    setTarget(null);setQuestionSport(null);setCheckout(false);setSetupDart(false);setGameEpoch(v=>v+1);setFeedback("Question selection cancelled. No local move was awarded.");
  };
  const resolve = (o: QuestionOutcome) => {
    if (target === null || finished || !actionGate.current.resolve(questionKey,target)) return;
    const correct = o.correct;
    if (mode === "territory") (correct ? setMine : setRival)((v) => [...v, target]);
    if (mode === "bingo" && correct) setMine((v) => [...v, target]);
    if (mode === "draft" && correct) setSquad((v) => [...v, target]);
    if (mode === "tower") {
      if (correct) setTowerLevel((level) => Math.min(8, level + 1));
      else setLives((value) => Math.max(0, value - 1));
    }
    if (mode === "cards") {
      if (correct) setCardWins((value) => Math.min(10, value + 1));
      else setLives((value) => Math.max(0, value - 1));
    }
    if(mode==="501"){
      const choice:DartChoice=checkout?{kind:"checkout"}:setupDart?{kind:"setup"}:{kind:"score",value:DART_SCORES[target]??25};
      const result=resolveDartVisit({remaining,visitStart,visitQuestion,visitScore},choice,correct);
      if(result){
        const next=result.state;setRemaining(next.remaining);setVisitStart(next.visitStart);setVisitQuestion(next.visitQuestion);setVisitScore(next.visitScore);
        if(correct){
          const hit=checkout?({segment:remaining===50?50:remaining/2,ring:remaining===50?"bull":"double"} as DartboardHighlight):setupDart?({segment:1,ring:"single"} as DartboardHighlight):DART_BEDS[target]??null;
          setLastBed(hit);setDartThrow(v=>v+1);
        }else setLastBed(null);
        setFeedback(result.kind==="checkout"?remaining===50?"Checkout! Bullseye — game won.":"Checkout! Double "+remaining/2+" — game won.":
         result.kind==="bust"?"Bust — the visit returns to "+visitStart+". Finish exactly on a double.":
         result.visitEnded?"Visit complete · "+(visitScore+result.value)+" scored · "+next.remaining+" remaining.":
         result.kind==="miss"?"Miss · no score for this question.":"Correct · "+result.value+" scored.");
      }else setFeedback("This dart could not be resolved. Choose a valid dart.");
      setCheckout(false);setSetupDart(false);
    }
    if (!correct) setMisses((m) => m + 1);
    if (mode !== "501") {
      setFeedback(
        correct
          ? `Correct${o.answer ? ` · ${o.answer}` : ""}`
          : `Not this time${o.answer ? ` · ${o.answer}` : ""}`,
      );
    }
    setTarget(null);
    setQuestionSport(null);
    setRound((r) => r + 1);
  };

  const reset = () => {
    actionGate.current.reset();
    setGameEpoch(v=>v+1);
    setConfirmReset(false);
    setLastBed(null);
    setDartThrow(0);
    setRound(0);
    setTarget(null);
    setQuestionSport(null);
    setMine([]);
    setRival([]);
    setRemaining(501);
    setVisitStart(501);
    setVisitQuestion(0);
    setVisitScore(0);
    setCheckout(false);
    setSetupDart(false);
    setFeedback(null);
    setSquad([]);
    setMisses(0);
    setTowerLevel(0);
    setCardWins(0);
    setLives(mode === "tower" ? 3 : 2);
  };

  if(c.pro&&(membershipLoading||membershipError))return <main className="mx-auto max-w-2xl p-5"><h1 className="text-3xl">{c.title}</h1><p role="status" className="mt-4 text-sm">{membershipLoading?"Checking membership…":"Membership could not be verified."}</p>{membershipError&&<Button variant="outline" className="mt-3" onClick={retryMembership}>Retry membership</Button>}<Button asChild variant="ghost" className="mt-3"><Link to="/arcade">Back to games</Link></Button></main>;
  if (c.pro && !pro) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <div className="game-card p-8 text-center">
          <span className={`mx-auto grid size-16 place-items-center rounded-2xl ${c.tone}`}>
            <Icon className="size-8" />
          </span>
          <p className="eyebrow mt-4">Fanzeno Pro</p>
          <h1 className="mt-1 text-4xl">{c.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{c.rule}</p>
          <div className="game-progress mt-6">
            <div className="game-progress-fill w-3/4" />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            This solo arcade game requires Fanzeno Pro. Membership is checked before play.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button asChild size="lg" className="font-bold uppercase tracking-[0.14em]">
              <Link to="/upgrade">
                <Gem className="size-4" /> View Fanzeno Pro
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/arcade">Back to arcade</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <SideAdRail placement="arcade" />
      <div
        className={`game-card relative overflow-hidden flex items-center gap-4 p-4 border-t-4 ${c.accent.replace("text-", "border-")}`}
      >
        <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
        <Button variant="ghost" size="icon" aria-label="Back" asChild>
          <Link to="/arcade">
            <ChevronLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex-1 relative">
          <p className="eyebrow">Fanzeno arcade</p>
          <h1 className="mt-1 text-3xl sm:text-4xl">{c.title}</h1>
        </div>
        <span className={`grid size-12 place-items-center rounded-xl ${c.tone}`}>
          <Icon className="size-6" />
        </span>
      </div>

      <QuickGameGuide game={c.slug}/>
      <div className="panel mt-4 p-4 space-y-2"><label className="block text-sm font-semibold">Question sport<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={(target!==null?questionSport:sportId)??""} disabled={target!==null||confirmReset} onChange={e=>setChosenSport(e.target.value)}>{target!==null&&questionSport&&!playableSports.some(s=>s.id===questionSport)&&<option value={questionSport}>Current question sport</option>}{playableSports.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><p className="text-xs text-muted-foreground">{user?"Signed-in questions use the exact sport and difficulty.":"Guest practice uses human-checked sport criteria; difficulty is not independently calibrated."}</p>{!questionReady&&<p role="status" className="text-sm">{sportsQuery.isPending||bankQuery.isPending||authLoading?"Loading available questions…":"No eligible sport questions loaded."} <button className="min-h-11 text-primary underline" onClick={()=>{void sportsQuery.refetch();void bankQuery.refetch();}}>Retry catalogue</button></p>}{confirmReset?<div className="flex flex-wrap gap-2"><Button variant="destructive" onClick={reset}>Confirm reset</Button><Button variant="outline" onClick={()=>setConfirmReset(false)}>Keep playing</Button></div>:<Button variant="outline" onClick={()=>target!==null||round>0?setConfirmReset(true):reset()}>Reset practice</Button>}</div>
      <div
        className={`game-panel relative mt-5 flex items-center justify-between gap-4 p-4 border-t-4 ${c.accent.replace("text-", "border-")}`}
      >
        <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
        <div>
          <p className="text-[0.6rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Progress
          </p>
          <p className={`font-display text-4xl leading-none ${c.accent}`}>{progress}</p>
        </div>
        <div className="flex-1 text-right">
          <p className="text-xs text-muted-foreground">{c.rule}</p>
          <div className="game-progress mt-3">
            <div
              className="game-progress-fill"
              style={{
                width: `${mode === "501" ? Math.max(0, Math.min(100, ((501 - remaining) / 501) * 100)) : mode === "draft" ? (squad.length / DRAFT.length) * 100 : mode === "territory" ? Math.min(100, (mine.length / 10) * 100) : mode === "tower" ? (towerLevel / 8) * 100 : mode === "cards" ? (cardWins / 10) * 100 : Math.min(100, (mine.length / 16) * 100)}%`,
              }}
            />
          </div>
        </div>
      </div>

      {mode !== "501" && (
        <>
          <Label>Difficulty</Label>
          <div className="flex flex-wrap gap-2">
            {DIFFICULTIES.map((d) => (
              <Chip
                key={d.level}
                on={difficulty === d.level}
                disabled={target!==null||finished||confirmReset}
                onClick={() => target === null && setDifficulty(d.level)}
              >
                {d.label}
              </Chip>
            ))}
          </div>
        </>
      )}

      {finished ? (
        <div
          className={`game-card mt-6 p-6 text-center ${won ? "border-primary/60" : "border-destructive/60"}`}
        >
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-gold/10">
            <Trophy className="size-8 text-gold" />
          </span>
          <p className="eyebrow mt-4">{won ? "Victory" : "Defeat"}</p>
          <p className="mt-2 font-display text-4xl">
            {mode === "territory"
              ? won
                ? "Territory captured"
                : "The rival holds the ground"
              : mode === "501"
                ? "Checkout!"
                : mode === "bingo"
                  ? "Bingo!"
                  : mode === "draft"
                    ? "Full five signed"
                    : mode === "tower"
                      ? won
                        ? "Tower conquered"
                        : "The tower fell"
                      : mode === "cards"
                        ? won
                          ? "Deck mastered"
                          : "Out of lives"
                        : "Practice complete"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{`${round} question${round===1?"":"s"}`} · {misses} miss{misses===1?"":"es"}</p>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={reset} className="font-bold uppercase tracking-[0.14em]">
              <RotateCcw className="size-4" /> Play again
            </Button>
            <Button asChild variant="outline">
              <Link to="/arcade">Arcade</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          {mode === "territory" && (
            <div
              className={`game-panel relative mt-6 p-4 border-t-4 ${c.accent.replace("text-", "border-")}`}
            >
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="board-stage relative">
                <div
                  className="board-tilt board-rim board-felt grid grid-cols-5 gap-2 p-3"
                  role="group"
                  aria-label="Territory zones"
                >
                  {Array.from({ length: 19 }, (_, i) => {
                    const own = mine.includes(i),
                      theirs = rival.includes(i);
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={own || theirs || target !== null || confirmReset || !questionReady}
                        onClick={() => selectTarget(i)}
                        aria-label={`Zone ${i + 1}${own ? ", yours" : theirs ? ", rival" : ""}`}
                        className={`game-tile !bg-transparent !border-white/10 ${
                          target === i && !own && !theirs
                            ? "game-tile-reward"
                            : "hover:border-primary/60"
                        } ${i === 15 ? "col-start-2" : ""}`}
                      >
                        {own || theirs ? (
                          <span
                            className={`game-token size-8 ${own ? "game-token-gold" : "game-token-rival"}`}
                          />
                        ) : (
                          <Hexagon className="size-6 text-cream/70" />
                        )}
                        <span className="absolute bottom-1 right-1.5 text-[0.55rem] font-bold text-inherit opacity-70">
                          {i + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {mode === "501" && (
            <div
              className={`game-panel relative mt-6 p-6 text-center border-t-4 ${c.accent.replace("text-", "border-")}`}
            >
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="board-stage relative mx-auto flex max-w-xs flex-col items-center">
                <div className="board-tilt board-rim board-wood aspect-square w-full p-4 sm:max-w-[20rem]">
                  <Dartboard
                    size={320}
                    className="mx-auto h-full w-full"
                    highlight={target === null ? DART_BEDS : []}
                    lastHit={lastBed}
                    impactKey={dartThrow}
                    onPick={
                      target !== null || confirmReset
                        ? undefined
                        : (bed) => {
                            const index = DART_BEDS.findIndex(
                              (b) => b.segment === bed.segment && b.ring === bed.ring,
                            );
                            if (index === -1) return;
                            setLastBed(null);
                            setDifficulty(index + 1);
                          }
                    }
                  />
                </div>
                <div className="scoreboard-slate -mt-6 w-11/12 rounded-xl px-4 py-3">
                  <p className="text-[0.6rem] font-black uppercase tracking-[0.24em] opacity-70">
                    Remaining
                  </p>
                  <p className="font-mono text-5xl font-black tabular-nums">{remaining}</p>
                </div>
              </div>
              <p className="mt-4 text-sm font-semibold">Choose a dart and question difficulty</p>
              <div role="group" aria-label="Dart score and difficulty" className="mt-2 flex flex-wrap justify-center gap-2">
                {DIFFICULTIES.map((level, index) => (
                  <Chip
                    key={level.level}
                    on={difficulty === level.level}
                    disabled={target!==null||confirmReset}
                    onClick={() => {
                      if (target !== null || confirmReset) return;
                      setLastBed(null);
                      setDifficulty(level.level);
                    }}
                  >
                    {DART_SCORES[index]} · {level.label}
                  </Chip>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-background/50 p-3 text-center">
                <div>
                  <strong className="block text-lg text-foreground">{visitQuestion + 1}/3</strong>
                  <span className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">
                    Question
                  </span>
                </div>
                <div>
                  <strong className="block text-lg text-gold">{visitScore}</strong>
                  <span className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">
                    Visit score
                  </span>
                </div>
                <div>
                  <strong className="block text-lg text-foreground">180</strong>
                  <span className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">
                    Visit max
                  </span>
                </div>
              </div>
              {recommendation&&target===null&&<p className="mt-4 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm text-primary">Suggested next dart: {recommendation.kind==="checkout"?"Take the available checkout":recommendation.kind==="setup"?"Single 1 to set up a double":recommendation.value+" points"}. Choose any legal option.</p>}
              {(DART_SCORES[difficulty-1]??60)>=remaining-1&&target===null&&<p className="mt-2 text-sm text-gold">A correct answer on the selected scoring dart would bust. Choose another dart, a setup dart or the checkout.</p>}
              {legalDoubleCheckout(remaining) ? (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Button
                    variant="outline"
                    disabled={target !== null || confirmReset || !questionReady}
                    onClick={() => {
                      if(!selectTarget(difficulty-1))return;
                      setCheckout(false);setSetupDart(false);
                    }}
                  >
                    Score {DART_SCORES[difficulty - 1]}
                  </Button>
                  <Button
                    disabled={target !== null || confirmReset || !questionReady}
                    onClick={() => {
                      if(!selectTarget(difficulty-1))return;
                      setCheckout(true);setSetupDart(false);
                    }}
                    className="bg-gold text-background hover:bg-gold/90"
                  >
                    {remaining === 50 ? "Checkout · Bullseye 50" : `Checkout · Double ${remaining / 2}`}
                  </Button>
                </div>
              ) : (
                <Button
                  className="mt-4 w-full font-bold uppercase tracking-[0.14em]"
                  disabled={target !== null || confirmReset || !questionReady}
                  onClick={() => {
                    if(!selectTarget(difficulty-1))return;
                    setCheckout(false);setSetupDart(false);
                  }}
                >
                  Start {DIFFICULTIES[difficulty - 1]?.label} question ·{" "}
                  {DART_SCORES[difficulty - 1]} points
                </Button>
              )}
              {canSetupDart(remaining)&&<Button variant="outline" className="mt-3 min-h-11 w-full" disabled={target!==null||confirmReset||!questionReady} onClick={()=>{if(selectTarget(difficulty-1)){setCheckout(false);setSetupDart(true);}}}>Setup dart · Single 1 · leave {remaining-1}</Button>}
              <p className="mt-3 text-xs text-muted-foreground">
                A visit is three questions. A bust restores the score at the start of the visit.
                Exact zero must be checked out on a double.
              </p>
            </div>
          )}

          {mode === "draft" && (
            <div
              className={`game-panel relative mt-6 p-4 space-y-2 border-t-4 ${c.accent.replace("text-", "border-")}`}
            >
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="board-stage relative">
                <div className="board-tilt board-rim board-wood relative space-y-2 p-3">
                  {DRAFT.map((x, i) => {
                    const signed = squad.includes(i);
                    return (
                      <button
                        key={x.name}
                        type="button"
                        disabled={signed || target !== null || confirmReset || !questionReady}
                        onClick={() => selectTarget(i)}
                        className={`card-holder flex w-full items-center gap-3 p-3 text-left transition-all ${signed ? "card-slide-in border-gold/60 bg-gold/10" : target === i ? "border-gold shadow-gold/20 shadow-lg" : "hover:border-gold/60"}`}
                      >
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gold/12">
                          <span className="font-display text-xl text-gold">{x.rating}</span>
                        </span>
                        <span className="flex-1">
                          <span className="block font-display text-xl">{x.name}</span>
                          <span className="block text-[0.62rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                            {x.role}
                          </span>
                        </span>
                        {signed && (
                          <span className="game-feedback game-feedback-success">
                            <Check className="size-4" /> Signed
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {mode === "bingo" && (
            <div
              className={`game-panel relative mt-6 p-4 border-t-4 ${c.accent.replace("text-", "border-")}`}
            >
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="relative mb-3 flex items-center justify-between">
                <p className="text-[0.6rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Your card
                </p>
                <span className="game-feedback game-feedback-info">
                  {mine.length}/{BINGO.length} marked
                </span>
              </div>
              <div className="board-stage relative">
                <div className="board-tilt board-rim board-felt p-4 sm:p-6">
                  <div className="bingo-stock rounded-xl p-3" role="group" aria-label="Bingo card">
                    <div className="mb-2 grid grid-cols-4 gap-2">
                      {["F", "A", "N", "Z"].map((ch) => (
                        <span
                          key={ch}
                          className="rounded-md bg-destructive py-1 text-center font-display text-2xl leading-none text-destructive-foreground"
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {BINGO.map((label, i) => {
                        const own = mine.includes(i);
                        const TileIcon = BINGO_ICONS[label] ?? Star;
                        const tone = [
                          "text-chart-1",
                          "text-chart-2",
                          "text-chart-3",
                          "text-chart-4",
                          "text-chart-5",
                        ][i % 5];
                        return (
                          <button
                            key={label}
                            type="button"
                            disabled={own || target !== null || confirmReset || !questionReady}
                            onClick={() => selectTarget(i)}
                            aria-pressed={target === i}
                            className={`bingo-cell flex aspect-square flex-col items-center justify-center gap-1.5 px-1 text-center text-[0.6rem] font-bold uppercase leading-tight tracking-wide transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-default ${
                              target === i ? "ring-2 ring-gold" : ""
                            } ${tone}`}
                          >
                            <TileIcon className="size-5 text-current" />
                            <span className="leading-none">{label}</span>
                            {own && <span className="daub-mark" aria-hidden />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === "tower" && (
            <div className="game-panel relative mt-6 overflow-hidden border-t-4 border-secondary p-5">
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="relative flex items-center justify-between">
                <div>
                  <p className="eyebrow">Eight-level challenge</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Every correct answer raises the platform one level.
                  </p>
                </div>
                <div className="flex gap-1" aria-label={`${lives} lives remaining`}>
                  {[0, 1, 2].map((life) => (
                    <Heart
                      key={life}
                      className={`size-5 ${life < lives ? "fill-destructive text-destructive" : "text-muted"}`}
                    />
                  ))}
                </div>
              </div>
              <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Array.from({ length: 8 }, (_, index) => {
                  const level = index + 1;
                  const cleared = level <= towerLevel;
                  const current = level === towerLevel + 1;
                  return (
                    <div
                      key={level}
                      className={`relative flex h-20 flex-col items-center justify-center rounded-2xl border transition-all ${
                        cleared
                          ? "border-secondary bg-secondary/20 text-secondary"
                          : current
                            ? "border-gold bg-gold/10 text-gold shadow-lg shadow-gold/10"
                            : "border-border bg-surface/60 text-muted-foreground"
                      }`}
                    >
                      <Layers className="size-5" />
                      <span className="mt-1 text-[0.6rem] font-black uppercase tracking-[0.16em]">
                        Level {level}
                      </span>
                      {cleared && <Check className="absolute right-2 top-2 size-3.5" />}
                    </div>
                  );
                })}
              </div>
              <Button
                className="relative mt-5 w-full font-bold uppercase tracking-[0.14em]"
                disabled={target !== null || confirmReset || !questionReady}
                onClick={() => selectTarget(round)}
              >
                <Zap className="size-4" /> Answer for level {towerLevel + 1}
              </Button>
            </div>
          )}

          {mode === "cards" && (
            <div className="game-panel relative mt-6 overflow-hidden border-t-4 border-secondary p-5">
              <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
              <div className="relative flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Survival deck</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Collect ten cards before your two lives run out.
                  </p>
                </div>
                <div className="flex gap-1" aria-label={`${lives} lives remaining`}>
                  {[0, 1].map((life) => (
                    <Heart
                      key={life}
                      className={`size-5 ${life < lives ? "fill-destructive text-destructive" : "text-muted"}`}
                    />
                  ))}
                </div>
              </div>
              <div className="relative mt-5 grid grid-cols-5 gap-2">
                {Array.from({ length: 10 }, (_, index) => {
                  const earned = index < cardWins;
                  return (
                    <div
                      key={index}
                      className={`aspect-[3/4] rounded-xl border p-1.5 transition-all ${
                        earned
                          ? "card-slide-in border-secondary bg-secondary/20 text-secondary"
                          : "border-border bg-surface/70 text-muted-foreground"
                      }`}
                    >
                      <div className="flex h-full flex-col items-center justify-center rounded-lg border border-current/15">
                        {earned ? <Trophy className="size-5" /> : <BarChart3 className="size-5" />}
                        <span className="mt-1 text-[0.52rem] font-black uppercase">
                          {index + 1}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Button
                className="relative mt-5 w-full font-bold uppercase tracking-[0.14em]"
                disabled={target !== null || confirmReset || !questionReady}
                onClick={() => selectTarget(round)}
              >
                <Target className="size-4" /> Challenge next card
              </Button>
            </div>
          )}

          {feedback && (
            <p role="status" className="mt-4 text-center text-sm font-semibold text-muted-foreground">
              {feedback}
            </p>
          )}

          {target !== null && (
            <QuestionCard
              modeSlug={
                mode === "501"
                  ? "sports-501"
                  : mode === "draft"
                    ? "draft-xi"
                    : mode === "tower"
                      ? "category-tower"
                      : mode === "cards"
                        ? "stat-cards"
                        : mode
              }
              key={`${gameEpoch}-${mode}-${round}-${target}`}
              turnKey={`${gameEpoch}-${mode}-${round}-${target}`}
              sportId={questionSport}
              categoryKey={null}
              difficulty={mode === "501" ? target + 1 : difficulty}
              bank={bank}
              accentClass={c.accent}
              onResolved={resolve}
              onUnavailableCancel={cancelQuestion}
              rewardLabel={() =>
                mode === "territory"
                  ? `Zone ${target + 1} · answer to capture`
                  : mode === "501"
                    ? checkout
                      ? remaining === 50 ? "Checkout · Bullseye 50" : `Checkout · Double ${remaining / 2}`
                      : setupDart ? "Set-up · Single 1" : `${DIFFICULTIES[target]?.label ?? "Question"} · ${DART_SCORES[target] ?? 25} points`
                    : mode === "draft"
                      ? `Sign ${DRAFT[target]?.name ?? "the athlete"}`
                      : mode === "tower"
                        ? `Level ${towerLevel + 1} · answer to climb`
                        : mode === "cards"
                          ? `Card ${cardWins + 1} · answer to collect`
                          : `Square · ${BINGO[target]}`
              }
            />

          )}
        </>
      )}
    </div>
  );
}
