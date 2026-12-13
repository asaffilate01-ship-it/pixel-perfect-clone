import {useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {ArrowLeft,Gamepad2,Users,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {TacticalBoard} from "@/components/game/TacticalBoard";
import {tacticalLanding} from "@/lib/tacticalBoard";
import {localSeriesAfter} from "@/lib/localTactical";
import {fetchSports} from "@/lib/fanzeno";
import {fetchClueBank} from "@/lib/arcadeQuiz";
import {availablePracticeSports} from "@/lib/practiceCriteria";
import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {QuestionCard} from "@/components/game/QuestionCard";
import {newLocalTactical,chooseLocalTarget,resolveLocalTarget,passLocalTurn,type LocalTacticalMode,type LocalTacticalState} from "@/lib/localTactical";
export function LocalTacticalArena({initialMode="connect-four"}:{initialMode?:LocalTacticalMode}){
 const [mode,setMode]=useState<LocalTacticalMode>(initialMode);
 const [names,setNames]=useState(["Player 1","Player 2"]);
 const [sport,setSport]=useState("");
 const [game,setGame]=useState<LocalTacticalState|null>(null);
 const [round,setRound]=useState(0);
 const [series,setSeries]=useState({first:0,second:0,draws:0});
 const generation=useRef(0),recorded=useRef(0);
 const [confirmReset,setConfirmReset]=useState(false);
 const sportsQuery=useQuery({queryKey:["sports"],queryFn:fetchSports});
 const bankQuery=useQuery({queryKey:["clue-bank"],queryFn:fetchClueBank});
 const sports=availablePracticeSports(sportsQuery.data,bankQuery.data);
 const selected=sports.find(s=>s.id===sport)?.id??sports[0]?.id??"";
 const active=game?.seat==="them"?1:0;
 const start=()=>{if(selected&&!sportsQuery.isError&&!bankQuery.isError){setSport(selected);setGame(newLocalTactical(mode,round%2===0?"me":"them",++generation.current));setRound(n=>n+1);setConfirmReset(false);}};
 const name=(i:number)=>names[i]?.trim()||"Player "+(i+1);
 const choose=(target:number)=>setGame(s=>s?chooseLocalTarget(s,target):s);
 useEffect(()=>{setConfirmReset(false);if(game?.finished&&recorded.current!==game.roundKey){recorded.current=game.roundKey;setSeries(s=>localSeriesAfter(s,game));}},[game]);
 const board=(game?.board??[]).map(v=>v==="me"?1 as const:v==="them"?2 as const:0 as const);
 return <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10" aria-label="Same-device tactical arena">
 <Button asChild variant="ghost"><Link to="/compete"><ArrowLeft className="size-4"/> All play options</Link></Button>
 <header className="panel stadium-line mt-3 p-5 sm:p-7"><p className="eyebrow flex items-center gap-2"><Users className="size-4" aria-hidden/> Same-device play</p><h1 className="mt-2 text-4xl sm:text-5xl">Challenge a friend</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Two players, one screen. Answer sport-specific criteria and take turns claiming a board. Players adjudicate each other; no account XP, rating or prizes are recorded. Internet is required to load the practice criteria.</p></header>
 <QuickGameGuide game={mode==="tic-tac-toe"?"local-tic-tac-toe":"connect-four"}/>
 {!game?<div className="panel mt-5 space-y-4 p-4 sm:p-6"><h2 className="text-2xl">Match setup</h2>
 <div className="grid gap-3 sm:grid-cols-2">{(["connect-four","tic-tac-toe"] as const).map(m=><button key={m} aria-pressed={mode===m} type="button" onClick={()=>setMode(m)} className={`min-h-24 rounded-xl border p-4 text-left ${mode===m?"border-primary bg-primary/10":"border-border bg-surface"}`}><Gamepad2 className="mb-2 size-5 text-primary" aria-hidden/><strong className="block text-lg">{m==="connect-four"?"Connect Four":"Tic-Tac-Toe"}</strong><span className="text-xs text-muted-foreground">{m==="connect-four"?"Drop tokens · four in a row":"Claim squares · three in a row"}</span></button>)}</div>
 <div className="grid gap-3 sm:grid-cols-2">{names.map((n,i)=><label key={i} className="text-sm">Player {i+1} name<input value={n} maxLength={24} onChange={e=>setNames(old=>old.map((x,j)=>j===i?e.target.value:x))} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3"/></label>)}</div>
 <label className="block text-sm">Sport<select value={selected} onChange={e=>setSport(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3">{sports.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 {(sportsQuery.isError||bankQuery.isError)&&<p role="alert" className="text-sm">Practice catalogue unavailable. <button className="min-h-11 text-primary underline" onClick={()=>{void sportsQuery.refetch();void bankQuery.refetch();}}>Retry</button></p>}
 {(sportsQuery.isPending||bankQuery.isPending)&&<p role="status" className="text-sm">Loading sport-specific practice questions…</p>}
 {!sportsQuery.isPending&&!bankQuery.isPending&&sports.length===0&&<p role="status" className="text-sm">No practice sports are available. Retry the catalogue or choose an offline practice game.</p>}
 <Button className="min-h-12 w-full sm:w-auto" disabled={!selected||sportsQuery.isError||bankQuery.isError} onClick={start}>Start same-device match</Button>
 </div>:<>
 <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface p-3 text-center"><div><p className="text-xs text-muted-foreground">{name(0)} wins</p><p className="text-2xl font-bold text-primary">{series.first}</p></div><div><p className="text-xs text-muted-foreground">Draws · Round {round}</p><p className="text-2xl font-bold">{series.draws}</p></div><div><p className="text-xs text-muted-foreground">{name(1)} wins</p><p className="text-2xl font-bold text-gold">{series.second}</p></div></div>
 <div className="mt-3 grid grid-cols-2 gap-3">{[0,1].map(i=><div key={i} className={`rounded-2xl border p-4 ${!game.finished&&active===i?"border-primary bg-primary/10":"border-border bg-surface"}`}><p className="text-xs text-muted-foreground">{i===0?"X / Circle":"O / Diamond"} · Player {i+1}</p><p className="mt-1 break-words text-xl font-bold">{name(i)}</p><p className="mt-1 text-xs">{!game.finished&&active===i?"Your turn":"Waiting"}</p></div>)}</div>
 <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"><TacticalBoard key={game.roundKey} mode={game.mode} board={board} names={[name(0),name(1)]} active={active===0?1:2} canSelect={!game.finished&&game.target===null} selectedCell={game.target===null?null:tacticalLanding(board,game.mode,game.target)} onSelect={choose}/>
 <div className="min-w-0">
 {game.finished?<div className="game-card p-5"><Trophy className="size-8 text-gold" aria-hidden/><p className="eyebrow mt-3">Match complete</p><h2 className="mt-2 text-3xl">{game.winner?name(game.winner==="me"?0:1)+" wins!":"Draw"}</h2><p className="mt-2 text-sm text-muted-foreground">Local practice result. No account points.</p><Button className="mt-4" onClick={start}>Rematch</Button></div>:game.target===null?<div className="game-card p-5"><p className="eyebrow">Turn {game.turn}</p><h2 className="mt-2 text-2xl">{name(active)}, choose your {game.mode==="connect-four"?"column":"square"}</h2><p className="mt-2 text-sm text-muted-foreground">A correct answer claims the selected position. A wrong answer leaves it open for the other player.</p><Button variant="outline" className="mt-4" onClick={()=>setGame(s=>s?passLocalTurn(s):s)}>Pass turn</Button></div>:<QuestionCard key={game.roundKey+":"+game.turn} turnKey={game.roundKey+":"+game.turn} sportId={sport} difficulty={2} humanPractice bank={bankQuery.data} accentClass={active===0?"text-primary":"text-gold"} rewardLabel={()=>name(active)+" · claim the position"} onResolved={o=>setGame(s=>s?resolveLocalTarget(s,game.turn,o.correct,game.roundKey):s)}/>}
 {game.target!==null&&!game.finished&&<Button variant="ghost" className="mt-3 min-h-11" onClick={()=>setGame(s=>s?resolveLocalTarget(s,game.turn,false,game.roundKey):s)}>Pass selected question</Button>}
 </div></div>
 <div className="mt-5 flex flex-wrap gap-2">{confirmReset?<><Button variant="destructive" onClick={()=>{setGame(null);setConfirmReset(false);setSeries({first:0,second:0,draws:0});setRound(0);}}>End and change setup</Button><Button variant="outline" onClick={()=>setConfirmReset(false)}>Continue playing</Button></>:<Button variant="outline" onClick={()=>{if(game.finished){setGame(null);setSeries({first:0,second:0,draws:0});setRound(0);}else setConfirmReset(true);}}>Change setup</Button>}</div>
 </>}
 </section>;
}
