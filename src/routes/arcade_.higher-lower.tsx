import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { QuickGameGuide } from "@/components/game/QuickGameGuide";
import {createComparisonGate,readPracticeBest} from "@/lib/gameSessionSafety";
import { ArrowDown, ArrowUp, ChevronLeft, Heart, RotateCcw, Trophy, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SideAdRail, TopAdBanner } from "@/components/site/AdSlots";
import { DIFFICULTIES } from "@/lib/fanzeno";
import { Chip, Label } from "@/components/game/ArcadeSetup";
import { fetchHigherLowerCards } from "@/lib/arcadeContent";
import { scoreQuestion } from "@/lib/arcadeQuiz";
import { makeHigherLowerRun, type ComparisonPair } from "@/lib/higherLower";

export const Route = createFileRoute("/arcade_/higher-lower")({
  head: () => ({
    meta: [
      { title: "Higher or Lower — Fanzeno Arcade" },
      {
        name: "description",
        content: "Compare like-for-like sports records and build the longest Fanzeno streak.",
      },
    ],
  }),
  component: HigherLowerPage,
});

type Card = { name: string; value: number; display: string; metric: string; sport: string };
type Guess = "higher" | "same" | "lower";

const CARDS: Card[] = [
  {
    name: "Sachin Tendulkar",
    value: 15921,
    display: "15,921",
    metric: "Test runs",
    sport: "Cricket",
  },
  { name: "Ricky Ponting", value: 13378, display: "13,378", metric: "Test runs", sport: "Cricket" },
  {
    name: "Jacques Kallis",
    value: 13289,
    display: "13,289",
    metric: "Test runs",
    sport: "Cricket",
  },
  { name: "Rahul Dravid", value: 13288, display: "13,288", metric: "Test runs", sport: "Cricket" },
  { name: "Alastair Cook", value: 12472, display: "12,472", metric: "Test runs", sport: "Cricket" },
  {
    name: "Wayne Gretzky",
    value: 2857,
    display: "2,857",
    metric: "NHL career points",
    sport: "Ice hockey",
  },
  {
    name: "Jaromír Jágr",
    value: 1921,
    display: "1,921",
    metric: "NHL career points",
    sport: "Ice hockey",
  },
  {
    name: "Mark Messier",
    value: 1887,
    display: "1,887",
    metric: "NHL career points",
    sport: "Ice hockey",
  },
  {
    name: "Gordie Howe",
    value: 1850,
    display: "1,850",
    metric: "NHL career points",
    sport: "Ice hockey",
  },
  { name: "Jack Nicklaus", value: 18, display: "18", metric: "Men's major titles", sport: "Golf" },
  { name: "Tiger Woods", value: 15, display: "15", metric: "Men's major titles", sport: "Golf" },
  { name: "Ben Hogan", value: 9, display: "9", metric: "Men's major titles", sport: "Golf" },
  { name: "Gary Player", value: 9, display: "9", metric: "Men's major titles", sport: "Golf" },
  { name: "Tom Watson", value: 8, display: "8", metric: "Men's major titles", sport: "Golf" },
  {
    name: "Roger Federer",
    value: 103,
    display: "103",
    metric: "ATP singles titles",
    sport: "Tennis",
  },
  { name: "Rafael Nadal", value: 92, display: "92", metric: "ATP singles titles", sport: "Tennis" },
  { name: "Andre Agassi", value: 60, display: "60", metric: "ATP singles titles", sport: "Tennis" },
  { name: "Boris Becker", value: 49, display: "49", metric: "ATP singles titles", sport: "Tennis" },
  {
    name: "Michael Schumacher",
    value: 91,
    display: "91",
    metric: "Formula 1 race wins",
    sport: "Formula 1",
  },
  {
    name: "Sebastian Vettel",
    value: 53,
    display: "53",
    metric: "Formula 1 race wins",
    sport: "Formula 1",
  },
  {
    name: "Alain Prost",
    value: 51,
    display: "51",
    metric: "Formula 1 race wins",
    sport: "Formula 1",
  },
  {
    name: "Ayrton Senna",
    value: 41,
    display: "41",
    metric: "Formula 1 race wins",
    sport: "Formula 1",
  },
];

function HigherLowerPage() {
  const [difficulty, setDifficulty] = useState(2);
  const [runSeed, setRunSeed] = useState(0);
  const [cards, setCards] = useState(CARDS);
  const [loadingCards, setLoadingCards] = useState(true);
  const [loadNotice, setLoadNotice] = useState<string | null>(null);
  const [source, setSource] = useState<"bundled"|"catalogue">("bundled");
  const [activeRun,setActiveRun]=useState<ComparisonPair<Card>[]|null>(null);
  const [confirmRestart,setConfirmRestart]=useState(false);
  useEffect(() => {
    setRunSeed(Math.floor(Math.random() * 100_000));
  }, []);
  useEffect(() => {
    let live = true;
    setLoadingCards(true);
    setLoadNotice(null);
    void fetchHigherLowerCards(difficulty)
      .then((next) => {
        if (!live) return;
        // Four unrelated cards cannot form a fair comparison round. Require a
        // real, like-for-like pair pool before switching away from offline play.
        const pairs = makeHigherLowerRun(next, difficulty, 1, 15);
        if (pairs.length >= 4) {setCards(next);setSource("catalogue");}
        else {
          setCards(CARDS);setSource("bundled");
          setLoadNotice("Not enough comparable catalogue records at this level; using offline practice cards.");
        }
        setRunSeed(Math.floor(Math.random() * 100_000));
      })
      .catch(() => {
        if (!live) return;
        setCards(CARDS);setSource("bundled");
        setLoadNotice("Bundled practice records loaded; online comparisons are temporarily unavailable.");
      })
      .finally(() => live && setLoadingCards(false));
    return () => {
      live = false;
    };
  }, [difficulty]);
  const preparedRun = useMemo(() => makeHigherLowerRun(cards, difficulty, runSeed), [cards, difficulty, runSeed]);
  // Freeze the exact comparison set at Start, not at each render or late fetch.
  const run=activeRun??preparedRun;
  const [round, setRound] = useState(0);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [storageUnavailable,setStorageUnavailable]=useState(false);
  const gate=useRef(createComparisonGate());

  useEffect(() => {
    try {setBest(readPracticeBest(window.localStorage.getItem(`fanzeno:higher-lower:best:${difficulty}`)));setStorageUnavailable(false);}
    catch {setBest(0);setStorageUnavailable(true);}
  }, [difficulty]);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const pair = run[round];
  const finished = activeRun!==null && ((lives === 0 && !revealed) || round >= run.length);

  const choose = (guess: Guess) => {
    if (!activeRun || !pair || revealed || loadingCards || finished || lives===0 || confirmRestart || !gate.current.choose()) return;
    const comparison = Math.sign(pair.b.value - pair.a.value);
    const correct =
      (guess === "higher" && comparison > 0) ||
      (guess === "lower" && comparison < 0) ||
      (guess === "same" && comparison === 0);
    const nextStreak = correct ? streak + 1 : 0;
    setRevealed(true);
    setLastCorrect(correct);
    setStreak(nextStreak);
    if (correct) {
      const nextScore = score + scoreQuestion(difficulty, nextStreak);
      setScore(nextScore);
      const nextBest=Math.max(best,nextStreak);
      setBest(nextBest);
      try{window.localStorage.setItem(`fanzeno:higher-lower:best:${difficulty}`,String(nextBest));setStorageUnavailable(false);}catch{setStorageUnavailable(true);}
    } else {
      setLives((value) => Math.max(0, value - 1));
    }
  };

  const next = () => {
    if(!activeRun||confirmRestart||!revealed||!gate.current.next())return;
    setRound((value) => value + 1);
    setRevealed(false);
    setLastCorrect(null);
  };

  const reset = () => {
    gate.current.reset();
    setActiveRun(null);
    setConfirmRestart(false);
    setRound(0);
    setLives(3);
    setScore(0);
    setStreak(0);
    setRevealed(false);
    setLastCorrect(null);
    setRunSeed(Math.floor(Math.random() * 100_000));
  };

  const changeDifficulty=(level:number)=>{if(activeRun||level===difficulty)return;setLoadingCards(true);setDifficulty(level);reset();};
  const startPractice=()=>{if(activeRun||loadingCards||!preparedRun.length)return;gate.current.reset();setActiveRun(preparedRun);};

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <SideAdRail placement="arcade" />
      <QuickGameGuide game="higher-lower"/>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back" asChild>
          <Link to="/arcade">
            <ChevronLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <p className="eyebrow">Fanzeno arcade</p>
          <h1 className="mt-1 text-4xl">Higher or Lower</h1>
        </div>
        <ArrowUp className="size-7 text-primary" />
        <ArrowDown className="size-7 text-gold" />
      </div>
      <TopAdBanner placement="arcade-higher-lower" />

      {storageUnavailable&&<p role="status" className="mt-3 text-xs text-muted-foreground">Best streak is kept for this session only because device storage is unavailable.</p>}
      {!activeRun ? <section className="panel mt-6 p-5 sm:p-6" aria-labelledby="higher-lower-setup">
        <h2 id="higher-lower-setup" className="text-2xl">Set up your practice run</h2>
        <p className="mt-2 text-sm text-muted-foreground">Compare the same sports statistic. Higher, Same or Lower — three mistakes end the run. This is local practice, not ranked play.</p>
        <Label>Difficulty</Label>
        <div role="group" aria-label="Comparison difficulty" className="flex flex-wrap gap-2">
          {DIFFICULTIES.map(d=><Chip key={d.level} on={difficulty===d.level} onClick={()=>changeDifficulty(d.level)}>{d.label}</Chip>)}
        </div>
        <div role="status" className="mt-4 rounded-xl border border-border bg-background/40 p-4 text-sm">
          {loadingCards?"Preparing comparable records…":preparedRun.length?source==="catalogue"?"Catalogue records ready.":"Bundled practice records ready.":"No comparable records for this level."}
          {!loadingCards&&loadNotice&&<p className="mt-1 text-xs text-muted-foreground">{loadNotice}</p>}
          {!loadingCards&&preparedRun.length>0&&<p className="mt-1 text-xs text-muted-foreground">{preparedRun.length} comparisons · Best streak at this level {best}</p>}
        </div>
        <Button type="button" className="mt-4 min-h-11 w-full" disabled={loadingCards||!preparedRun.length} onClick={startPractice}>Start practice</Button>
      </section> : !finished && pair ? (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-semibold text-muted-foreground">{DIFFICULTIES.find(d=>d.level===difficulty)?.label} · {source==="catalogue"?"Catalogue practice":"Bundled practice"}</p><p className="mt-1 text-sm font-semibold">Choose for the second athlete</p></div>
            <div className="text-right"><p className="font-display text-3xl text-primary">{score}</p><p className="text-xs text-muted-foreground">Score</p></div>
          </div>
          {confirmRestart?<div role="alert" className="panel mt-4 space-y-3 p-4"><p>End this run and discard the current score?</p><div className="flex flex-wrap gap-2"><Button type="button" variant="destructive" onClick={reset}>End run</Button><Button type="button" variant="outline" onClick={()=>setConfirmRestart(false)}>Keep playing</Button></div></div>:<Button type="button" variant="outline" className="mt-3 min-h-11" onClick={()=>setConfirmRestart(true)}>End run / change setup</Button>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <StatCard card={pair.a} revealed />
            <StatCard card={pair.b} revealed={revealed} />
          </div>
          {loadingCards && <p className="mt-3 text-center text-xs text-muted-foreground">Refreshing verified records…</p>}
          {!revealed ? (
            <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
              <Button
                size="lg"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 shadow-[0_6px_0_color-mix(in_oklab,var(--color-primary)_55%,black)] active:translate-y-1 active:shadow-none sm:text-2xl"
                disabled={loadingCards||confirmRestart}
                onClick={() => choose("higher")}
              >
                <ArrowUp className="size-5" /> Higher
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 active:translate-y-1 sm:text-2xl"
                disabled={loadingCards||confirmRestart}
                onClick={() => choose("same")}
              >
                Same
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 shadow-[0_6px_0_color-mix(in_oklab,var(--color-gold)_55%,black)] active:translate-y-1 active:shadow-none sm:text-2xl"
                disabled={loadingCards||confirmRestart}
                onClick={() => choose("lower")}
              >
                <ArrowDown className="size-5" /> Lower
              </Button>
            </div>
          ) : (
            <div
              className={`game-card mt-4 p-4 text-center ${lastCorrect ? "border-primary/60" : "border-destructive/60"}`}
            >
              <p className="font-display text-3xl">{lastCorrect ? "Correct!" : "Not this time"}</p>
              <Button className="mt-3 w-full" disabled={confirmRestart} onClick={next}>
                {lives===0||round+1>=run.length?"See results":"Next comparison"}
              </Button>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-surface/60 px-4 py-3">
            <span className="flex items-center gap-1" aria-label={`${lives} lives remaining`}>
              <span className="sr-only">{lives} lives remaining</span>
              {[0, 1, 2].map((life) => (
                <Heart
                  key={life}
                  className={`size-5 ${life < lives ? "fill-destructive text-destructive" : "text-muted"}`}
                />
              ))}
            </span>
            <span className="text-xs font-bold text-muted-foreground">
              Round {round + 1}/{run.length} · Streak {streak}
            </span>
          </div>
        </>
      ) : (
        <div className="game-card mt-8 p-8 text-center">
          <Trophy className="mx-auto size-14 text-gold" />
          <p className="eyebrow mt-4">Run complete</p>
          <h2 className="mt-2 text-5xl">{score}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Best streak at this level {best} · {Math.min(round, run.length)} comparisons
          </p>
          <Button className="mt-6 w-full min-h-11" onClick={reset}>
            <RotateCcw className="size-4" /> Set up another run
          </Button>
          <Button variant="outline" asChild className="mt-2 w-full min-h-11"><Link to="/arcade">Choose another game</Link></Button>
        </div>
      )}
    </div>
  );
}

function StatCard({ card, revealed }: { card: Card; revealed: boolean }) {
  return (
    <div className="game-card card-3d relative min-h-56 overflow-hidden border-t-4 border-primary p-6 text-center">
      <div className="stadium-line pointer-events-none absolute inset-0 opacity-30" />
      <p className="relative text-[0.62rem] font-black uppercase tracking-[0.18em] text-primary">
        {card.sport}
      </p>
      <h2 className="relative mt-4 font-display text-3xl">{card.name}</h2>
      <p className="relative mt-2 text-xs text-muted-foreground">{card.metric}</p>
      <div className="relative mt-5 min-h-14">
        {revealed ? (
          <p className="card-flip-in font-display text-5xl text-gold drop-shadow-[0_4px_0_rgba(0,0,0,0.45)]">
            {card.display}
          </p>
        ) : (
          <p className="font-display text-5xl text-muted-foreground">?</p>
        )}
      </div>
      {!revealed && (
        <p className="relative mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
          <Zap className="size-3 text-gold" /> Higher or lower?
        </p>
      )}
    </div>
  );
}
