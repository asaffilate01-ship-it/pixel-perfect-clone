import {useEffect,useMemo,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Check,Copy,Dices,Lock,RefreshCw,Share2,ShieldCheck,Trophy,Users} from "lucide-react";
import {Button} from "@/components/ui/button";
import {LudoBoard,SnakesBoard} from "@/components/game/RaceBoards";
import {PrivateInviteQr} from "@/components/game/PrivateInviteQr";
import {issueRoomInvite,retainRoomInvite,visibleRoomInvite,type RoomInviteLease} from "@/lib/roomInviteLease";
import {GroupDailyGrid} from "@/components/game/GroupDailyGrid";
import {GroupMatchHistory} from "@/components/game/GroupMatchHistory";
import {GroupRematchPanel} from "@/components/game/GroupRematchPanel";
import {GroupRivalryPanel} from "@/components/game/GroupRivalryPanel";
import {MatchFriendRequest} from "@/components/game/PrivateConnections";
import {groupRoomFromHash} from "@/lib/friendChallenges";
import {useAuth} from "@/hooks/useAuth";
import {useEntitlements} from "@/lib/entitlements";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";
import {groupInviteFromHash,groupInviteLink,parseGroupInvite,canGroupReserve,canGroupStart,canGroupRematch,groupMode,groupSecondsLeft,GROUP_NAMES,type GroupAction,type GroupMode,type GroupRoom,type GroupResponse} from "@/lib/groupRace";
import {privateGroupAction,privateGroupAvailability} from "@/lib/groupRace.functions";
const COLORS=["#e45353","#36a36c","#d6a51d","#4290dc"] as const;
const LABELS=["Red","Green","Gold","Blue"] as const;
const CELLS=Array.from({length:100},(_,i)=>{const row=9-Math.floor(i/10),col=i%10;return row*10+(row%2===0?col+1:10-col);});
export function GroupRaceArena(){
 const {user,loading}=useAuth();
 const [incoming,setIncoming]=useState("");
 const [requestedRoom,setRequestedRoom]=useState<string|null>(null);
 useEffect(()=>{
  const read=()=>{const token=groupInviteFromHash(window.location.hash),roomId=groupRoomFromHash(window.location.hash);if(!token&&!roomId)return;setIncoming(token??"");setRequestedRoom(roomId);window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search+"#group-race");document.getElementById("group-race")?.scrollIntoView({block:"start"});};
  read();window.addEventListener("hashchange",read);return()=>window.removeEventListener("hashchange",read);
 },[]);
 const availability=useQuery({queryKey:["private-group-availability"],queryFn:()=>privateGroupAvailability(),staleTime:60_000});
 return <section id="group-race" className="panel stadium-line mt-6 scroll-mt-20 p-4 sm:p-6" aria-label="Private group races">
  <div className="flex flex-wrap items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-primary/15"><Users className="size-6 text-primary" aria-hidden/></span><div className="min-w-0 flex-1"><p className="eyebrow">Group multiplayer</p><h2 className="text-2xl sm:text-3xl">Private group arena</h2><p className="mt-1 text-sm text-muted-foreground">Two to four players · full-token Ludo, Snakes &amp; Ladders and simultaneous Daily 9 · private, unranked matches.</p></div></div>
  {availability.isPending?<p role="status" className="mt-3 text-sm">Checking group rooms…</p>:availability.isError?<div className="mt-4"><p role="alert" className="text-sm">Group room availability could not be confirmed.</p><Button variant="outline" className="mt-2" onClick={()=>void availability.refetch()}>Retry</Button></div>:!availability.data?.enabled?<div className="mt-4 rounded-xl border border-border bg-background/50 p-4"><p className="flex items-center gap-2 font-semibold"><Lock className="size-4" aria-hidden/> Group rooms awaiting backend activation</p><p className="mt-2 text-sm text-muted-foreground">You can still play the existing same-device race modes or explore the existing arcade rooms.</p><div className="mt-3 flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/arcade/quiz-race" search={{game:"ludo"}}>Same-device Ludo</Link></Button><Button asChild variant="outline"><Link to="/arcade/quiz-race" search={{game:"snakes"}}>Same-device Snakes</Link></Button><Button asChild variant="outline"><Link to="/arcade/rooms">Existing online rooms</Link></Button></div></div>:loading?<p role="status" className="mt-4 text-sm">Checking account…</p>:!user?<div className="mt-4 space-y-2">{incoming&&<p className="text-sm">Invitation received. Sign in, then reopen the original private link or scan again.</p>}<Button asChild><Link to="/auth" search={{next:"/compete"}}>Sign in to play together</Link></Button></div>:<GroupSession key={user.id} incoming={incoming} clearIncoming={()=>setIncoming("")} requestedRoom={requestedRoom} clearRequestedRoom={()=>setRequestedRoom(null)}/>}
 </section>;
}
function GroupSession({incoming,clearIncoming,requestedRoom,clearRequestedRoom}:{incoming:string;clearIncoming:()=>void;requestedRoom:string|null;clearRequestedRoom:()=>void}){
 const {pro,loading:membershipLoading,error:membershipError,retry:retryMembership}=useEntitlements();
 const {data:sports=[],isError:sportsError,refetch:retrySports}=useQuery({queryKey:["sports"],queryFn:fetchSports});
 const [mode,setMode]=useState<GroupMode>("daily-grid");
 const [capacity,setCapacity]=useState<2|3|4>(4);
 const [sport,setSport]=useState("");
 const [level,setLevel]=useState(2);
 const [join,setJoin]=useState(incoming);
 const [room,setRoom]=useState<GroupRoom|null>(null);
 const [rooms,setRooms]=useState<GroupRoom[]>([]);
 const [issuedInvite,setIssuedInvite]=useState<RoomInviteLease|null>(null);
 const [manualLink,setManualLink]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [connectionLost,setConnectionLost]=useState(false);
 const [now,setNow]=useState(0);
 const [offset,setOffset]=useState(0);
 const [stride,setStride]=useState<5|6>(6);
 const [leaving,setLeaving]=useState(false);
 const [rematchOpen,setRematchOpen]=useState(false);
 const gate=useRef(false),polling=useRef(false),alive=useRef(false),epoch=useRef(0);
 const request=useRef<{key:string;id:string}|null>(null);
 const selectedSport=sports.find(s=>s.enabled&&s.id===sport)?.id??sports.find(s=>s.enabled)?.id??"";
 const locked=mode==="ludo-four"&&(!pro||membershipLoading||membershipError);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(incoming)setJoin(incoming);},[incoming]);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const timer=window.setInterval(tick,1000);return()=>clearInterval(timer);},[]);
 const apply=(result:GroupResponse)=>{
  if(result.error){setIssuedInvite(null);setManualLink("");setError(result.error);return false;}
  setConnectionLost(false);setError("");
  if(result.rooms)setRooms(result.rooms);
  if(result.left){setRoom(null);setIssuedInvite(null);setManualLink("");setNotice("You left the lobby.");}
  if(result.room){
   const next=result.room;setOffset(Date.parse(next.serverNow)-Date.now());
   setRoom(old=>old?.id===next.id&&old.revision>next.revision?old:next);
   setIssuedInvite(old=>retainRoomInvite(old,next,next.seat===1&&next.status==="lobby"&&next.hasInvite));
  }
  if(result.invite&&result.room){setIssuedInvite(issueRoomInvite(result.room,result.invite));setManualLink("");}
  if(result.correct!==undefined)setNotice(result.duplicate?"Answer already recorded.":result.correct?(result.room?.mode==="daily-grid"?"Correct · square confirmed.":"Correct · movement confirmed."):(result.room?.mode==="daily-grid"?"Incorrect · square locked.":"Turn completed · no movement."));
  return true;
 };
 const run=async(action:GroupAction)=>{
  if(gate.current)return false;
  gate.current=true;epoch.current++;setBusy(true);setError("");
  try{const result=await privateGroupAction({data:action});return alive.current&&apply(result);}
  catch{if(alive.current){setIssuedInvite(null);setManualLink("");setConnectionLost(true);setError("Connection interrupted. Refresh before retrying; your previous action may already be recorded.");}return false;}
  finally{gate.current=false;if(alive.current)setBusy(false);}
 };
 const roomId=room?.id,status=room?.status;
 useEffect(()=>{setRematchOpen(false);setLeaving(false);},[roomId]);
 const watchResult=!!room&&canGroupRematch(room)&&!room.rematchId&&(rematchOpen||room.rematchVotes[room.seat-1]===true);
 useEffect(()=>{
  if(!roomId||(status==="finished"&&!watchResult))return;
  let stopped=false;
  const poll=async()=>{
   if(gate.current||polling.current||document.visibilityState==="hidden")return;
   polling.current=true;const ticket=epoch.current;
   const valid=()=>!stopped&&alive.current&&!gate.current&&ticket===epoch.current;
   try{const result=await privateGroupAction({data:{action:"read",roomId}});
    if(valid()){
     if(result.room){const next=result.room;setRoom(old=>old?.id===roomId&&old.revision<=next.revision?next:old);setOffset(Date.parse(next.serverNow)-Date.now());setConnectionLost(false);setIssuedInvite(old=>retainRoomInvite(old,next,next.seat===1&&next.status==="lobby"&&next.hasInvite));}
     else if(result.error){setConnectionLost(true);setError(result.error);}
    }
   }catch{if(valid()){setConnectionLost(true);setError("Room connection interrupted. The server turn timer continues.");}}
   finally{polling.current=false;}
  };
  const timer=window.setInterval(()=>void poll(),status==="finished"?5000:3000);
  return()=>{stopped=true;clearInterval(timer);};
 },[roomId,status,watchResult]);
 const create=async()=>{
  if(!selectedSport||locked)return;
  const key=[mode,capacity,selectedSport,level].join(":");
  if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  if(await run({action:"create",mode,capacity,sportId:selectedSport,difficulty:level,requestId:request.current.id}))request.current=null;
 };
 const joinRoom=async()=>{
  const token=parseGroupInvite(join,window.location.origin);
  if(!token){setError("Paste a valid private group code or link.");return;}
  if(await run({action:"join",invite:token})){setJoin("");clearIncoming();}
 };
 const invite=visibleRoomInvite(issuedInvite,room,!!room&&room.seat===1&&room.status==="lobby"&&room.hasInvite&&!busy&&!connectionLost,room?.inviteExpires??null,now>0?now+offset:NaN);
 const copyLink=async()=>{
  const token=visibleRoomInvite(issuedInvite,room,!!room&&room.seat===1&&room.status==="lobby"&&room.hasInvite&&!gate.current&&!connectionLost,room?.inviteExpires??null,Date.now()+offset);
  const link=groupInviteLink(window.location.origin,token);if(!link)return;
  try{await navigator.clipboard.writeText(link);setNotice("Private group link copied.");}catch{setManualLink(link);}
 };
 const shareLink=async()=>{
  const token=visibleRoomInvite(issuedInvite,room,!!room&&room.seat===1&&room.status==="lobby"&&room.hasInvite&&!gate.current&&!connectionLost,room?.inviteExpires??null,Date.now()+offset);
  const link=groupInviteLink(window.location.origin,token);if(!link)return;
  if(navigator.share){try{await navigator.share({title:"FANZENO private group race",url:link});return;}catch(e){if(e instanceof Error&&e.name==="AbortError")return;}}
  await copyLink();
 };
 const close=()=>{epoch.current++;setRoom(null);setIssuedInvite(null);setManualLink("");setError("");setNotice("");setLeaving(false);setConnectionLost(false);void run({action:"list"});};
 const act=(action:"invite"|"approve"|"decline"|"start"|"leave"|"pass")=>{if(room)void run({action,roomId:room.id,revision:room.revision});};
 const refresh=()=>{if(room)void run({action:"read",roomId:room.id});else void run({action:"list"});};
 const left=groupSecondsLeft(room?.deadline??null,offset,now,room?.mode??mode);
 const canMove=!!room&&room.status==="active"&&room.seat===room.activeSeat&&left>0&&!busy&&!connectionLost;
 const inviteVisible=!!invite;
 const players=useMemo(()=>room&&room.mode!=="daily-grid"?Array.from({length:room.capacity},(_,i)=>{
  const tokens=room.mode==="ludo-four"?room.board.slice(i*4,i*4+4):[room.board[i]!];
  return {seat:i,tokens,position:Math.max(...tokens),tokenStyle:"pawn" as const,tokenColor:COLORS[i]!};
 }):[],[room]);
 const mine=room&&room.seat>0?players[room.seat-1]:null;
 const name=(i:number)=>room?.seat===i+1?"You · "+LABELS[i]:i===0?"Host · "+LABELS[i]:"Player "+(i+1)+" · "+LABELS[i];
 return <div className="mt-5 space-y-4">
 {requestedRoom&&<div className="rounded-xl border border-primary/30 bg-primary/5 p-3"><p className="font-semibold">Open requested private lobby</p><p className="mt-1 text-xs text-muted-foreground">Only an admitted account can recover this room. Your other matches remain recoverable; opening this lobby does not pause their timers.</p><div className="mt-3 flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>{void run({action:"read",roomId:requestedRoom}).then(ok=>{if(ok)clearRequestedRoom();});}}>Open lobby</Button><Button variant="outline" onClick={clearRequestedRoom}>Dismiss</Button></div></div>}
 {error&&<div role="alert" className="rounded-xl border border-destructive/40 p-3 text-sm">{error}<Button variant="outline" className="ml-2 mt-2" disabled={busy} onClick={refresh}>Refresh</Button></div>}
 {notice&&<p role="status" className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">{notice}</p>}
 {!room?<><div className="grid gap-3 md:grid-cols-2"><div className="game-card space-y-3 p-4"><h3 className="text-xl font-semibold">Host a group</h3>
 <div role="group" aria-label="Choose group game" className="grid grid-cols-1 gap-2 sm:grid-cols-3">{groupMode.options.map(m=><Button key={m} className="h-auto min-h-12 whitespace-normal" variant={mode===m?"default":"outline"} aria-pressed={mode===m} disabled={busy} onClick={()=>setMode(m)}>{GROUP_NAMES[m]}{m==="ludo-four"?" · Pro":""}</Button>)}</div>
 <div role="group" aria-label="Number of seats" className="flex gap-2">{([2,3,4] as const).map(n=><Button key={n} className="min-h-11 flex-1" variant={n===capacity?"default":"outline"} aria-pressed={capacity===n} disabled={busy} onClick={()=>setCapacity(n)}>{n} players</Button>)}</div>
 <label className="block text-sm">Sport<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={selectedSport} disabled={busy} onChange={e=>setSport(e.target.value)}>{sports.filter(s=>s.enabled).map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
 {mode==="daily-grid"?<div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"><p className="font-semibold">Three-minute simultaneous challenge</p><p className="mt-1 text-xs text-muted-foreground">The server selects the latest eligible published puzzle and its difficulty when the host starts. Everyone solves independently; ties draw. Friendly unranked play.</p></div>:<>  <label className="block text-sm">Difficulty<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={level} disabled={busy} onChange={e=>setLevel(Number(e.target.value))}>{DIFFICULTIES.map(d=><option value={d.level} key={d.level}>{d.label}</option>)}</select></label></>}
 {sportsError&&<Button variant="outline" onClick={()=>void retrySports()}>Retry sports</Button>}
 {locked&&<p className="text-xs text-muted-foreground">Ludo requires a confirmed Pro host. Invited guests can play free.</p>}
 {locked&&membershipError&&<Button variant="outline" onClick={retryMembership}>Retry membership</Button>}
 {locked&&!membershipLoading&&!membershipError&&<Button asChild variant="outline"><Link to="/upgrade">View Pro membership</Link></Button>}
 <Button className="w-full min-h-12" disabled={busy||locked||!selectedSport} onClick={()=>void create()}>Create group lobby</Button>
 </div><div className="game-card space-y-3 p-4"><h3 className="text-xl font-semibold">Join friends</h3><p className="text-sm text-muted-foreground">Each guest needs a separate account and a one-use invitation. The host approves one player at a time.</p><label className="block text-sm">Private group code or link<input autoComplete="off" spellCheck={false} maxLength={600} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base" value={join} disabled={busy} onChange={e=>setJoin(e.target.value)}/></label><Button className="min-h-12 w-full" disabled={busy||!join.trim()} onClick={()=>void joinRoom()}>Request a seat</Button></div></div>
 <div className="game-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl font-semibold">Recover a group</h3><Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw className="size-4" aria-hidden/>Find my rooms</Button></div>{rooms.map(r=><Button key={r.id} variant="outline" className="mt-2 h-auto min-h-12 w-full justify-between whitespace-normal text-left" disabled={busy} onClick={()=>{setIssuedInvite(null);setNotice("");void run({action:"read",roomId:r.id});}}><span>{GROUP_NAMES[r.mode]} · {r.capacity} seats</span><span className="text-xs">{r.status}</span></Button>)}</div><GroupMatchHistory/></>:<>
 <div className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Private · {room.capacity} seats · Unranked</p><h3 className="text-2xl font-semibold">{GROUP_NAMES[room.mode]}</h3><p className="mt-1 text-xs text-muted-foreground">{room.seat===0?"Awaiting approval":"Seat "+room.seat} · {connectionLost?"Reconnecting":"Server-controlled match"}</p></div><Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
 <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">{room.seats.map((state,i)=><div key={i} className={`min-w-0 rounded-xl border p-3 ${room.status==="active"&&(room.mode==="daily-grid"?room.seat===i+1:room.activeSeat===i+1)?"border-primary bg-primary/10":"border-border"}`}><p className="flex items-center gap-2 text-sm font-semibold"><span className="size-3 shrink-0 rounded-full" style={{background:COLORS[i]}} aria-hidden/>{name(i)}</p><p className="mt-2 text-xs text-muted-foreground">{state==="open"?"Open seat":state==="forfeited"?"Forfeited":room.status==="active"&&room.mode==="daily-grid"?(room.scores?.[i]?.attempted===9?"Board complete":"Playing"):room.status==="active"&&room.activeSeat===i+1?"Active turn":state==="ready"?"Ready":"Not ready"}</p>{room.status!=="lobby"&&<p className="mt-1 font-display text-xl tabular-nums">{room.mode==="daily-grid"?(room.scores?.[i]?.correct??0)+"/9 correct":room.mode==="ludo-four"?players[i]?.tokens.filter(t=>t===57).length+"/4 home":players[i]?.position+"/100"}</p>}</div>)}</div>
 {room.status==="lobby"?<div className="mt-4 space-y-3">
 {room.lockedRoster&&<div className="rounded-xl border border-primary/30 bg-primary/5 p-3"><p className="font-semibold">Private consented lobby</p><p className="mt-1 text-xs text-muted-foreground">Only the invited players may enter. Everyone must mark ready. {room.mode!=="daily-grid"?"Player "+room.startingSeat+" starts this race.":"All players begin together."} Leaving cancels this lobby for everyone.</p></div>}
 {room.seat===0?<div className="rounded-xl border border-primary/30 p-4"><p className="text-sm font-semibold">Confirm this code privately with the host</p><p className="mt-2 font-mono text-3xl font-bold tracking-widest">{room.approvalCode}</p><p className="mt-2 text-xs text-muted-foreground">You are not seated until the host approves.</p></div>:<>
 {room.seat===1&&room.hasPending&&<div className="rounded-xl border border-primary/30 p-4"><p className="font-semibold">New join request</p><p className="mt-2 text-xs text-muted-foreground">Ask your intended guest to read their matching confirmation code over a trusted channel.</p><p className="mt-2 font-mono text-3xl font-bold tracking-widest">{room.approvalCode}</p><div className="mt-3 flex flex-wrap gap-2"><Button disabled={busy||connectionLost} onClick={()=>act("approve")}><Check className="size-4" aria-hidden/>Approve seat</Button><Button disabled={busy||connectionLost} variant="outline" onClick={()=>act("decline")}>Decline</Button></div></div>}
 {room.seat===1&&!room.lockedRoster&&!room.hasPending&&room.seats.includes("open")&&<div className="rounded-xl border border-border p-3 space-y-3"><p className="text-sm font-semibold">Invite the next player</p>{inviteVisible&&<><label className="block text-xs">One-use code<input readOnly value={invite} className="mt-1 w-full rounded-lg border border-border bg-background p-3 font-mono text-sm" onFocus={e=>e.currentTarget.select()}/></label><div className="flex flex-wrap gap-2"><Button onClick={()=>void shareLink()}><Share2 className="size-4" aria-hidden/>Share link</Button><Button variant="outline" onClick={()=>void copyLink()}><Copy className="size-4" aria-hidden/>Copy link</Button></div><PrivateInviteQr key={invite} token={invite} kind="group"/>{manualLink&&manualLink.endsWith("#fz-group="+invite)&&<input aria-label="Private group link" readOnly value={manualLink} onFocus={e=>e.currentTarget.select()} className="w-full rounded-lg border border-border bg-background p-3 text-xs"/>}</>}<Button variant="outline" disabled={busy||connectionLost} onClick={()=>act("invite")}>{inviteVisible?"Revoke and replace invitation":"Generate private invitation"}</Button><p className="text-xs text-muted-foreground">The invitation expires within ten minutes. Creating another revokes it.</p></div>}
 <Button variant={room.seats[room.seat-1]==="ready"?"outline":"default"} disabled={busy||connectionLost} onClick={()=>void run({action:"ready",roomId:room.id,revision:room.revision,ready:room.seats[room.seat-1]!=="ready"})}>{room.seats[room.seat-1]==="ready"?"Not ready":"Mark ready"}</Button>
 {room.seat===1&&<Button className="ml-2" disabled={busy||connectionLost||!canGroupStart(room)} onClick={()=>act("start")}>Start {room.mode==="daily-grid"?"battle":"race"}</Button>}
 <p className="text-xs text-muted-foreground">The host starts when all selected seats are approved and ready. No player can join once the race starts.</p>
 </>}
 </div>:room.mode==="daily-grid"?<GroupDailyGrid key={room.id} room={room} seconds={left} disabled={busy||connectionLost} submit={run}/>:<div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
 <div className="min-w-0 rounded-2xl border border-border bg-gradient-to-b from-surface to-background p-3 sm:p-4">{room.mode==="ludo-four"?<LudoBoard players={players} online={false}/>:<SnakesBoard cells={CELLS} players={players}/>}</div>
 <div className="game-card min-w-0 p-4">{room.status==="finished"?<><Trophy className="size-8 text-gold" aria-hidden/><p className="eyebrow mt-2">Race complete</p><h4 className="mt-1 text-3xl font-semibold">{room.reason==="cancelled"?"Lobby cancelled":room.seats[room.seat-1]==="forfeited"?"You forfeited":room.winner===0?"Draw":room.winner===room.seat?"You win!":name((room.winner??1)-1)+" wins"}</h4><p className="mt-2 text-sm text-muted-foreground">{room.reason?.replaceAll("_"," ")} · No ranked points awarded.</p></>:<>
 <div className="flex items-center justify-between gap-2"><p className="eyebrow">Turn {room.turn}</p><p className="font-mono font-semibold tabular-nums">{left}s</p></div><h4 className="mt-2 text-xl font-semibold">{room.seat===room.activeSeat?"Your turn":name(room.activeSeat-1)+" is playing"}</h4>
 {room.question?<div className="mt-4 space-y-3"><p className="text-xs text-primary">Verified choice question · {room.question.stride} spaces</p><p className="text-lg font-semibold">{room.question.prompt}</p>{room.question.choices.map(choice=><Button key={choice} variant="outline" className="h-auto min-h-12 w-full justify-start whitespace-normal text-left" disabled={!canMove} onClick={()=>void run({action:"answer",roomId:room.id,revision:room.revision,reservation:room.question!.reservation,choice})}>{choice}</Button>)}</div>:canMove&&mine?<div className="mt-4 space-y-3"><p className="text-sm font-semibold">Choose movement before answering</p><div className="grid grid-cols-2 gap-2">{([5,6] as const).map(n=><Button key={n} variant={stride===n?"default":"outline"} aria-pressed={stride===n} onClick={()=>setStride(n)}>{n} spaces</Button>)}</div><div className="grid grid-cols-2 gap-2">{mine.tokens.map((pos,i)=><Button key={i} className="h-auto min-h-12 whitespace-normal" variant="outline" disabled={!canGroupReserve(room,i,stride)} onClick={()=>void run({action:"reserve",roomId:room.id,revision:room.revision,target:i,stride})}>{room.mode==="ludo-four"?"Token "+(i+1)+" · "+(pos===0?"Yard":pos===57?"Home":pos):"Advance"}</Button>)}</div></div>:<p role="status" className="mt-3 text-sm text-muted-foreground">{room.seats[room.seat-1]==="forfeited"?"You forfeited your seat. You may watch the remaining players.":connectionLost?"Reconnect before acting.":"Waiting for the server-controlled turn."}</p>}
 <Button className="mt-4" variant="outline" disabled={!canMove} onClick={()=>act("pass")}>Pass turn</Button>
 <p className="mt-3 text-xs text-muted-foreground">Choose five or six spaces; six enters a yard token. Correct answers move; incorrect answers do not. A timed-out player forfeits. The next remaining seat plays.</p></>}</div></div>}
 {canGroupRematch(room)&&<div className="mt-4 grid gap-3 lg:grid-cols-2"><GroupRematchPanel room={room} disabled={busy||connectionLost} open={rematchOpen} onOpen={()=>setRematchOpen(v=>!v)} submit={run}/><GroupRivalryPanel key={room.id} roomId={room.id}/></div>}
 {canGroupRematch(room)&&<MatchFriendRequest kind="group" roomId={room.id} seat={room.seat} capacity={room.capacity}/> }
 <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={close}>Back to group rooms</Button>{room.status!=="finished"&&(room.seat===0||room.seats[room.seat-1]!=="forfeited")&&(leaving?<><Button variant="destructive" disabled={busy||connectionLost} onClick={()=>{setLeaving(false);act("leave");}}>Confirm {room.status==="lobby"?"leave":"forfeit"}</Button><Button variant="outline" onClick={()=>setLeaving(false)}>Stay</Button></>:<Button variant="ghost" onClick={()=>setLeaving(true)} disabled={busy||connectionLost}>{room.status==="lobby"?(room.lockedRoster?"Cancel private lobby":"Leave lobby"):"Forfeit seat"}</Button>)}</div>
 </div></>}
 </div>;
}
