import {useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Copy,Lock,Radio,RefreshCw,ShieldCheck,Swords,Users,Share2,Check,Link2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {TacticalBoard} from "@/components/game/TacticalBoard";
import {PrivateRaceBoard} from "@/components/game/PrivateRaceBoard";
import {PrivateRivalry} from "@/components/game/PrivateRivalry";
import {MatchFriendRequest} from "@/components/game/PrivateConnections";
import {useEntitlements} from "@/lib/entitlements";
import type {TacticalToken} from "@/lib/tacticalBoard";
import {PrivateInviteQr} from "@/components/game/PrivateInviteQr";
import {issueRoomInvite,retainRoomInvite,visibleRoomInvite,type RoomInviteLease} from "@/lib/roomInviteLease";
import {PrivateMatchHistory} from "@/components/game/PrivateMatchHistory";
import {useAuth} from "@/hooks/useAuth";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";
import {privateTacticalAction,privateTacticalAvailability} from "@/lib/tacticalRooms.functions";
import {PRIVATE_GAME_NAMES,tacticalMode,type PrivateGameMode,legalTacticalTarget,tacticalInviteFromHash,tacticalInviteLink,parseTacticalInvite,tacticalSecondsLeft,tacticalCanRematch,type TacticalAction,type TacticalRoom,type TacticalResponse} from "@/lib/tacticalRooms";

export function PrivateTacticalArena(){
 const {user,loading}=useAuth();
 const [incoming,setIncoming]=useState("");
 useEffect(()=>{
   const read=()=>{const value=tacticalInviteFromHash(window.location.hash);if(!value)return;setIncoming(value);window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search+"#private-tactical");};
   read();window.addEventListener("hashchange",read);return()=>window.removeEventListener("hashchange",read);
 },[]);
 const availability=useQuery({queryKey:["private-tactical-availability"],queryFn:()=>privateTacticalAvailability(),staleTime:60_000});
 return <section id="private-tactical" className="panel stadium-line scroll-mt-20 mt-6 p-4 sm:p-6" aria-label="Private tactical arena">
  <div className="flex flex-wrap items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-primary/15"><ShieldCheck className="size-6 text-primary" aria-hidden/></span><div className="min-w-0 flex-1"><p className="eyebrow">Head-to-head</p><h2 className="text-2xl sm:text-3xl">Private tactical arena</h2><p className="mt-1 text-sm text-muted-foreground">Connect Four, Tic-Tac-Toe, four-token Ludo and Snakes &amp; Ladders · two devices · verified choice questions · private, unranked results.</p></div></div>
  {availability.isPending?<p className="mt-3 text-sm" role="status">Checking room availability…</p>:availability.isError?<div className="mt-3"><p role="alert" className="text-sm">Room availability could not be confirmed.</p><Button variant="outline" className="mt-2" onClick={()=>void availability.refetch()}>Retry</Button></div>:!availability.data?.enabled?<div className="mt-4 rounded-xl border border-border bg-background/50 p-3"><p className="flex items-center gap-2 text-sm font-semibold"><Lock className="size-4" aria-hidden/> Private tactical rooms awaiting backend activation</p><p className="mt-1 text-xs text-muted-foreground">Use same-device practice or existing live arcade rooms in the meantime.</p><Button asChild variant="outline" className="mt-3"><Link to="/arcade/rooms">Existing online rooms</Link></Button></div>:loading?<p role="status" className="mt-3 text-sm">Checking your account…</p>:!user?<div className="mt-4 space-y-2">{incoming&&<p role="status" className="text-sm">Private invitation received. Sign in, then reopen the original invitation link. The secret is not passed through the sign-in redirect.</p>}<Button asChild><Link to="/auth" search={{next:"/compete"}}>Sign in to create or join a private room</Link></Button></div>:<TacticalSession key={user.id} initialInvite={incoming} onInviteConsumed={()=>setIncoming("")}/>}
 </section>;
}

function TacticalSession({initialInvite,onInviteConsumed}:{initialInvite:string;onInviteConsumed:()=>void}){
 const {data:sports=[]}=useQuery({queryKey:["sports"],queryFn:fetchSports});
 const [mode,setMode]=useState<PrivateGameMode>("connect-four");
 const {pro,loading:membershipLoading,error:membershipError,retry:retryMembership}=useEntitlements();
 const hostLocked=mode==="ludo-four"&&(!pro||membershipLoading||membershipError);
 const [sport,setSport]=useState("");
 const [difficulty,setDifficulty]=useState(2);
 const [join,setJoin]=useState(initialInvite);
 useEffect(()=>{if(initialInvite)setJoin(initialInvite);},[initialInvite]);
 const [issuedInvite,setIssuedInvite]=useState<RoomInviteLease|null>(null);
 const [room,setRoom]=useState<TacticalRoom|null>(null);
 const [rooms,setRooms]=useState<TacticalRoom[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [now,setNow]=useState(0);
 const [serverOffset,setServerOffset]=useState(0);
 const [connectionLost,setConnectionLost]=useState(false);
 const [lastSync,setLastSync]=useState<number|null>(null);
 const [manualLink,setManualLink]=useState("");
 const requestEpoch=useRef(0);
 const [leaving,setLeaving]=useState(false);
 const gate=useRef(false), polling=useRef(false), alive=useRef(false);
 const request=useRef<{key:string;id:string}|null>(null);
 const selectedSport=sports.find(s=>s.enabled&&s.id===sport)?.id??sports.find(s=>s.enabled)?.id??"";
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=window.setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const accept=(result:TacticalResponse)=>{
   if(result.error){setIssuedInvite(null);setManualLink("");setError(result.error);return false;}
   setConnectionLost(false);setLastSync(Date.now());
   if(result.rooms)setRooms(result.rooms);
   if(result.left){setRoom(null);setIssuedInvite(null);setManualLink("");setNotice("Join request withdrawn.");}
   if(result.room){const next=result.room;setServerOffset(Date.parse(next.serverNow)-Date.now());setRoom(current=>current?.id===next.id&&current.revision>next.revision?current:next);setIssuedInvite(old=>retainRoomInvite(old,next,next.seat===1&&next.status==="lobby"&&!next.hasGuest));}
   if(result.invite&&result.room){setIssuedInvite(issueRoomInvite(result.room,result.invite));setManualLink("");}
   if(typeof result.correct==="boolean")setNotice(result.correct?(result.duplicate?"Correct answer already recorded.":"Correct · move confirmed."):(result.duplicate?"Answer already recorded.":"No movement · turn completed."));
   setError("");return true;
 };
 const run=async(action:TacticalAction)=>{
   if(gate.current)return false;gate.current=true;requestEpoch.current++;setBusy(true);setError("");
   try{const result=await privateTacticalAction({data:action});return alive.current&&accept(result);}
   catch{if(alive.current){setIssuedInvite(null);setManualLink("");setConnectionLost(true);setError("Connection interrupted. Refresh your rooms before retrying; a submitted answer may already be recorded.");}return false;}
   finally{gate.current=false;if(alive.current)setBusy(false);}
 };
 const roomId=room?.id,status=room?.status;
 const watchRoom=!!room&&(room.status!=="finished"||(tacticalCanRematch(room)&&!room.rematchId));
 useEffect(()=>{
   if(!roomId||!watchRoom)return;
   let stopped=false;
   const poll=async()=>{
     if(gate.current||polling.current||document.visibilityState==="hidden")return;polling.current=true;const epoch=requestEpoch.current;
     const valid=()=>!stopped&&alive.current&&!gate.current&&epoch===requestEpoch.current;
     try{const result=await privateTacticalAction({data:{action:"read",roomId}});if(valid()){if(result.room){const next=result.room;setRoom(current=>current?.id===roomId&&current.revision<=next.revision?next:current);setServerOffset(Date.parse(next.serverNow)-Date.now());setLastSync(Date.now());setConnectionLost(false);setIssuedInvite(old=>retainRoomInvite(old,next,next.seat===1&&next.status==="lobby"&&!next.hasGuest));}else if(result.error){setConnectionLost(true);setError(result.error);}}}
     catch{if(valid()){setConnectionLost(true);setError("Room connection interrupted. The server clock continues; retry when connected.");}}
     finally{polling.current=false;}
   };
   const timer=window.setInterval(()=>void poll(),3000);return()=>{stopped=true;clearInterval(timer);};
 },[roomId,watchRoom]);
 const create=async()=>{
   if(!selectedSport||hostLocked)return;
   const key=[mode,selectedSport,difficulty].join(":");
   if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
   setNotice("");setIssuedInvite(null);
   if(await run({action:"create",mode,sportId:selectedSport,difficulty,requestId:request.current.id}))request.current=null;
 };
 const joinRoom=async()=>{const token=parseTacticalInvite(join,window.location.origin);if(!token){setError("Paste a valid invitation code or a FANZENO private invitation link.");return;}setNotice("");setIssuedInvite(null);if(await run({action:"join",invite:token})){setJoin("");onInviteConsumed();}};
 const invite=visibleRoomInvite(issuedInvite,room,!!room&&room.seat===1&&room.status==="lobby"&&!room.hasGuest&&!busy&&!connectionLost,room?.expiresAt??null,now>0?now+serverOffset:NaN);
 const currentInvite=()=>visibleRoomInvite(issuedInvite,room,!!room&&room.seat===1&&room.status==="lobby"&&!room.hasGuest&&!gate.current&&!connectionLost,room?.expiresAt??null,Date.now()+serverOffset);
 const copy=async()=>{const token=currentInvite();if(!token)return;try{await navigator.clipboard.writeText(token);setNotice("Invitation copied. Share it privately with your opponent.");}catch{setNotice("Select the invitation above and copy it manually.");}};
 const shareLink=async()=>{const url=tacticalInviteLink(window.location.origin,currentInvite());if(!url)return;
   if(navigator.share){try{await navigator.share({title:"FANZENO private match",url});return;}catch(e){if(e instanceof Error&&e.name==="AbortError")return;}}
   try{await navigator.clipboard.writeText(url);setNotice("Private invitation link copied. Share only with your chosen opponent.");}catch{setManualLink(url);setNotice("Copy the private link below.");}
 };
 const close=()=>{requestEpoch.current++;setRoom(null);setIssuedInvite(null);setManualLink("");setNotice("");setError("");setConnectionLost(false);setLeaving(false);void run({action:"list"});};
 const timeLeft=tacticalSecondsLeft(room?.deadline??null,serverOffset,now);
 const canMove=!!room&&room.status==="active"&&room.seat===room.activeSeat&&timeLeft>0&&!busy&&!connectionLost;
 const roomAction=(action:"read"|"rotate"|"leave")=>{if(room)void run({action,roomId:room.id});};
 const reviewJoin=(action:"approve"|"decline"|"withdraw")=>{if(room)void run({action,roomId:room.id,revision:room.revision});};
 const rematch=(ready:boolean)=>{if(room)void run({action:"rematch",roomId:room.id,revision:room.revision,ready});};
 const reserve=(target:number,stride?:5|6)=>{if(room&&canMove&&legalTacticalTarget(room,target,stride)){setNotice("");void run({action:"reserve",roomId:room.id,revision:room.revision,target,...(stride?{stride}:{})});}};
 const answer=(choice:string)=>{if(room?.question&&canMove){setNotice("");void run({action:"answer",roomId:room.id,revision:room.revision,reservation:room.question.reservation,choice});}};
 const pass=()=>{if(room&&canMove){setNotice("");void run({action:"pass",roomId:room.id,revision:room.revision});}};
 return <div className="mt-5 space-y-4">
 {error&&<div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}<Button variant="outline" className="mt-2 ml-2" disabled={busy} onClick={()=>room?roomAction("read"):void run({action:"list"})}>Refresh</Button></div>}
 {notice&&<p role="status" className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">{notice}</p>}
 {!room?<><div className="grid gap-3 md:grid-cols-2">
   <div className="game-card space-y-3 p-4"><h3 className="flex items-center gap-2 text-xl"><Swords className="size-5 text-primary" aria-hidden/>Host a private match</h3>
   <div role="group" aria-label="Choose board" className="grid grid-cols-2 gap-2">{tacticalMode.options.map(value=><Button key={value} variant={mode===value?"default":"outline"} aria-pressed={mode===value} disabled={busy} className="h-auto min-h-12 whitespace-normal" onClick={()=>setMode(value)}>{PRIVATE_GAME_NAMES[value]}{value==="ludo-four"?" · Pro":""}</Button>)}</div>
   {mode==="ludo-four"&&<p className="text-xs text-muted-foreground">Pro host required; invited guests can join free. Four tokens each, two players and alternating turns.</p>}
   {membershipError&&mode==="ludo-four"&&<Button variant="outline" onClick={retryMembership}>Retry membership check</Button>}
   {hostLocked&&!membershipLoading&&!membershipError&&<Button asChild variant="outline"><Link to="/upgrade">View Pro membership</Link></Button>}
   <label className="block text-sm">Sport<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={selectedSport} disabled={busy} onChange={e=>setSport(e.target.value)}>{sports.filter(s=>s.enabled).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="block text-sm">Question difficulty<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={difficulty} disabled={busy} onChange={e=>setDifficulty(Number(e.target.value))}>{DIFFICULTIES.map(d=><option key={d.level} value={d.level}>{d.label}</option>)}</select></label>
   <Button className="w-full min-h-11" disabled={busy||!selectedSport||hostLocked} onClick={()=>void create()}>Create private room</Button>
   </div>
   <div className="game-card space-y-3 p-4"><h3 className="flex items-center gap-2 text-xl"><Users className="size-5 text-gold" aria-hidden/>Join a friend</h3><p className="text-xs text-muted-foreground">Ask the host for their private, one-use invitation. Both players need separate signed-in accounts.</p><label className="block text-sm">Private invitation code or link<input autoComplete="off" spellCheck={false} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 font-mono text-base" value={join} disabled={busy} maxLength={600} onChange={e=>setJoin(e.target.value)} /></label><Button className="w-full min-h-11" disabled={busy||!join.trim()} onClick={()=>void joinRoom()}>Request to join</Button></div>
 </div><div className="game-card p-4"><div className="flex items-center justify-between gap-2"><h3 className="text-xl">Your private rooms</h3><Button variant="outline" disabled={busy} onClick={()=>void run({action:"list"})}><RefreshCw className="size-4" aria-hidden/> Find rooms</Button></div><p className="mt-1 text-xs text-muted-foreground">Recover a match after refreshing or changing devices.</p>{rooms.map(r=><Button key={r.id} variant="outline" className="mt-2 w-full justify-between" disabled={busy} onClick={()=>{setIssuedInvite(null);setNotice("");void run({action:"read",roomId:r.id});}}>{PRIVATE_GAME_NAMES[r.mode]} · {r.status}<span>Open</span></Button>)}</div><PrivateMatchHistory/></>:<>
 <div className="rounded-2xl border border-border bg-background/60 p-4">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Private · Unranked</p><h3 className="text-2xl">{PRIVATE_GAME_NAMES[room.mode]}</h3><p className="mt-1 text-xs text-muted-foreground">Player {room.seat} · Turn {room.turn} · {connectionLost?"Reconnecting":lastSync&&now-lastSync<10000?"Synced":"Refresh available"}</p></div><Button variant="outline" disabled={busy} onClick={()=>roomAction("read")}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
   {room.status==="lobby"?<div className="mt-4 space-y-4">
   {room.hasGuest?<div className="rounded-2xl border border-primary/30 bg-primary/5 p-4"><p className="eyebrow">{room.seat===1?"Join request":"Awaiting host approval"}</p><h4 className="mt-2 text-2xl">{room.seat===1?"Confirm your opponent":"Share your confirmation code"}</h4><p className="mt-2 text-sm text-muted-foreground">{room.seat===1?"Ask your intended opponent to read you this code on a trusted channel before accepting.":"Read this code to the host privately. The game starts only after they approve."}</p><p className="mt-3 rounded-xl border border-border bg-background p-3 text-center font-mono text-3xl font-bold tracking-widest">{room.approvalCode}</p><div className="mt-3 flex flex-wrap gap-2">{room.seat===1?<><Button disabled={busy||connectionLost} onClick={()=>reviewJoin("approve")}><Check className="size-4" aria-hidden/>Approve and start</Button><Button variant="outline" disabled={busy||connectionLost} onClick={()=>reviewJoin("decline")}>Decline</Button></>:<Button variant="outline" disabled={busy||connectionLost} onClick={()=>reviewJoin("withdraw")}>Withdraw request</Button>}</div></div>:<>
    <p className="flex items-center gap-2 text-sm" role="status"><Radio className="size-4 text-primary" aria-hidden/> Waiting for a join request</p>
    {invite&&<><label className="block text-xs">One-use invitation · expires within 30 minutes<input className="mt-1 w-full rounded-xl border border-border bg-background p-3 font-mono text-sm" readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label><div className="flex flex-wrap gap-2"><Button onClick={()=>void shareLink()}><Share2 className="size-4" aria-hidden/>Share private link</Button><Button variant="outline" onClick={()=>void copy()}><Copy className="size-4" aria-hidden/>Copy code</Button></div><PrivateInviteQr key={invite} token={invite}/>{manualLink&&manualLink.endsWith("#fz-invite="+invite)&&<label className="block text-xs">Private link<input readOnly value={manualLink} onFocus={e=>e.currentTarget.select()} className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm"/></label>}</>}
    <Button variant="outline" disabled={busy||connectionLost} onClick={()=>roomAction("rotate")}><Link2 className="size-4" aria-hidden/>Generate new invitation</Button><p className="text-xs text-muted-foreground">New invitations revoke old ones. A guest must request access and be approved before the match starts.</p></>}
   </div>:<>
   <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[1,2].map(seat=><div key={seat} className={`rounded-xl border p-2 ${room.status==="active"&&room.activeSeat===seat?"border-primary bg-primary/10":"border-border"}`}><span className="text-xs text-muted-foreground">{seat===room.seat?"You":"Opponent"}</span><p className="font-bold">Player {seat}</p></div>)}<div className="rounded-xl border border-border p-2"><span className="text-xs text-muted-foreground">Turn timer</span><p className="font-mono font-bold tabular-nums">{room.status==="active"?timeLeft+"s":"—"}</p></div></div>
   <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    {room.mode==="connect-four"||room.mode==="tic-tac-toe"?<TacticalBoard key={room.id} mode={room.mode} board={room.board as TacticalToken[]} names={room.seat===1?["You","Opponent"]:["Opponent","You"]} active={room.activeSeat} canSelect={canMove&&!room.question} selectedCell={room.question?room.question.target-1:null} onSelect={reserve}/>:<PrivateRaceBoard key={room.id} room={room} canMove={canMove} onReserve={reserve}/>}
    <div className="game-card p-4">
    {room.status==="finished"?<><p className="eyebrow">Match complete</p><h4 className="mt-2 text-3xl">{room.reason==="cancelled"?"Room cancelled":room.winner===0?"Draw":room.winner===room.seat?"Victory!":"Opponent wins"}</h4><p className="mt-2 text-sm text-muted-foreground">{room.reason?.replaceAll("_"," ")} · No ranked points awarded.</p>{tacticalCanRematch(room)&&<div className="mt-4 space-y-2 rounded-xl border border-border p-3"><p className="font-semibold">Play again?</p><p className="text-xs text-muted-foreground">{room.rematchId?"Both players accepted. The new match has a fresh board and alternates who starts.":room.opponentRematchRequested?"Your opponent is ready for a rematch.":room.rematchRequested?"Waiting for your opponent to accept.":"Both players must consent; your previous result stays recorded."}</p>{room.rematchId?<Button disabled={busy} onClick={()=>{setNotice("");void run({action:"read",roomId:room.rematchId!});}}>Open rematch</Button>:<Button variant={room.rematchRequested?"outline":"default"} disabled={busy||connectionLost} onClick={()=>rematch(!room.rematchRequested)}>{room.rematchRequested?"Withdraw rematch request":room.opponentRematchRequested?"Accept rematch":"Request rematch"}</Button>}</div>}</>:room.question?<><p className="eyebrow">Verified question · Your turn</p><p className="mt-2 text-lg font-semibold">{room.question.prompt}</p><div className="mt-3 grid gap-2">{room.question.choices.map(choice=><Button key={choice} variant="outline" className="min-h-12 h-auto justify-start whitespace-normal text-left" disabled={!canMove} onClick={()=>answer(choice)}>{choice}</Button>)}</div></>:<p role="status" className="text-sm">{room.activeSeat===room.seat?"Choose an open target to reserve your question.":"Waiting for your opponent. Their question and answer key are private."}</p>}
    {room.status==="active"&&<Button className="mt-4" variant="outline" disabled={!canMove} onClick={pass}>Pass turn</Button>}
    </div>
   </div></>}
   {room.hasGuest&&room.status==="finished"&&room.reason!=="cancelled"&&<PrivateRivalry key={room.id} roomId={room.id} revision={room.revision}/>}
   {room.hasGuest&&room.status==="finished"&&room.reason!==null&&room.reason!=="cancelled"&&<MatchFriendRequest kind="tactical" roomId={room.id} seat={room.seat} capacity={2}/> }
   <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={close}>Back to rooms</Button>{room.status!=="finished"&&!(room.status==="lobby"&&room.seat===2)&&(leaving?<><Button variant="destructive" disabled={busy} onClick={()=>{setLeaving(false);roomAction("leave");}}>Confirm {room.status==="lobby"?"cancel":"resign"}</Button><Button variant="outline" onClick={()=>setLeaving(false)}>Keep playing</Button></>:<Button variant="ghost" disabled={busy} onClick={()=>setLeaving(true)}>{room.status==="lobby"?"Cancel room":"Resign"}</Button>)}</div>
 </div></>}
 </div>;
}
