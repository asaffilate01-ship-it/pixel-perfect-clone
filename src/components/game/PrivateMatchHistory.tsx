import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {History,RefreshCw,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {privateTacticalAction} from "@/lib/tacticalRooms.functions";
import {PRIVATE_GAME_NAMES,tacticalMode,tacticalHistorySummary,type TacticalHistoryEntry} from "@/lib/tacticalRooms";
import {fetchSports} from "@/lib/fanzeno";
export function PrivateMatchHistory(){
 const {user}=useAuth();
 return user?<MatchHistory key={user.id} userId={user.id}/>:null;
}
function MatchHistory({userId}:{userId:string}){
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<"all"|TacticalHistoryEntry["mode"]>("all");
 const [result,setResult]=useState<"all"|TacticalHistoryEntry["outcome"]>("all");
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:open});
 const history=useQuery({queryKey:["private-tactical-history",userId],gcTime:0,staleTime:0,enabled:open,queryFn:async()=>{
  const response=await privateTacticalAction({data:{action:"history"}});
  if(response.error||!response.history)throw new Error("Match history unavailable");
  return response.history;
 }});
 const entries=history.data??[];
 const shown=entries.filter(e=>(mode==="all"||e.mode===mode)&&(result==="all"||e.outcome===result));
 const summary=tacticalHistorySummary(shown);
 return <section className="game-card p-4 sm:p-5" aria-label="Private match history">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="eyebrow">Your results</p><h3 className="flex items-center gap-2 text-xl"><History className="size-5 text-primary" aria-hidden/>Private match history</h3></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide results":"View history"}</Button></div>
  <p className="mt-2 text-xs text-muted-foreground">Up to 50 completed private arena matches from the last 30 days. Unranked results only; no personal details about opponents.</p>
  {open&&<div className="mt-4 space-y-3">{history.isPending?<p role="status" className="text-sm">Loading your results…</p>:history.isError?<div role="alert" className="rounded-xl border border-border p-3 text-sm">Your results could not be confirmed. <Button variant="outline" onClick={()=>void history.refetch()}>Retry</Button></div>:<>
  <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Game<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="all">All games</option>{tacticalMode.options.map(mode=><option key={mode} value={mode}>{PRIVATE_GAME_NAMES[mode]}</option>)}</select></label><label className="text-sm">Outcome<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={result} onChange={e=>setResult(e.target.value as typeof result)}><option value="all">All results</option><option value="win">Wins</option><option value="loss">Losses</option><option value="draw">Draws</option></select></label></div>
  <dl className="grid grid-cols-3 gap-2 text-center">{[["Wins",summary.wins],["Losses",summary.losses],["Draws",summary.draws]].map(([label,value])=><div key={label} className="rounded-xl border border-border bg-surface p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-display text-2xl tabular-nums">{value}</dd></div>)}</dl>
  <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Showing {shown.length} of {entries.length} recent results</span><Button variant="ghost" disabled={history.isFetching} onClick={()=>void history.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
  {shown.length===0?<p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No matching completed matches in this recent history.</p>:<div className="grid gap-2 lg:grid-cols-2">{shown.map(entry=><article key={entry.id} className="rounded-xl border border-border bg-background/60 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h4 className="font-semibold">{PRIVATE_GAME_NAMES[entry.mode]}</h4><p className="text-xs text-muted-foreground">{sports.data?.find(s=>s.id===entry.sportId)?.name??"Sport unavailable"} · Level {entry.difficulty}</p></div><span className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-bold ${entry.outcome==="win"?"border-primary/40 text-primary":entry.outcome==="loss"?"border-border text-muted-foreground":"border-gold/40 text-gold"}`}>{entry.outcome==="win"&&<Trophy className="size-3.5" aria-hidden/>}{entry.outcome==="win"?"Win":entry.outcome==="loss"?"Loss":"Draw"}</span></div><p className="mt-2 text-xs text-muted-foreground">{entry.reason.replaceAll("_"," ")} · {entry.turns} completed turns</p><time className="text-xs text-muted-foreground" dateTime={entry.finishedAt}>{new Date(entry.finishedAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</time></article>)}</div>}
  </>}</div>}
 </section>;
}
