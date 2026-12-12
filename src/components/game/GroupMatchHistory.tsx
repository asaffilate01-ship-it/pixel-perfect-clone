import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {History,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {GroupRivalryPanel} from "@/components/game/GroupRivalryPanel";
import {useAuth} from "@/hooks/useAuth";
import {fetchSports} from "@/lib/fanzeno";
import {privateGroupAction} from "@/lib/groupRace.functions";
import {GROUP_NAMES,groupMode,groupHistorySummary,type GroupMode} from "@/lib/groupRace";
export function GroupMatchHistory(){
 const {user}=useAuth();return user?<HistorySession key={user.id} userId={user.id}/>:null;
}
function HistorySession({userId}:{userId:string}){
 const [selectedRoom,setSelectedRoom]=useState<string|null>(null);
 const [open,setOpen]=useState(false),[mode,setMode]=useState<"all"|GroupMode>("all"),[outcome,setOutcome]=useState<"all"|"win"|"loss"|"draw">("all");
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:open});
 const history=useQuery({queryKey:["private-group-history",userId],enabled:open,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateGroupAction({data:{action:"history"}});if(result.error||!result.history)throw Error("Group history unavailable");return result.history;
 }});
 const shown=(history.data??[]).filter(r=>(mode==="all"||r.mode===mode)&&(outcome==="all"||r.outcome===outcome));
 const stats=groupHistorySummary(shown);
 return <section className="game-card p-4 sm:p-5" aria-label="Private group history"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="eyebrow">Your group results</p><h3 className="flex items-center gap-2 text-xl font-semibold"><History className="size-5 text-primary" aria-hidden/>Match history</h3></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide history":"View history"}</Button></div><p className="mt-2 text-xs text-muted-foreground">Up to 50 completed private group matches in the last 30 days. Unranked; cancelled and unresolved races excluded.</p>
 {open&&<div className="mt-4 space-y-3">{history.isPending?<p role="status" className="text-sm">Loading results…</p>:history.isError?<div role="alert" className="text-sm">Group history could not be confirmed. <Button variant="outline" onClick={()=>void history.refetch()}>Retry</Button></div>:<>
 <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Game<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="all">All games</option>{groupMode.options.map(m=><option key={m} value={m}>{GROUP_NAMES[m]}</option>)}</select></label><label className="text-sm">Result<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={outcome} onChange={e=>setOutcome(e.target.value as typeof outcome)}><option value="all">All results</option><option value="win">Wins</option><option value="loss">Losses</option><option value="draw">Draws</option></select></label></div>
 <dl className="grid grid-cols-3 gap-2 text-center">{[["Wins",stats.wins],["Losses",stats.losses],["Draws",stats.draws]].map(([label,value])=><div key={label} className="rounded-xl border border-border bg-surface p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-display text-2xl tabular-nums">{value}</dd></div>)}</dl>
 <div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">{shown.length} of {history.data?.length??0} recent matches</p><Button variant="ghost" disabled={history.isFetching} onClick={()=>void history.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
 {shown.length===0?<p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">No matching completed group results.</p>:<div className="grid gap-2 sm:grid-cols-2">{shown.map(r=><article key={r.id} className="rounded-xl border border-border p-3"><div className="flex items-start justify-between gap-2"><h4 className="font-semibold">{GROUP_NAMES[r.mode]}</h4><span className={`rounded-full border px-2 py-1 text-xs font-semibold ${r.outcome==="win"?"border-primary text-primary":"border-border text-muted-foreground"}`}>{r.outcome==="win"?"Win":r.outcome==="loss"?"Loss":"Draw"}</span></div><p className="mt-1 text-xs text-muted-foreground">{sports.data?.find(s=>s.id===r.sportId)?.name??"Sport unavailable"} · {r.capacity} players{r.score!==null?" · "+r.score+"/9":""}</p><p className="mt-1 text-xs text-muted-foreground">{r.reason.replaceAll("_"," ")} · <time dateTime={r.finishedAt}>{new Date(r.finishedAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</time></p><Button variant="ghost" size="sm" className="mt-2 min-h-11" aria-pressed={selectedRoom===r.id} onClick={()=>setSelectedRoom(old=>old===r.id?null:r.id)}>{selectedRoom===r.id?"Hide group record":"Group record"}</Button></article>)}</div>}
 {selectedRoom&&shown.some(r=>r.id===selectedRoom)&&<GroupRivalryPanel key={selectedRoom} roomId={selectedRoom}/>}
 </>}</div>}
 </section>;
}
