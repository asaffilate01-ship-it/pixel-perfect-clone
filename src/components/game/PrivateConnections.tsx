import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {UserPlus,Users,ShieldCheck,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {FriendChallengeComposer,FriendChallengeInbox} from "@/components/game/FriendChallenges";
import {privateSocialAction,privateSocialAvailability} from "@/lib/privateSocial.functions";
import {validSocialNickname,availableConnectionActions,SOCIAL_GAME_NAMES,type SocialConnection,type SocialAction} from "@/lib/privateSocial";
function useSocialAvailability(){return useQuery({queryKey:["private-social-availability"],queryFn:()=>privateSocialAvailability(),staleTime:60000});}
const field="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
const actionLabels={accept:"Accept request",decline:"Decline",withdraw:"Withdraw request",remove:"Remove connection",block:"Block requests",unblock:"Unblock requests",rename:"Change shared nickname"} as const;
export function MatchFriendRequest({kind,roomId,seat,capacity}:{kind:"group"|"tactical";roomId:string;seat:number;capacity:number}){
 const {user}=useAuth();
 const availability=useSocialAvailability();
 if(!user||!availability.data?.enabled||seat<1||seat>capacity)return null;
 return <FriendRequestSession key={user.id+":"+roomId} kind={kind} roomId={roomId} seat={seat} capacity={capacity}/>;
}
function FriendRequestSession({kind,roomId,seat,capacity}:{kind:"group"|"tactical";roomId:string;seat:number;capacity:number}){
 const [open,setOpen]=useState(false),[peer,setPeer]=useState(seat===1?2:1),[label,setLabel]=useState(""),[notice,setNotice]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const gate=useRef(false),client=useQueryClient();
 const send=async()=>{
  if(gate.current||!validSocialNickname(label)||peer===seat)return;
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{const response=await privateSocialAction({data:{action:"request",kind,roomId,peerSeat:peer,label:label.trim()}});
   if(response.error||!response.connection){setError(response.error??"Request unavailable.");return;}
   const status=response.connection.status;
   setNotice(status==="connected"?"You are already connected.":status==="incoming"?"This player has requested a connection. Review it in Your connections.":status==="outgoing"?"Friend request sent or already pending.":"Connection unavailable.");
   await client.invalidateQueries({queryKey:["private-social-connections"]});
  }catch{setError("Connection interrupted. Check Your connections before retrying.");}
  finally{gate.current=false;setBusy(false);}
 };
 return <section className="mt-4 rounded-2xl border border-border bg-surface/60 p-4" aria-label="Connect with a player from this match">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="eyebrow">Keep playing together</p><h4 className="flex items-center gap-2 text-lg font-semibold"><UserPlus className="size-5 text-primary" aria-hidden/>Connect with a player</h4></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide request":"Add a friend"}</Button></div>
  {open&&<div className="mt-3 space-y-3"><p className="text-sm text-muted-foreground">Send a request to someone in this completed match. Friendship requires their acceptance. Only your chosen nickname is shared; use a nickname rather than your real name or contact details.</p>
  <label className="block text-sm">Player<select className={field} disabled={busy} value={peer} onChange={e=>{setPeer(Number(e.target.value));setNotice("");setError("");}}>{Array.from({length:capacity},(_,i)=>i+1).filter(i=>i!==seat).map(i=><option key={i} value={i}>Player {i}</option>)}</select></label>
  <label className="block text-sm">Your shared nickname<input className={field} maxLength={24} autoComplete="off" value={label} disabled={busy} onChange={e=>setLabel(e.target.value)}/></label>
  <Button className="min-h-11" disabled={busy||!validSocialNickname(label)} onClick={()=>void send()}>Send friend request</Button> <a href="#private-connections" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">Your connections</a>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
  </div>}
 </section>;
}
export function PrivateConnections(){
 const {user,loading}=useAuth(),availability=useSocialAvailability();
 return <section id="private-connections" className="panel stadium-line mt-6 scroll-mt-20 p-4 sm:p-6" aria-label="Private player connections">
  <div className="flex items-start gap-3"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10"><Users className="size-6 text-primary" aria-hidden/></span><div><p className="eyebrow">Friends and rivals</p><h2 className="text-2xl font-semibold">Your connections</h2><p className="mt-1 text-sm text-muted-foreground">Private, consent-based friendships with players you have played against.</p></div></div>
  {availability.isPending||loading?<p role="status" className="mt-3 text-sm">Checking connection availability…</p>:availability.isError?<p role="alert" className="mt-3 text-sm">Could not confirm availability. <Button variant="outline" onClick={()=>void availability.refetch()}>Retry</Button></p>:!availability.data?.enabled?<p className="mt-4 rounded-xl border border-border p-3 text-sm text-muted-foreground">Player connections await backend activation. Existing games remain available independently.</p>:!user?<p className="mt-4 text-sm">Sign in to see your player connections.</p>:<><FriendChallengeInbox/><ConnectionsSession key={user.id} userId={user.id}/></>}
 </section>;
}
function ConnectionsSession({userId}:{userId:string}){
 const [page,setPage]=useState(0),[filter,setFilter]=useState<"all"|SocialConnection["status"]>("all");
 const [editing,setEditing]=useState<{id:string;action:"accept"|"rename";label:string}|null>(null);
 const [confirm,setConfirm]=useState<{id:string;action:"block"|"remove"}|null>(null);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const gate=useRef(false),client=useQueryClient();
 const query=useQuery({queryKey:["private-social-connections",userId,page],gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateSocialAction({data:{action:"list",page}});if(result.error||!result.connections)throw Error("Connections unavailable");return result;
 }});
 const connections=query.data?.connections??[];
 const shown=connections.filter(c=>filter==="all"||c.status===filter);
 const mutate=async(data:SocialAction)=>{
  if(gate.current)return;
  gate.current=true;setBusy(true);setNotice("");setError("");
  try{const result=await privateSocialAction({data});if(result.error){setError(result.error);return;}
   if(!result.connection&&!result.removed){setError("Connection change could not be confirmed.");return;}
   setEditing(null);setConfirm(null);setNotice(result.removed?"Connection removed.":result.connection?.status==="blocked"?"Social requests blocked.":"Connection updated.");
   await Promise.all([client.invalidateQueries({queryKey:["private-social-connections",userId]}),client.invalidateQueries({queryKey:["private-friend-challenges",userId]})]);
  }catch{setError("Connection interrupted. Refresh before retrying.");}
  finally{gate.current=false;setBusy(false);}
 };
 const action=(c:SocialConnection,verb:ReturnType<typeof availableConnectionActions>[number])=>{
  if(verb==="accept"||verb==="rename"){setEditing({id:c.id,action:verb,label:c.myLabel??""});setConfirm(null);return;}
  if(verb==="block"||verb==="remove"){setConfirm({id:c.id,action:verb});setEditing(null);return;}
  void mutate({action:verb,connectionId:c.id,revision:c.revision});
 };
 return <div className="mt-4 space-y-3">
 <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden/>No public directory. Friend requests expire after seven days. Blocking prevents new social requests and pending direct challenges, not participation in independently invited or previously accepted game rooms.</p>
 <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-sm">Show connections<select value={filter} className={field} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">All on this page</option><option value="incoming">Received requests</option><option value="outgoing">Sent requests</option><option value="connected">Friends</option><option value="blocked">Blocked requests</option></select></label><Button variant="outline" className="min-h-11" disabled={busy||query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
 {error&&<p role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
 {query.isPending?<p role="status" className="text-sm">Loading connections…</p>:query.isError?<p role="alert" className="text-sm">Connections unavailable. Refresh to try again.</p>:shown.length===0?<p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No matching connections on this page. Complete a private match to send a request.</p>:<div className="grid gap-3 lg:grid-cols-2">{shown.map(c=><article key={c.id} className="min-w-0 rounded-xl border border-border bg-background/60 p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words text-lg font-semibold">{c.peerLabel??"Player "+c.peerSeat}</h3><p className="mt-1 text-xs text-muted-foreground">{SOCIAL_GAME_NAMES[c.game]} · {new Date(c.playedAt).toLocaleDateString("en-GB")}</p></div><span className="shrink-0 rounded-full border border-border px-2 py-1 text-xs font-semibold">{c.status==="connected"?"Friend":c.status==="incoming"?"Received":c.status==="outgoing"?"Sent":"Blocked"}</span></div>
 {c.myLabel&&<p className="mt-2 text-xs text-muted-foreground">Your shared nickname: {c.myLabel}</p>}
 <div className="mt-3 flex flex-wrap gap-2">{availableConnectionActions(c).map(verb=><Button key={verb} size="sm" className="min-h-11 h-auto whitespace-normal" disabled={busy} variant={verb==="accept"?"default":"outline"} onClick={()=>action(c,verb)}>{actionLabels[verb]}</Button>)}</div>
 {editing?.id===c.id&&<div className="mt-3 space-y-2 rounded-lg border border-border p-3"><label className="block text-sm">Your nickname<input value={editing.label} className={field} maxLength={24} autoComplete="off" onChange={e=>setEditing({...editing,label:e.target.value})}/></label><p className="text-xs text-muted-foreground">This nickname will be shared with this player only.</p><div className="flex flex-wrap gap-2"><Button disabled={busy||!validSocialNickname(editing.label)} onClick={()=>void mutate({action:editing.action,connectionId:c.id,revision:c.revision,label:editing.label.trim()})}>Confirm</Button><Button variant="ghost" onClick={()=>setEditing(null)}>Cancel</Button></div></div>}
 {confirm?.id===c.id&&<div className="mt-3 space-y-2 rounded-lg border border-border p-3"><p className="text-sm">{confirm.action==="block"?"Remove the connection and prevent new social requests and pending direct challenges?":"Remove this friendship for both players?"}</p><div className="flex gap-2"><Button variant="destructive" disabled={busy} onClick={()=>void mutate({action:confirm.action,connectionId:c.id,revision:c.revision})}>Confirm</Button><Button variant="ghost" onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
 {c.status==="connected"&&c.peerLabel&&<FriendChallengeComposer connectionId={c.id} peerLabel={c.peerLabel}/>}
 </article>)}</div>}
 <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={busy||page===0} onClick={()=>{setPage(p=>p-1);setEditing(null);setConfirm(null);}}>Previous</Button><span className="text-xs text-muted-foreground">Page {page+1}</span><Button variant="outline" disabled={busy||!query.data?.hasMore||page>=1000} onClick={()=>{setPage(p=>p+1);setEditing(null);setConfirm(null);}}>Next</Button></div>
 </div>;
}
