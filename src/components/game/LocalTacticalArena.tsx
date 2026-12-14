import {useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {ArrowLeft,Gamepad2,Users,Trophy,Save,History} from "lucide-react";
import {Button} from "@/components/ui/button";
import {TacticalBoard} from "@/components/game/TacticalBoard";
import {tacticalLanding} from "@/lib/tacticalBoard";
import {fetchSports} from "@/lib/fanzeno";
import {fetchClueBank} from "@/lib/arcadeQuiz";
import {availablePracticeSports} from "@/lib/practiceCriteria";
import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {QuestionCard} from "@/components/game/QuestionCard";
import type {LocalTacticalMode} from "@/lib/localTactical";
import {createLocalSeries,localTurnStamp,selectLocalSeries,answerLocalSeries,passLocalSeries,rematchLocalSeries,localSaveKey,encodeLocalSave,decodeLocalSave,updateLocalSave,LOCAL_SERIES_MAX_ROUNDS,LOCAL_SAVE_TTL_MS,type LocalSeries} from "@/lib/localTacticalSeries";

type SavedOffer=NonNullable<ReturnType<typeof decodeLocalSave>>;
const modeLabel=(mode:LocalTacticalMode)=>mode==="connect-four"?"Connect Four":"Tic-Tac-Toe";

export function LocalTacticalArena({initialMode:mode="connect-four",accountId}:{initialMode?:LocalTacticalMode;accountId?:string|undefined}){
 const [names,setNames]=useState(["Player 1","Player 2"]);
 const [sport,setSport]=useState("");
 const [session,setSession]=useState<LocalSeries|null>(null);
 const [save,setSave]=useState(false),[storageReady,setStorageReady]=useState(false);
 const [storageAvailable,setStorageAvailable]=useState(true);
 const [offer,setOffer]=useState<SavedOffer|null>(null),[notice,setNotice]=useState("");
 const [savedAt,setSavedAt]=useState<number|null>(null);
 const [confirm,setConfirm]=useState<"end"|"discard"|"disable"|null>(null);
 const expected=useRef<string|null>(null);
 const key=localSaveKey(accountId,mode);
 const sportsQuery=useQuery({queryKey:["sports"],queryFn:fetchSports});
 const bankQuery=useQuery({queryKey:["clue-bank"],queryFn:fetchClueBank});
 const sports=availablePracticeSports(sportsQuery.data,bankQuery.data);
 const selected=sports.find(s=>s.id===sport)?.id??sports[0]?.id??"";
 const catalogFailed=sportsQuery.isError||bankQuery.isError;
 const game=session?.game,stamp=session?localTurnStamp(session):null;
 const active=game?.seat==="them"?1:0;
 const activeSport=session?.snapshot.sportId??selected;
 const canAsk=!!activeSport&&!catalogFailed&&sports.some(s=>s.id===activeSport);
 const name=(i:number)=>session?.snapshot.names[i]??names[i]?.trim()??"Player "+(i+1);
 const board=(game?.board??[]).map(v=>v==="me"?1 as const:v==="them"?2 as const:0 as const);

 useEffect(()=>{
  try{
   const raw=window.localStorage.getItem(key);
   expected.current=raw;
   const saved=decodeLocalSave(raw,mode,Date.now());
   setOffer(saved);setSavedAt(saved?.savedAt??null);
   if(raw&&!saved)setNotice("A previous saved match is expired or invalid. You can replace it with a new saved match.");
  }catch{setStorageAvailable(false);setNotice("Device storage is unavailable. You can still play without saving.");}
  setStorageReady(true);
  const changed=(event:StorageEvent)=>{
   if((event.key===key||event.key===null)&&event.newValue!==expected.current){
    setSave(false);setStorageAvailable(false);setOffer(null);
    setNotice("A different tab changed this saved match. Your current game can continue, but saving is paused. Reopen this game to review the latest saved match.");
   }
  };
  window.addEventListener("storage",changed);
  return()=>window.removeEventListener("storage",changed);
 },[key,mode]);

 // Selection alone doesn't change the snapshot. Only completed local turns
 // and rematches refresh the checkpoint. No question text is written.
 const snapshot=session?.snapshot;
 useEffect(()=>{
  if(!save||!storageReady||!storageAvailable||!session)return;
  const now=Date.now(),raw=encodeLocalSave(session,now);
  let result:ReturnType<typeof updateLocalSave>;
  try{result=updateLocalSave(window.localStorage,key,expected.current,raw);}catch{result="unavailable";}
  if(result==="saved"){expected.current=raw;setSavedAt(now);setNotice("");}
  else{setSave(false);setStorageAvailable(false);setNotice(result==="conflict"?"The saved match changed in another tab. Keep playing without overwriting it.":"Could not save this match. Your current board is still available here.");}
 // snapshot changes only on a completed move/round, never a pending selection.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[snapshot,save,storageReady,storageAvailable,key]);

 const discardSave=()=>{
  if(!storageAvailable)return false;
  let result:ReturnType<typeof updateLocalSave>;
  try{result=updateLocalSave(window.localStorage,key,expected.current,null);}catch{result="unavailable";}
  if(result==="saved"){expected.current=null;setOffer(null);setSavedAt(null);return true;}
  setStorageAvailable(false);setNotice(result==="conflict"?"Another tab changed the saved match. It has not been deleted.":"Could not delete the saved match. Check device storage settings.");
  return false;
 };
 const start=()=>{
  if(!storageReady||offer||!selected||catalogFailed||session)return;
  try{
   const fresh=createLocalSeries(crypto.randomUUID(),mode,selected,names);
   if(!fresh){setNotice("Match setup could not be confirmed. Choose an available sport and try again.");return;}
   setSession(old=>old??fresh);setConfirm(null);
  }catch{setNotice("Unable to start a new match on this device. Try refreshing the game.");}
 };
 const resume=()=>{
  if(!offer||!storageAvailable)return;
  // Re-read immediately before resuming to avoid reviving a stale offer.
  try{
   if(window.localStorage.getItem(key)!==expected.current){setOffer(null);setStorageAvailable(false);setNotice("The saved match has changed. Reopen this game to view the latest checkpoint.");return;}
  }catch{setStorageAvailable(false);setNotice("The saved match could not be read.");return;}
  if(Date.now()-offer.savedAt>=LOCAL_SAVE_TTL_MS){setOffer(null);setNotice("The saved match expired. Start a new match.");return;}
  setSession(offer.session);setNames([...offer.session.snapshot.names]);setSport(offer.session.snapshot.sportId);setOffer(null);setSave(true);setConfirm(null);
 };
 const end=()=>{
  if(save||expected.current!==null)discardSave();
  setSave(false);setOffer(null);setSession(null);setConfirm(null);setSavedAt(null);
 };
 const choose=(target:number)=>{
  if(!stamp||!canAsk)return;
  setSession(s=>s?selectLocalSeries(s,stamp,target):s);
 };
 const resolve=(correct:boolean)=>{
  if(!stamp||game?.target===null||game?.target===undefined)return;
  const target=game.target;
  setSession(s=>s?answerLocalSeries(s,stamp,target,correct):s);
 };
 const pass=()=>{if(stamp)setSession(s=>s?passLocalSeries(s,stamp):s);};
 const rematch=()=>{if(stamp&&canAsk)setSession(s=>s?rematchLocalSeries(s,stamp):s);};
 const seriesLimit=!!session&&session.snapshot.rounds.length>=LOCAL_SERIES_MAX_ROUNDS;
 const saveControl=<div className="rounded-xl border border-border p-3 space-y-1">
  <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={save} disabled={!storageReady||!storageAvailable} onChange={e=>{
   if(e.target.checked)setSave(true);
   else if(session&&expected.current!==null)setConfirm("disable");
   else setSave(false);
  }}/><Save className="size-4 shrink-0 text-primary" aria-hidden/>Save this match on this device</label>
  <p className="text-xs text-muted-foreground">Optional. Player names, completed moves and series results are saved in this browser only. You can resume for seven days after the last checkpoint; delete the save or clear browser storage to remove the data. No answer text, account XP or online result is stored. An unanswered question is not restored.</p>
  {save&&savedAt!==null&&session&&<p role="status" className="text-xs text-primary">Checkpoint saved · {new Date(savedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</p>}
 </div>;

 return <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10" aria-label="Same-device tactical arena">
  <Button asChild variant="ghost"><Link to="/compete"><ArrowLeft className="size-4" aria-hidden/>All play options</Link></Button>
  <header className="panel stadium-line mt-3 p-5 sm:p-7"><p className="eyebrow flex items-center gap-2"><Users className="size-4" aria-hidden/>Same-device play</p><h1 className="mt-2 text-4xl sm:text-5xl">{modeLabel(mode)}</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Two players, one screen. Answer sport-specific criteria and take turns claiming the board. Players judge each other’s answers; no account XP, rating or prizes. Internet is required to load the criteria.</p></header>
  <QuickGameGuide game={mode==="tic-tac-toe"?"local-tic-tac-toe":"connect-four"}/>
  {notice&&<p role="status" className="panel mt-4 p-3 text-sm text-muted-foreground">{notice}</p>}
  {!storageReady?<p role="status" className="mt-4 text-sm">Checking saved local practice…</p>:!session&&offer?<div className="panel mt-5 space-y-3 p-5">
   <div className="flex items-center gap-2"><History className="size-5 text-primary" aria-hidden/><h2 className="text-xl font-semibold">Saved {modeLabel(mode)} match</h2></div>
   <p className="text-sm text-muted-foreground">Round {offer.session.game.roundKey} · {offer.session.game.finished?"Finished — ready for a rematch":"Turn "+offer.session.game.turn} · saved on this device.</p>
   <div className="flex flex-wrap gap-2"><Button onClick={resume}>Resume match</Button><Button variant="outline" onClick={()=>setConfirm("discard")}>Discard saved match</Button></div>
  </div>:!session?<div className="panel mt-5 space-y-4 p-4 sm:p-6">
   <h2 className="text-2xl">Match setup</h2>
   <div className="grid gap-3 sm:grid-cols-2">{(["connect-four","tic-tac-toe"] as const).map(m=><Link key={m} to="/arcade/connect-four" search={{session:"local",game:m}} aria-current={m===mode?"page":undefined} className={"min-h-24 rounded-xl border p-4 text-left focus-visible:ring-2 "+(m===mode?"border-primary bg-primary/10":"border-border bg-surface")}><Gamepad2 className="mb-2 size-5 text-primary" aria-hidden/><strong className="block text-lg">{modeLabel(m)}</strong><span className="text-xs text-muted-foreground">{m==="connect-four"?"Drop tokens · four in a row":"Claim squares · three in a row"}</span></Link>)}</div>
   <div className="grid gap-3 sm:grid-cols-2">{names.map((n,i)=><label key={i} className="text-sm">Player {i+1} name<input value={n} maxLength={24} onChange={e=>setNames(old=>old.map((v,j)=>j===i?e.target.value:v))} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3"/></label>)}</div>
   <label className="block text-sm">Sport<select value={selected} onChange={e=>setSport(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3">{sports.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   {(sportsQuery.isPending||bankQuery.isPending)&&<p role="status" className="text-sm">Loading sport-specific practice questions…</p>}
   {catalogFailed||(!sportsQuery.isPending&&!bankQuery.isPending&&!sports.length)?<p role="alert" className="text-sm">Practice criteria unavailable. <button className="min-h-11 text-primary underline" onClick={()=>{void sportsQuery.refetch();void bankQuery.refetch();}}>Retry catalogue</button> <a href="/practice/index.html" className="min-h-11 text-primary underline">Offline practice</a></p>:null}
   {expected.current!==null&&!offer&&!session&&storageAvailable&&<Button variant="outline" onClick={()=>setConfirm("discard")}>Clear previous device checkpoint</Button>}
   {saveControl}<Button className="min-h-12 w-full sm:w-auto" disabled={!selected||catalogFailed} onClick={start}>Start same-device match</Button>
  </div>:game&&stamp&&<>
   <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface p-3 text-center">
    <div><p className="break-words text-xs text-muted-foreground">{name(0)} wins</p><p className="text-2xl font-bold text-primary">{session.series.first}</p></div>
    <div><p className="text-xs text-muted-foreground">Draws · Round {game.roundKey}</p><p className="text-2xl font-bold">{session.series.draws}</p></div>
    <div><p className="break-words text-xs text-muted-foreground">{name(1)} wins</p><p className="text-2xl font-bold text-gold">{session.series.second}</p></div>
   </div>
   <div className="mt-3 grid grid-cols-2 gap-3">{[0,1].map(i=><div key={i} className={"rounded-2xl border p-4 "+(!game.finished&&active===i?"border-primary bg-primary/10":"border-border bg-surface")}><p className="text-xs text-muted-foreground">{i===0?"X / Circle":"O / Diamond"} · Player {i+1}</p><p className="mt-1 break-words text-xl font-bold">{name(i)}</p><p className="mt-1 text-xs">{game.finished?"Match complete":active===i?"Your turn":"Waiting"}</p></div>)}</div>
   {!canAsk&&!game.finished&&<div role="status" className="panel mt-4 p-3 text-sm">The saved sport’s practice questions are not available right now. The board is preserved. <Button variant="outline" className="mt-2" onClick={()=>{void sportsQuery.refetch();void bankQuery.refetch();}}>Retry questions</Button></div>}
   <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
    <TacticalBoard key={session.snapshot.id+":"+game.roundKey} mode={game.mode} board={board} names={[name(0),name(1)]} active={active===0?1:2} canSelect={canAsk&&!game.finished&&game.target===null} selectedCell={game.target===null?null:tacticalLanding(board,game.mode,game.target)} onSelect={choose}/>
    <div className="min-w-0">
     {game.finished?<div className="game-card p-5"><Trophy className="size-8 text-gold" aria-hidden/><p className="eyebrow mt-3">Match complete</p><h2 className="mt-2 text-3xl">{game.winner?name(game.winner==="me"?0:1)+" wins!":"Draw"}</h2><p className="mt-2 text-sm text-muted-foreground">{!game.winner?(game.board.every(Boolean)?"Board full. ":"Turn limit reached. "):""}Local practice result. No account points.</p>{seriesLimit?<p className="mt-3 text-sm">This 20-round series is complete. Change setup to start a new series.</p>:<Button className="mt-4" disabled={!canAsk} onClick={rematch}>Rematch</Button>}</div>:game.target===null?<div className="game-card p-5"><p className="eyebrow">Turn {game.turn}</p><h2 className="mt-2 text-2xl">{name(active)}, choose your {mode==="connect-four"?"column":"square"}</h2><p className="mt-2 text-sm text-muted-foreground">A correct answer claims the position. A wrong answer leaves it open for the other player.</p><Button variant="outline" className="mt-4" onClick={pass}>Pass turn</Button></div>:<>
      <QuestionCard key={session.snapshot.id+":"+game.roundKey+":"+game.turn} turnKey={session.snapshot.id+":"+game.roundKey+":"+game.turn} sportId={session.snapshot.sportId} difficulty={2} humanPractice bank={bankQuery.data} accentClass={active===0?"text-primary":"text-gold"} rewardLabel={()=>name(active)+" · claim the position"} onResolved={o=>resolve(o.correct)}/>
      <Button variant="ghost" className="mt-3 min-h-11" onClick={()=>resolve(false)}>Pass selected question</Button>
     </>}
    </div>
   </div>
   <div className="mt-5">{saveControl}</div>
   <Button variant="outline" className="mt-3" onClick={()=>setConfirm("end")}>Change setup / end series</Button>
  </>}
  {confirm&&<div className="panel mt-4 space-y-3 p-4" role="group" aria-label="Confirm local match change">
   <p className="text-sm">{confirm==="disable"?"Turn off saving and remove this device’s checkpoint? Your current match can continue.":confirm==="discard"?"Delete the saved match and its local series results?":"End this series and clear its saved match, if any?"}</p>
   <div className="flex flex-wrap gap-2"><Button variant="destructive" onClick={()=>{
    if(confirm==="end"){end();return;}
    if(confirm==="discard"){if(discardSave()){setOffer(null);setSave(false);setNotice("Saved device checkpoint removed.");}}
    else if(confirm==="disable"){discardSave();setSave(false);}
    setConfirm(null);
   }}>Confirm</Button><Button variant="outline" onClick={()=>setConfirm(null)}>Keep match</Button></div>
  </div>}
 </section>;
}
