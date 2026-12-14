import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {useAuth} from "@/hooks/useAuth";
import {useDeviceCheckpoint} from "@/hooks/useDeviceCheckpoint";
import {createComparisonSession,comparisonStamp,chooseComparison,advanceComparison,comparisonSaveKey,comparisonBestKey,encodeComparisonSave,decodeComparisonSave,type ComparisonSession,type ComparisonGuess} from "@/lib/comparisonSession";
import { QuickGameGuide } from "@/components/game/QuickGameGuide";
import {readPracticeBest} from "@/lib/gameSessionSafety";
import { ArrowDown, ArrowUp, ChevronLeft, Heart, RotateCcw, Trophy, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SideAdRail, TopAdBanner } from "@/components/site/AdSlots";
import { DIFFICULTIES } from "@/lib/fanzeno";
import { Chip, Label } from "@/components/game/ArcadeSetup";
import { fetchHigherLowerCards } from "@/lib/arcadeContent";
import { makeHigherLowerRun } from "@/lib/higherLower";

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
const checkpointCodec={encode:encodeComparisonSave,decode:decodeComparisonSave};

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

function HigherLowerPage(){
 const {user,loading}=useAuth();
 if(loading)return <main className="mx-auto max-w-xl p-6"><p role="status">Checking local practice setup…</p></main>;
 return <HigherLowerSession key={user?.id??"guest"} accountId={user?.id}/>;
}
function HigherLowerSession({accountId}:{accountId?:string|undefined}){
 const [difficulty,setDifficulty]=useState(2),[runSeed,setRunSeed]=useState(0);
 const [cards,setCards]=useState(CARDS),[loadingCards,setLoadingCards]=useState(true);
 const [loadNotice,setLoadNotice]=useState<string|null>(null);
 const [source,setSource]=useState<"bundled"|"catalogue">("bundled");
 const [bundledOnly,setBundledOnly]=useState(false);
 const [session,setSession]=useState<ComparisonSession|null>(null);
 const [confirm,setConfirm]=useState<"end"|"discard"|"disable"|null>(null);
 const [setupError,setSetupError]=useState("");
 const [storedBest,setStoredBest]=useState(0),[storageUnavailable,setStorageUnavailable]=useState(false);
 const checkpoint=useDeviceCheckpoint(comparisonSaveKey(accountId),session?.snapshot??null,checkpointCodec);
 const inRun=!!session,hasOffer=!!checkpoint.offer;
 const level=session?.snapshot.difficulty??difficulty;
 const bestKey=comparisonBestKey(accountId,level);

 // Never request another comparison set while offering or restoring a checkpoint.
 useEffect(()=>{
  if(!checkpoint.ready||hasOffer||inRun)return;
  let live=true;
  setLoadingCards(true);setLoadNotice(null);
  setRunSeed(Math.floor(Math.random()*100000));
  if(bundledOnly){setCards(CARDS);setSource("bundled");setLoadingCards(false);return;}
  void fetchHigherLowerCards(difficulty).then(next=>{
   if(!live)return;
   const pairs=makeHigherLowerRun(next,difficulty,1,15);
   if(pairs.length>=4){setCards(next);setSource("catalogue");}
   else{setCards(CARDS);setSource("bundled");setLoadNotice("Not enough comparable catalogue records at this level; using bundled practice cards.");}
  }).catch(()=>{
   if(!live)return;setCards(CARDS);setSource("bundled");setLoadNotice("Catalogue temporarily unavailable. Bundled practice records are ready.");
  }).finally(()=>{if(live)setLoadingCards(false);});
  return()=>{live=false;};
 },[checkpoint.ready,hasOffer,inRun,difficulty,bundledOnly]);
 useEffect(()=>{
  try{setStoredBest(readPracticeBest(window.localStorage.getItem(bestKey)));setStorageUnavailable(false);}
  catch{setStoredBest(0);setStorageUnavailable(true);}
 },[bestKey]);
 const runBest=session?.bestStreak??0;
 useEffect(()=>{
  if(!runBest)return;
  try{
   const previous=readPracticeBest(window.localStorage.getItem(bestKey)),next=Math.max(previous,runBest);
   if(next>previous)window.localStorage.setItem(bestKey,String(next));
   setStoredBest(next);setStorageUnavailable(false);
  }catch{setStorageUnavailable(true);}
 },[runBest,bestKey]);
 const preparedRun=useMemo(()=>makeHigherLowerRun(cards,difficulty,runSeed),[cards,difficulty,runSeed]);
 const run=session?.snapshot.pairs??preparedRun;
 const round=session?.round??0,lives=session?.lives??3,score=session?.score??0,streak=session?.streak??0;
 const best=Math.max(storedBest,runBest),revealed=!!session?.revealed,lastCorrect=session?.lastCorrect??null;
 const finished=!!session?.finished,pair=run[round],stamp=session?comparisonStamp(session):null;
 const confirmRestart=confirm!==null;
 const choose=(guess:ComparisonGuess)=>{
  if(!stamp||confirmRestart)return;
  setSession(s=>s?chooseComparison(s,stamp,guess):s);
 };
 const next=()=>{
  if(!stamp||confirmRestart)return;
  setSession(s=>s?advanceComparison(s,stamp):s);
 };
 const reset=()=>{
  if(checkpoint.hasPrevious)checkpoint.discard();
  checkpoint.setSave(false);setSession(null);setConfirm(null);setLoadingCards(true);setSetupError("");
  setRunSeed(Math.floor(Math.random()*100000));
 };
 const changeDifficulty=(level:number)=>{
  if(inRun||hasOffer||level===difficulty)return;
  setLoadingCards(true);setDifficulty(level);setSetupError("");
 };
 const startPractice=()=>{
  if(!checkpoint.ready||inRun||hasOffer||loadingCards||!preparedRun.length||confirmRestart)return;
  try{
   const next=createComparisonSession(crypto.randomUUID(),difficulty,source,preparedRun);
   if(!next){setSetupError("Comparison records could not be validated. Try bundled practice.");return;}
   setSession(s=>s??next);setSetupError("");
  }catch{setSetupError("Unable to start this run. Try again.");}
 };
 const resume=()=>{
  const next=checkpoint.resume();if(!next)return;
  setSession(next);setDifficulty(next.snapshot.difficulty);setSource(next.snapshot.source);setLoadingCards(false);setConfirm(null);
 };
 const saveControl=<div className="mt-4 rounded-xl border border-border p-3 space-y-1">
  <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={checkpoint.save} disabled={!checkpoint.ready||!checkpoint.available} onChange={e=>{
   if(e.target.checked)checkpoint.setSave(true);
   else if(checkpoint.hasPrevious&&inRun)setConfirm("disable");
   else checkpoint.setSave(false);
  }}/>Save this run on this device</label>
  <p className="text-xs text-muted-foreground">Optional. Exact comparison cards, guesses and reveal state are saved locally. Resume for seven days after the last checkpoint; delete the checkpoint or clear browser storage to remove it. Best streak is stored separately on this device. No account XP or ranked result.</p>
  {checkpoint.save&&checkpoint.savedAt!==null&&<p role="status" className="text-xs text-primary">Checkpoint saved · {new Date(checkpoint.savedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</p>}
 </div>;
 const confirmation=confirm&&<div className="panel mt-4 space-y-3 p-4" role="group" aria-label="Confirm comparison change">
  <p className="text-sm">{confirm==="end"?"End this run and clear its saved checkpoint, if any?":confirm==="discard"?"Delete the saved comparison run?":"Turn off saving and delete the checkpoint? You can keep playing."}</p>
  <div className="flex flex-wrap gap-2"><Button variant="destructive" onClick={()=>{if(confirm==="end"){reset();return;}checkpoint.discard();checkpoint.setSave(false);setConfirm(null);}}>Confirm</Button><Button variant="outline" onClick={()=>setConfirm(null)}>Keep playing</Button></div>
 </div>;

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
      {checkpoint.notice&&<p role="status" className="panel mt-4 p-3 text-sm">{checkpoint.notice}</p>}
      {!checkpoint.ready?<p role="status" className="mt-6">Checking saved local practice…</p>:!inRun&&checkpoint.offer?<section className="panel mt-6 space-y-3 p-5"><h2 className="text-2xl font-semibold">Continue saved comparison run</h2><p className="text-sm text-muted-foreground">{checkpoint.offer.session.finished?"Completed":"Comparison "+(checkpoint.offer.session.round+1)} · {checkpoint.offer.session.lives} lives remaining · {checkpoint.offer.session.score} points</p><div className="flex flex-wrap gap-2"><Button onClick={resume}>Resume run</Button><Button variant="outline" onClick={()=>setConfirm("discard")}>Discard saved run</Button></div>{confirmation}</section>:!inRun ? <section className="panel mt-6 p-5 sm:p-6" aria-labelledby="higher-lower-setup">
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
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" aria-pressed={bundledOnly} onClick={()=>{setLoadingCards(true);setBundledOnly(v=>!v);}}>{bundledOnly?"Try catalogue records":"Use bundled practice"}</Button></div>
        {setupError&&<p role="alert" className="mt-3 text-sm text-destructive">{setupError}</p>}
        {checkpoint.hasPrevious&&checkpoint.available&&<Button variant="outline" className="mt-3" onClick={()=>setConfirm("discard")}>Clear previous checkpoint</Button>}
        {saveControl}{confirmation}
        <Button type="button" className="mt-4 min-h-11 w-full" disabled={loadingCards||!preparedRun.length||confirmRestart} onClick={startPractice}>Start practice</Button>
      </section> : !finished && pair ? (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-semibold text-muted-foreground">{DIFFICULTIES.find(d=>d.level===level)?.label} · {session?.snapshot.source==="catalogue"?"Catalogue practice":"Bundled practice"}</p><p className="mt-1 text-sm font-semibold">Choose for the second athlete</p></div>
            <div className="text-right"><p className="font-display text-3xl text-primary">{score}</p><p className="text-xs text-muted-foreground">Score</p></div>
          </div>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={()=>setConfirm("end")}>End run / change setup</Button>
          {confirmation}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <StatCard card={pair.a} revealed />
            <StatCard card={pair.b} revealed={revealed} />
          </div>
          {!revealed ? (
            <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
              <Button
                size="lg"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 shadow-[0_6px_0_color-mix(in_oklab,var(--color-primary)_55%,black)] active:translate-y-1 active:shadow-none sm:text-2xl"
                disabled={confirmRestart}
                onClick={() => choose("higher")}
              >
                <ArrowUp className="size-5" /> Higher
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 active:translate-y-1 sm:text-2xl"
                disabled={confirmRestart}
                onClick={() => choose("same")}
              >
                Same
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="h-16 min-w-0 px-1 font-display text-base tracking-wide sm:px-2 shadow-[0_6px_0_color-mix(in_oklab,var(--color-gold)_55%,black)] active:translate-y-1 active:shadow-none sm:text-2xl"
                disabled={confirmRestart}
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
          {saveControl}
        </>
      ) : (
        <div className="game-card mt-8 p-8 text-center">
          <Trophy className="mx-auto size-14 text-gold" />
          <p className="eyebrow mt-4">Run complete</p>
          <h2 className="mt-2 text-5xl">{score}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Best streak at this level {best} · {Math.min(round, run.length)} comparisons
          </p>
          <Button className="mt-6 w-full min-h-11" onClick={()=>setConfirm("end")}>
            <RotateCcw className="size-4" /> Set up another run
          </Button>
          <Button variant="outline" asChild className="mt-2 w-full min-h-11"><Link to="/arcade">Choose another game</Link></Button>
          {saveControl}{confirmation}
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
