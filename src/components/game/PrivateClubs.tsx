import {useMemo,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {CalendarDays,Check,RefreshCw,ShieldCheck,Users} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {privateClubAction,privateClubAvailability} from "@/lib/privateClubs.functions";
import {privateSocialAction} from "@/lib/privateSocial.functions";
import {validClubName,validClubNickname,type ClubAction,type PrivateClub} from "@/lib/privateClubs";
import {draftRoundRobin} from "@/lib/clubPolicy";
const field="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
const clubKey=["private-clubs"];
export function PrivateClubs(){
 const {user,loading}=useAuth();
 const available=useQuery({queryKey:["private-club-availability"],queryFn:()=>privateClubAvailability(),staleTime:60000});
 return <section id="private-clubs" className="panel stadium-line mt-6 scroll-mt-20 p-4 sm:p-6" aria-label="Private clubs">
  <div className="flex items-start gap-3"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10"><Users className="size-6 text-primary" aria-hidden/></span><div><p className="eyebrow">Play together regularly</p><h2 className="text-2xl font-semibold">Private clubs</h2><p className="mt-1 text-sm text-muted-foreground">Invite friends, manage your roster and plan friendly leagues.</p></div></div>
  {available.isPending||loading?<p role="status" className="mt-4 text-sm">Checking club availability…</p>:available.isError?<p role="alert" className="mt-4 text-sm">Club availability could not be confirmed. <Button variant="outline" onClick={()=>void available.refetch()}>Retry</Button></p>:!available.data?.enabled?<p className="mt-4 rounded-xl border border-border p-4 text-sm text-muted-foreground">Clubs await backend activation. Existing game modes remain independent.</p>:!user?<p className="mt-4 text-sm">Sign in to use private clubs.</p>:<ClubSession key={user.id} userId={user.id}/>}
 </section>;
}
function ClubSession({userId}:{userId:string}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState<string|null>(null),[name,setName]=useState(""),[nickname,setNickname]=useState("");
 const [join,setJoin]=useState<{id:string;nickname:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const gate=useRef(false),request=useRef<{key:string;id:string}|null>(null),client=useQueryClient();
 const query=useQuery({queryKey:[...clubKey,userId],enabled:open,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateClubAction({data:{action:"list"}});
  if(result.error||!result.clubs||!result.invitations)throw Error("Clubs unavailable");return result;
 }});
 const run=async(data:ClubAction):Promise<boolean>=>{
  if(gate.current)return false;
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{
   const r=await privateClubAction({data});
   if(r.error||(!r.club&&!r.removed)){setError(r.error??"Club change could not be confirmed.");return false;}
   if(r.club)setSelected(r.club.id);
   else if(data.action==="leave"||data.action==="archive")setSelected(null);
   setNotice(r.removed?"Change confirmed.":r.duplicate?"Existing action recovered.":"Club updated.");
   await client.invalidateQueries({queryKey:[...clubKey,userId]});
   return true;
  }catch{setError("Connection interrupted. Refresh before retrying.");return false;}
  finally{gate.current=false;setBusy(false);}
 };
 const create=async()=>{
  if(!validClubName(name)||!validClubNickname(nickname))return;
  const key=JSON.stringify([name.trim(),nickname.trim()]);
  if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  if(await run({action:"create",name:name.trim(),nickname:nickname.trim(),requestId:request.current.id})){request.current=null;setName("");setNickname("");}
 };
 const clubs=query.data?.clubs??[],club=clubs.find(c=>c.id===selected);
 return <div className="mt-4 space-y-4">
  <Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide club centre":"Open club centre"}</Button>
  {open&&<>
  <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden/>Private membership only. Your chosen club nickname is visible to all admitted members. Club owners can invite accepted friends; recipients choose whether to join. Blocking a friendship prevents new invitations, not existing club membership.</p>
  {error&&<p role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
  <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-semibold">Your clubs and invitations</h3><Button variant="ghost" disabled={busy||query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
  {query.isPending?<p role="status" className="text-sm">Loading clubs…</p>:query.isError?<p role="alert" className="text-sm">Clubs unavailable. Refresh to retry.</p>:<>
   <div className="grid gap-3 sm:grid-cols-2">{clubs.map(c=><button type="button" key={c.id} aria-pressed={selected===c.id} className={`min-w-0 rounded-xl border p-4 text-left ${selected===c.id?"border-primary/60 bg-primary/10":"border-border bg-background/60"}`} onClick={()=>setSelected(c.id)}><p className="break-words font-semibold">{c.name}</p><p className="mt-2 text-xs text-muted-foreground">{c.members.length}/16 members · {c.role==="owner"?"Owner":"Member"}</p></button>)}</div>
   {(query.data?.invitations??[]).map(i=><article key={i.id} className="rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="eyebrow">Invitation received</p><h4 className="mt-1 break-words font-semibold">{i.clubName}</h4><p className="mt-1 text-xs text-muted-foreground">From {i.hostNickname} · Expires {new Date(i.expiresAt).toLocaleDateString("en-GB")}</p><div className="mt-3 flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>setJoin({id:i.id,nickname:""})}>Review and join</Button><Button variant="outline" disabled={busy} onClick={()=>void run({action:"decline",invitationId:i.id})}>Decline</Button></div>
   {join?.id===i.id&&<div className="mt-3 space-y-2"><label className="block text-sm">Your club nickname<input className={field} value={join.nickname} maxLength={24} autoComplete="off" onChange={e=>setJoin({...join,nickname:e.target.value})}/></label><p className="text-xs text-muted-foreground">Joining shares this nickname with every admitted member, including future members.</p><div className="flex flex-wrap gap-2"><Button disabled={busy||!validClubNickname(join.nickname)} onClick={()=>void run({action:"accept",invitationId:i.id,nickname:join.nickname.trim()}).then(ok=>{if(ok)setJoin(null);})}>Confirm membership</Button><Button variant="ghost" onClick={()=>setJoin(null)}>Cancel</Button></div></div>}</article>)}
   {club&&<ClubDetail key={club.id} club={club} userId={userId} busy={busy} run={run}/>}
   <div className="game-card space-y-3 p-4"><h3 className="text-xl font-semibold">Create a club</h3><p className="text-xs text-muted-foreground">Up to 16 members. Choose a name and nickname; invite accepted friends after creation.</p><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Club name<input className={field} value={name} maxLength={40} disabled={busy} onChange={e=>setName(e.target.value)}/></label><label className="block text-sm">Your nickname<input className={field} value={nickname} maxLength={24} autoComplete="off" disabled={busy} onChange={e=>setNickname(e.target.value)}/></label></div><Button disabled={busy||!validClubName(name)||!validClubNickname(nickname)} onClick={()=>void create()}>Create private club</Button></div>
  </>}
  </>}
 </div>;
}
function ClubDetail({club,userId,busy,run}:{club:PrivateClub;userId:string;busy:boolean;run:(a:ClubAction)=>Promise<boolean>}){
 const [inviteOpen,setInviteOpen]=useState(false),[page,setPage]=useState(0),[connection,setConnection]=useState(""),[plan,setPlan]=useState(false);
 const [edit,setEdit]=useState<{kind:"rename_self"|"rename_club";value:string}|null>(null);
 const [confirm,setConfirm]=useState<{action:ClubAction;message:string}|null>(null);
 const req=useRef<{key:string;id:string}|null>(null);
 const friends=useQuery({queryKey:["private-club-friends",userId,page],enabled:inviteOpen&&club.role==="owner",gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateSocialAction({data:{action:"list",page}});if(result.error||!result.connections)throw Error("Friends unavailable");return result;
 }});
 const eligible=(friends.data?.connections??[]).filter(c=>c.status==="connected"&&!!c.peerLabel);
 const selected=eligible.find(c=>c.id===connection);
 const me=club.members.find(m=>m.you);
 const rounds=useMemo(()=>draftRoundRobin(club.members.map(m=>m.id)),[club.members]);
 const display=(id:string)=>club.members.find(m=>m.id===id)?.nickname??"Member";
 const revision={clubId:club.id,revision:club.revision};
 const send=async()=>{
  if(!selected)return;
  const key=club.id+":"+selected.id;
  if(req.current?.key!==key)req.current={key,id:crypto.randomUUID()};
  if(await run({action:"invite",...revision,connectionId:selected.id,requestId:req.current.id})){req.current=null;setConnection("");}
 };
 return <section className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5 space-y-4" aria-label="Club dashboard">
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="eyebrow">Members only · {club.role}</p><h3 className="break-words text-2xl font-semibold">{club.name}</h3></div><div className="rounded-xl border border-border px-3 py-2 text-center"><p className="font-display text-2xl tabular-nums">{club.members.length}/16</p><p className="text-xs text-muted-foreground">Members</p></div></div>
  <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:club.members.length/16*100+"%"}}/></div>
  <div className="grid gap-2 sm:grid-cols-2">{club.members.map(m=><div key={m.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"><div className="min-w-0"><p className="break-words font-semibold">{m.nickname}{m.you?" (you)":""}</p><p className="text-xs text-muted-foreground">{m.role}</p></div>{club.role==="owner"&&!m.you&&<Button variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={()=>setConfirm({action:{action:"remove",...revision,memberId:m.id},message:"Remove this member from the club?"})}>Remove</Button>}</div>)}</div>
  {club.role==="owner"&&<div className="space-y-3"><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} aria-expanded={inviteOpen} onClick={()=>setInviteOpen(v=>!v)}>Invite accepted friends</Button><Button variant="outline" onClick={()=>setEdit({kind:"rename_club",value:club.name})}>Rename club</Button></div>
   {inviteOpen&&<div className="rounded-xl border border-border p-3 space-y-3"><p className="text-xs text-muted-foreground">A club invitation is targeted to an accepted friend and expires in seven days. Pending invitations reserve seats.</p><label className="block text-sm">Friend<select className={field} value={connection} disabled={busy||friends.isPending} onChange={e=>setConnection(e.target.value)}><option value="">Choose a friend</option>{eligible.map(c=><option key={c.id} value={c.id}>{c.peerLabel}</option>)}</select></label>{friends.isError&&<Button variant="outline" onClick={()=>void friends.refetch()}>Retry friends</Button>}<div className="flex flex-wrap items-center justify-between gap-2"><Button variant="ghost" disabled={page===0||busy} onClick={()=>{setPage(v=>v-1);setConnection("");}}>Previous</Button><span className="text-xs text-muted-foreground">Friends page {page+1}</span><Button variant="ghost" disabled={!friends.data?.hasMore||busy||page>=1000} onClick={()=>{setPage(v=>v+1);setConnection("");}}>Next</Button></div><Button disabled={busy||!selected||club.members.length+club.pending.length>=16} onClick={()=>void send()}>Send club invitation</Button></div>}
   {club.pending.length>0&&<div className="space-y-2"><p className="text-sm font-semibold">Pending invitations · {club.pending.length}</p>{club.pending.map(i=><div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"><div><p className="text-sm font-semibold">{i.nickname}</p><p className="text-xs text-muted-foreground">Expires {new Date(i.expiresAt).toLocaleDateString("en-GB")}</p></div><Button variant="outline" size="sm" disabled={busy} onClick={()=>void run({action:"revoke",...revision,invitationId:i.id})}>Revoke</Button></div>)}</div>}
  </div>}
  <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setEdit({kind:"rename_self",value:me?.nickname??""})}>Change my nickname</Button><Button variant="ghost" disabled={busy} onClick={()=>setConfirm({action:{action:club.role==="owner"?"archive":"leave",...revision},message:club.role==="owner"?"Archive this private club for everyone? Pending invitations will close.":"Leave this club? You will lose access to its private roster."})}>{club.role==="owner"?"Archive club":"Leave club"}</Button></div>
  {edit&&<div className="space-y-2 rounded-xl border border-border p-3"><label className="block text-sm">{edit.kind==="rename_self"?"Club nickname":"Club name"}<input className={field} maxLength={edit.kind==="rename_self"?24:40} value={edit.value} onChange={e=>setEdit({...edit,value:e.target.value})}/></label><div className="flex gap-2"><Button disabled={busy||!(edit.kind==="rename_self"?validClubNickname(edit.value):validClubName(edit.value))} onClick={()=>void run(edit.kind==="rename_self"?{action:"rename_self",...revision,nickname:edit.value.trim()}:{action:"rename_club",...revision,name:edit.value.trim()}).then(ok=>{if(ok)setEdit(null);})}>Save</Button><Button variant="ghost" onClick={()=>setEdit(null)}>Cancel</Button></div></div>}
  {confirm&&<div className="space-y-2 rounded-xl border border-destructive/40 p-3"><p className="text-sm">{confirm.message}</p><div className="flex gap-2"><Button variant="destructive" disabled={busy} onClick={()=>void run(confirm.action).then(ok=>{if(ok)setConfirm(null);})}>Confirm</Button><Button variant="outline" onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
  <div className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-5 text-primary" aria-hidden/>Friendly league planner</h4><Button variant="outline" aria-expanded={plan} onClick={()=>setPlan(v=>!v)}>{plan?"Hide draft":"Preview fixtures"}</Button></div><p className="mt-2 text-xs text-muted-foreground">Draft round-robin from current members. No live fixture, room, ranking or result is created.</p>
   {plan&&(rounds.length===0?<p className="mt-3 text-sm">At least two members are required.</p>:<div className="mt-4 space-y-3"><p className="text-sm font-semibold">{rounds.length} rounds · {rounds.reduce((n,r)=>n+r.fixtures.length,0)} fixtures</p><div className="grid gap-3 sm:grid-cols-2">{rounds.map(r=><article key={r.round} className="rounded-lg border border-border p-3"><h5 className="mb-2 text-sm font-semibold">Round {r.round}</h5>{r.fixtures.map((f,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-border py-2 text-xs"><span className="break-words">{display(f.home)}</span><span className="text-muted-foreground">vs</span><span className="break-words text-right">{display(f.away)}</span></div>)}{r.bye&&<p className="mt-2 text-xs text-muted-foreground">Bye: {display(r.bye)}</p>}</article>)}</div></div>)}
  </div>
  <a href="#group-race" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">Open secure multiplayer arena</a>
 </section>;
}
