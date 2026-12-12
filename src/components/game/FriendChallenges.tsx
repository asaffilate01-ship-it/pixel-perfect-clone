import {useEffect,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Check,Clock,RefreshCw,Swords} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {useEntitlements} from "@/lib/entitlements";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";
import {GROUP_NAMES} from "@/lib/groupRace";
import {availableChallengeActions,friendChallengeMode,groupRoomHash,type FriendChallenge,type FriendChallengeAction,type FriendChallengeMode} from "@/lib/friendChallenges";
import {privateFriendChallengeAction,privateFriendChallengeAvailability} from "@/lib/friendChallenges.functions";
const field="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
const availabilityKey=["private-friend-challenge-availability"];
const inboxKey=["private-friend-challenges"];
function useChallengeAvailability(){return useQuery({queryKey:availabilityKey,queryFn:()=>privateFriendChallengeAvailability(),staleTime:60000});}

export function FriendChallengeComposer({connectionId,peerLabel}:{connectionId:string;peerLabel:string}){
 const {user}=useAuth();const available=useChallengeAvailability();
 if(!user||!available.data?.enabled)return null;
 return <Composer key={user.id+":"+connectionId} connectionId={connectionId} peerLabel={peerLabel}/>;
}
function Composer({connectionId,peerLabel}:{connectionId:string;peerLabel:string}){
 const [open,setOpen]=useState(false),[mode,setMode]=useState<FriendChallengeMode>("daily-grid"),[sport,setSport]=useState(""),[difficulty,setDifficulty]=useState(2);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const gate=useRef(false),request=useRef<{key:string;id:string}|null>(null),client=useQueryClient();
 const {pro,loading:membershipLoading,error:membershipError}=useEntitlements();
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:open});
 const selected=(sports.data??[]).find(s=>s.enabled&&s.id===sport)?.id??sports.data?.find(s=>s.enabled)?.id??"";
 const locked=mode==="ludo-four"&&(!pro||membershipLoading||membershipError);
 const send=async()=>{
  if(gate.current||locked||!selected)return;
  const level=mode==="daily-grid"?2:difficulty;
  const key=[connectionId,mode,selected,level].join(":");
  if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{
   const result=await privateFriendChallengeAction({data:{action:"send",connectionId,requestId:request.current.id,mode,sportId:selected,difficulty:level}});
   if(result.error||!result.challenge){setError(result.error??"Invitation could not be confirmed.");return;}
   setNotice(result.challenge.status==="accepted"?"Invitation already accepted. Open it in your challenge inbox.":"Private challenge sent. Your friend has 15 minutes to accept.");
   request.current=null;await client.invalidateQueries({queryKey:inboxKey});
  }catch{setError("Connection interrupted. Check your inbox or retry the same request.");}
  finally{gate.current=false;setBusy(false);}
 };
 return <div className="mt-3 border-t border-border pt-3">
  <Button variant="outline" className="min-h-11 w-full sm:w-auto" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Swords className="size-4" aria-hidden/>{open?"Hide challenge setup":"Challenge "+peerLabel}</Button>
  {open&&<div className="mt-3 space-y-3 rounded-xl border border-border p-3">
   <p className="text-xs text-muted-foreground">Send a targeted two-player challenge. Acceptance creates a private lobby for just you and this friend. Both mark ready; you start as host.</p>
   <label className="block text-sm">Game<select className={field} disabled={busy} value={mode} onChange={e=>setMode(e.target.value as FriendChallengeMode)}>{friendChallengeMode.options.map(m=><option key={m} value={m}>{GROUP_NAMES[m]}</option>)}</select></label>
   <label className="block text-sm">Sport<select className={field} value={selected} disabled={busy} onChange={e=>setSport(e.target.value)}>{(sports.data??[]).filter(s=>s.enabled).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   {sports.isError&&<Button variant="outline" onClick={()=>void sports.refetch()}>Retry sports</Button>}
   {mode!=="daily-grid"?<label className="block text-sm">Difficulty<select className={field} value={difficulty} disabled={busy} onChange={e=>setDifficulty(Number(e.target.value))}>{DIFFICULTIES.map(d=><option key={d.level} value={d.level}>{d.label}</option>)}</select></label>:<p className="text-xs text-muted-foreground">Latest eligible public puzzle · shared 180-second clock · unranked.</p>}
   {locked&&<p className="text-xs text-muted-foreground">Ludo requires a confirmed Pro host. Guests can join free.</p>}
   <Button className="min-h-11 w-full" disabled={busy||locked||!selected} onClick={()=>void send()}>Send challenge</Button>
   {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
   {notice&&<p role="status" className="text-sm">{notice} <a href="#friend-challenges" className="font-semibold text-primary underline">View inbox</a></p>}
  </div>}
 </div>;
}

export function FriendChallengeInbox(){
 const {user}=useAuth();const available=useChallengeAvailability();
 if(!user||!available.data?.enabled)return null;
 return <Inbox key={user.id} userId={user.id}/>;
}
function Inbox({userId}:{userId:string}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[now,setNow]=useState(0);
 const gate=useRef(false),client=useQueryClient();
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:open});
 const query=useQuery({queryKey:[...inboxKey,userId,page],enabled:open,gcTime:0,staleTime:0,retry:1,refetchInterval:open?15000:false,refetchIntervalInBackground:false,queryFn:async()=>{
  const r=await privateFriendChallengeAction({data:{action:"list",page}});if(r.error||!r.challenges)throw Error("Inbox unavailable");return r;
 }});
 useEffect(()=>{if(!open)return;const tick=()=>setNow(Date.now());tick();const timer=window.setInterval(tick,1000);return()=>clearInterval(timer);},[open]);
 const act=async(c:FriendChallenge,action:"accept"|"decline"|"withdraw")=>{
  if(gate.current||!availableChallengeActions(c,Date.now()).includes(action))return;
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{
   const data:FriendChallengeAction={action,challengeId:c.id,revision:c.revision};
   const r=await privateFriendChallengeAction({data});
   if(r.error){setError(r.error);return;}
   if(action==="accept"&&r.challenge?.status==="accepted"&&r.challenge.roomId)setNotice("Accepted. Your private lobby is ready. Open it below.");
   else if(r.removed)setNotice("Invitation closed.");
   else{setError("Invitation change could not be confirmed.");return;}
   await client.invalidateQueries({queryKey:[...inboxKey,userId]});
  }catch{setError("Connection interrupted. Refresh the inbox before retrying.");}
  finally{gate.current=false;setBusy(false);}
 };
 return <section id="friend-challenges" className="mt-4 scroll-mt-24 rounded-2xl border border-border bg-background/60 p-4 sm:p-5" aria-label="Direct game invitations">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Play your friends</p><h3 className="flex items-center gap-2 text-xl font-semibold"><Swords className="size-5 text-primary" aria-hidden/>Challenge inbox</h3><p className="mt-1 text-xs text-muted-foreground">Private, account-bound invitations. No shared room codes required.</p></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide inbox":"Open inbox"}</Button></div>
  {open&&<div className="mt-4 space-y-3">
   <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Refreshes while open · 15-second polling</span><Button variant="ghost" disabled={busy||query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
   {error&&<p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
   {query.isPending?<p role="status" className="text-sm">Loading invitations…</p>:query.isError?<p role="alert" className="text-sm">Inbox unavailable. Refresh to try again.</p>:!(query.data?.challenges?.length)?<p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No open invitations. Choose an accepted friend to challenge.</p>:<div className="grid gap-3 lg:grid-cols-2">{query.data.challenges.map(c=>{
    const actions=availableChallengeActions(c,now||Date.now()),hash=c.roomId?groupRoomHash(c.roomId):null;
    return <article key={c.id} className="rounded-xl border border-border p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words font-semibold">{c.peerLabel}</h4><p className="text-xs text-muted-foreground">{GROUP_NAMES[c.mode]} · {sports.data?.find(s=>s.id===c.sportId)?.name??"Sport unavailable"}</p></div><span className="rounded-full border border-border px-2 py-1 text-xs font-semibold">{c.status==="accepted"?"Accepted":c.direction==="incoming"?"Received":"Sent"}</span></div><p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3.5" aria-hidden/>Expires {new Date(c.expiresAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</p>
    <div className="mt-3 flex flex-wrap gap-2">{actions.map(action=>action==="open"&&hash?<Button key={action} asChild><a href={hash}>Open private lobby</a></Button>:action!=="open"?<Button key={action} variant={action==="accept"?"default":"outline"} disabled={busy} onClick={()=>void act(c,action)}>{action==="accept"?<><Check className="size-4" aria-hidden/>Accept</>:action==="decline"?"Decline":"Withdraw"}</Button>:null)}{actions.length===0&&<span className="text-xs text-muted-foreground">Invitation expired.</span>}</div></article>;
   })}</div>}
   <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-xs text-muted-foreground">Page {page+1}</span><Button variant="outline" disabled={!query.data?.hasMore||busy||page>=1000} onClick={()=>setPage(p=>p+1)}>Next</Button></div>
  </div>}
 </section>;
}
