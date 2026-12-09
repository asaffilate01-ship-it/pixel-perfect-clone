import {useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Copy,Lock,Radio,RefreshCw,ShieldCheck,Swords,Users} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";
import {privateTacticalAction,privateTacticalAvailability} from "@/lib/tacticalRooms.functions";
import {legalTacticalTarget,type TacticalAction,type TacticalRoom,type TacticalResponse} from "@/lib/tacticalRooms";

export function PrivateTacticalArena(){
 const {user,loading}=useAuth();
 const availability=useQuery({queryKey:["private-tactical-availability"],queryFn:()=>privateTacticalAvailability(),staleTime:60_000});
 return <section id="private-tactical" className="panel stadium-line scroll-mt-20 mt-6 p-4 sm:p-6" aria-label="Private tactical arena">
  <div className="flex flex-wrap items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-primary/15"><ShieldCheck className="size-6 text-primary" aria-hidden/></span><div className="min-w-0 flex-1"><p className="eyebrow">Head-to-head</p><h2 className="text-2xl sm:text-3xl">Private tactical arena</h2><p className="mt-1 text-sm text-muted-foreground">Connect Four and Tic-Tac-Toe · two devices · verified choice questions · private, unranked results.</p></div></div>
  {availability.isPending?<p className="mt-3 text-sm" role="status">Checking room availability…</p>:availability.isError?<div className="mt-3"><p role="alert" className="text-sm">Room availability could not be confirmed.</p><Button variant="outline" className="mt-2" onClick={()=>void availability.refetch()}>Retry</Button></div>:!availability.data?.enabled?<div className="mt-4 rounded-xl border border-border bg-background/50 p-3"><p className="flex items-center gap-2 text-sm font-semibold"><Lock className="size-4" aria-hidden/> Private tactical rooms awaiting backend activation</p><p className="mt-1 text-xs text-muted-foreground">Use same-device practice or existing live arcade rooms in the meantime.</p><Button asChild variant="outline" className="mt-3"><Link to="/arcade/rooms">Existing online rooms</Link></Button></div>:loading?<p role="status" className="mt-3 text-sm">Checking your account…</p>:!user?<Button asChild className="mt-4"><Link to="/auth" search={{next:"/compete"}}>Sign in to create or join a private room</Link></Button>:<TacticalSession key={user.id}/>}
 </section>;
}

function TacticalSession(){
 const {data:sports=[]}=useQuery({queryKey:["sports"],queryFn:fetchSports});
 const [mode,setMode]=useState<"connect-four"|"tic-tac-toe">("connect-four");
 const [sport,setSport]=useState("");
 const [difficulty,setDifficulty]=useState(2);
 const [join,setJoin]=useState("");
 const [invite,setInvite]=useState("");
 const [room,setRoom]=useState<TacticalRoom|null>(null);
 const [rooms,setRooms]=useState<TacticalRoom[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [now,setNow]=useState(0);
 const [leaving,setLeaving]=useState(false);
 const gate=useRef(false), polling=useRef(false), alive=useRef(false);
 const request=useRef<{key:string;id:string}|null>(null);
 const selectedSport=sports.find(s=>s.enabled&&s.id===sport)?.id??sports.find(s=>s.enabled)?.id??"";
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=window.setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const accept=(result:TacticalResponse)=>{
   if(result.error){setError(result.error);return false;}
   if(result.rooms)setRooms(result.rooms);
   if(result.room){const next=result.room;setRoom(current=>current?.id===next.id&&current.revision>next.revision?current:next);if(next.status!=="lobby")setInvite("");}
   if(result.invite)setInvite(result.invite);
   if(typeof result.correct==="boolean")setNotice(result.correct?"Correct · token placed.": "No token placed · turn completed.");
   setError("");return true;
 };
 const run=async(action:TacticalAction)=>{
   if(gate.current)return false;gate.current=true;setBusy(true);setError("");
   try{const result=await privateTacticalAction({data:action});return alive.current&&accept(result);}
   catch{if(alive.current)setError("Connection interrupted. Refresh your rooms before retrying; a submitted answer may already be recorded.");return false;}
   finally{gate.current=false;if(alive.current)setBusy(false);}
 };
 const roomId=room?.id,status=room?.status;
 useEffect(()=>{
   if(!roomId||status==="finished")return;
   let stopped=false;
   const poll=async()=>{
     if(gate.current||polling.current)return;polling.current=true;
     try{const result=await privateTacticalAction({data:{action:"read",roomId}});if(!stopped&&alive.current&&!gate.current){if(result.room){setRoom(current=>current?.id===roomId&&current.revision<=result.room!.revision?result.room!:current);if(result.room.status!=="lobby")setInvite("");}else if(result.error)setError(result.error);}}
     catch{if(!stopped&&alive.current&&!gate.current)setError("Room connection interrupted. The server clock continues; retry when connected.");}
     finally{polling.current=false;}
   };
   const timer=window.setInterval(()=>void poll(),3000);return()=>{stopped=true;clearInterval(timer);};
 },[roomId,status]);
 const create=async()=>{
   if(!selectedSport)return;
   const key=[mode,selectedSport,difficulty].join(":");
   if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
   setNotice("");setInvite("");
   if(await run({action:"create",mode,sportId:selectedSport,difficulty,requestId:request.current.id}))request.current=null;
 };
 const joinRoom=async()=>{setNotice("");setInvite("");if(await run({action:"join",invite:join.trim().toLowerCase()}))setJoin("");};
 const copy=async()=>{try{await navigator.clipboard.writeText(invite);setNotice("Invitation copied. Share it privately with your opponent.");}catch{setNotice("Select the invitation above and copy it manually.");}};
 const close=()=>{setRoom(null);setInvite("");setNotice("");setError("");setLeaving(false);void run({action:"list"});};
 const timeLeft=room?.deadline&&now?Math.max(0,Math.ceil((Date.parse(room.deadline)-now)/1000)):0;
 const canMove=!!room&&room.status==="active"&&room.seat===room.activeSeat&&timeLeft>0&&!busy&&!error;
 const roomAction=(action:"read"|"rotate"|"leave")=>{if(room)void run({action,roomId:room.id});};
 const reserve=(target:number)=>{if(room&&canMove&&legalTacticalTarget(room,target)){setNotice("");void run({action:"reserve",roomId:room.id,revision:room.revision,target});}};
 const answer=(choice:string)=>{if(room?.question&&canMove){setNotice("");void run({action:"answer",roomId:room.id,revision:room.revision,reservation:room.question.reservation,choice});}};
 const pass=()=>{if(room&&canMove){setNotice("");void run({action:"pass",roomId:room.id,revision:room.revision});}};
 return <div className="mt-5 space-y-4">
 {error&&<div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}<Button variant="outline" className="mt-2 ml-2" disabled={busy} onClick={()=>room?roomAction("read"):void run({action:"list"})}>Refresh</Button></div>}
 {notice&&<p role="status" className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">{notice}</p>}
 {!room?<><div className="grid gap-3 md:grid-cols-2">
   <div className="game-card space-y-3 p-4"><h3 className="flex items-center gap-2 text-xl"><Swords className="size-5 text-primary" aria-hidden/>Host a private match</h3>
   <div role="group" aria-label="Choose board" className="grid grid-cols-2 gap-2">{(["connect-four","tic-tac-toe"] as const).map(value=><Button key={value} variant={mode===value?"default":"outline"} aria-pressed={mode===value} disabled={busy} className="h-auto min-h-12 whitespace-normal" onClick={()=>setMode(value)}>{value==="connect-four"?"Connect Four":"Tic-Tac-Toe"}</Button>)}</div>
   <label className="block text-sm">Sport<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={selectedSport} disabled={busy} onChange={e=>setSport(e.target.value)}>{sports.filter(s=>s.enabled).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="block text-sm">Question difficulty<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={difficulty} disabled={busy} onChange={e=>setDifficulty(Number(e.target.value))}>{DIFFICULTIES.map(d=><option key={d.level} value={d.level}>{d.label}</option>)}</select></label>
   <Button className="w-full min-h-11" disabled={busy||!selectedSport} onClick={()=>void create()}>Create private room</Button>
   </div>
   <div className="game-card space-y-3 p-4"><h3 className="flex items-center gap-2 text-xl"><Users className="size-5 text-gold" aria-hidden/>Join a friend</h3><p className="text-xs text-muted-foreground">Ask the host for their private, one-use invitation. Both players need separate signed-in accounts.</p><label className="block text-sm">Private invitation<input autoComplete="off" spellCheck={false} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 font-mono text-base" value={join} disabled={busy} maxLength={32} onChange={e=>setJoin(e.target.value)} /></label><Button className="w-full min-h-11" disabled={busy||!/^[a-f0-9]{32}$/i.test(join.trim())} onClick={()=>void joinRoom()}>Join securely</Button></div>
 </div><div className="game-card p-4"><div className="flex items-center justify-between gap-2"><h3 className="text-xl">Your private rooms</h3><Button variant="outline" disabled={busy} onClick={()=>void run({action:"list"})}><RefreshCw className="size-4" aria-hidden/> Find rooms</Button></div><p className="mt-1 text-xs text-muted-foreground">Recover a match after refreshing or changing devices.</p>{rooms.map(r=><Button key={r.id} variant="outline" className="mt-2 w-full justify-between" disabled={busy} onClick={()=>{setInvite("");setNotice("");void run({action:"read",roomId:r.id});}}>{r.mode==="connect-four"?"Connect Four":"Tic-Tac-Toe"} · {r.status}<span>Open</span></Button>)}</div></>:<>
 <div className="rounded-2xl border border-border bg-background/60 p-4">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Private · Unranked</p><h3 className="text-2xl">{room.mode==="connect-four"?"Connect Four":"Tic-Tac-Toe"}</h3><p className="mt-1 text-xs text-muted-foreground">Player {room.seat} · Turn {room.turn}</p></div><Button variant="outline" disabled={busy} onClick={()=>roomAction("read")}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
   {room.status==="lobby"?<div className="mt-4 space-y-3"><p className="flex items-center gap-2 text-sm" role="status"><Radio className="size-4 text-primary" aria-hidden/> Waiting for the second player</p>{invite&&<><label className="block text-xs">Share privately · expires within 30 minutes<input className="mt-1 w-full rounded-xl border border-border bg-background p-3 font-mono text-sm" readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label><Button variant="outline" onClick={()=>void copy()}><Copy className="size-4" aria-hidden/>Copy invitation</Button></>}<Button variant="outline" disabled={busy} onClick={()=>roomAction("rotate")}>Generate new invitation</Button><p className="text-xs text-muted-foreground">A new invitation revokes the old one. Joining consumes the invitation and starts the match.</p></div>:<>
   <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[1,2].map(seat=><div key={seat} className={`rounded-xl border p-2 ${room.status==="active"&&room.activeSeat===seat?"border-primary bg-primary/10":"border-border"}`}><span className="text-xs text-muted-foreground">{seat===room.seat?"You":"Opponent"}</span><p className="font-bold">Player {seat}</p></div>)}<div className="rounded-xl border border-border p-2"><span className="text-xs text-muted-foreground">Turn timer</span><p className="font-mono font-bold tabular-nums">{room.status==="active"?timeLeft+"s":"—"}</p></div></div>
   <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="rounded-2xl border border-primary/30 bg-surface p-3 sm:p-4">
     {room.mode==="connect-four"&&<div className="mb-2 grid grid-cols-7 gap-1">{Array.from({length:7},(_,i)=><Button key={i} variant="outline" className="h-11 min-w-0 p-0" disabled={!canMove||!legalTacticalTarget(room,i)} aria-label={`Drop in column ${i+1}`} onClick={()=>reserve(i)}>{i+1}</Button>)}</div>}
     <div className={`grid gap-1.5 ${room.mode==="connect-four"?"grid-cols-7":"grid-cols-3"}`} aria-label="Match board">
     {room.board.map((v,i)=>{const label=v===0?"Empty":v===room.seat?"Your token":"Opponent token";const cls=`relative grid aspect-square min-w-0 place-items-center rounded-lg border text-lg font-bold sm:text-2xl ${v===1?"border-primary bg-primary/25 text-primary":v===2?"border-gold bg-gold/25 text-gold":"border-border bg-background/70"} ${room.question?.target===i+1?"ring-2 ring-primary":""}`;return room.mode==="tic-tac-toe"?<button key={i} type="button" className={cls} disabled={!canMove||!legalTacticalTarget(room,i)} aria-label={`Square ${i+1}: ${label}`} onClick={()=>reserve(i)}>{v===1?"X":v===2?"O":"·"}</button>:<div key={i} className={cls} role="img" aria-label={`Row ${Math.floor(i/7)+1}, column ${i%7+1}: ${label}`}>{v===1?"●":v===2?"◆":""}</div>;})}</div>
    </div>
    <div className="game-card p-4">
    {room.status==="finished"?<><p className="eyebrow">Match complete</p><h4 className="mt-2 text-3xl">{room.reason==="cancelled"?"Room cancelled":room.winner===0?"Draw":room.winner===room.seat?"Victory!":"Opponent wins"}</h4><p className="mt-2 text-sm text-muted-foreground">{room.reason?.replaceAll("_"," ")} · No ranked points awarded.</p></>:room.question?<><p className="eyebrow">Verified question · Your turn</p><p className="mt-2 text-lg font-semibold">{room.question.prompt}</p><div className="mt-3 grid gap-2">{room.question.choices.map(choice=><Button key={choice} variant="outline" className="min-h-12 h-auto justify-start whitespace-normal text-left" disabled={!canMove} onClick={()=>answer(choice)}>{choice}</Button>)}</div></>:<p role="status" className="text-sm">{room.activeSeat===room.seat?"Choose an open target to reserve your question.":"Waiting for your opponent. Their question and answer key are private."}</p>}
    {room.status==="active"&&<Button className="mt-4" variant="outline" disabled={!canMove} onClick={pass}>Pass turn</Button>}
    </div>
   </div></>}
   <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={close}>Back to rooms</Button>{room.status!=="finished"&&(leaving?<><Button variant="destructive" disabled={busy} onClick={()=>{setLeaving(false);roomAction("leave");}}>Confirm {room.status==="lobby"?"cancel":"resign"}</Button><Button variant="outline" onClick={()=>setLeaving(false)}>Keep playing</Button></>:<Button variant="ghost" disabled={busy} onClick={()=>setLeaving(true)}>{room.status==="lobby"?"Cancel room":"Resign"}</Button>)}</div>
 </div></>}
 </div>;
}
