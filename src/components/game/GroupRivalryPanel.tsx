import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {RefreshCw,Swords,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/hooks/useAuth";
import {privateGroupAction} from "@/lib/groupRace.functions";
const colors=["#e45353","#36a36c","#d6a51d","#4290dc"];
const names=["Red","Green","Gold","Blue"];
export function GroupRivalryPanel({roomId}:{roomId:string}){
 const {user}=useAuth();
 const [open,setOpen]=useState(false);
 const query=useQuery({queryKey:["private-group-rivalry",user?.id,roomId],enabled:open&&!!user,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateGroupAction({data:{action:"rivalry",roomId}});
  if(result.error||!result.rivalry)throw Error(result.error??"Rivalry unavailable");
  return result.rivalry;
 }});
 const rivalry=query.data;
 return <section className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5" aria-label="Private group rivalry">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Your group</p><h4 className="flex items-center gap-2 text-xl font-semibold"><Swords className="size-5 text-primary" aria-hidden/>Rivalry record</h4></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide rivalry":"View rivalry"}</Button></div>
  {open&&<div className="mt-4 space-y-3">
   <p className="text-xs text-muted-foreground">Up to 50 completed matches with exactly the same players in the previous 30 days. Wins and forfeits follow players even when seat order changes. No public profiles or opponent identifiers.</p>
   {query.isPending?<p role="status" className="text-sm">Loading group record…</p>:query.isError?<div role="alert" className="text-sm">Group record unavailable. <Button size="sm" variant="outline" onClick={()=>void query.refetch()}>Retry</Button></div>:rivalry?<><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">Completed matches</p><p className="font-display text-2xl tabular-nums">{rivalry.matches}</p></div><div className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">Group draws</p><p className="font-display text-2xl tabular-nums">{rivalry.draws}</p></div></div>
   <div className="space-y-2">{rivalry.seats.map(s=><div key={s.seat} className={`rounded-xl border p-3 ${s.seat===rivalry.yourSeat?"border-primary/50 bg-primary/5":"border-border"}`}><div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><span className="size-3 rounded-full" style={{background:colors[s.seat-1]}} aria-hidden/>{s.seat===rivalry.yourSeat?"You":"Player "+s.seat} · {names[s.seat-1]}</p><p className="flex items-center gap-1 text-sm font-semibold"><Trophy className="size-3.5 text-gold" aria-hidden/>{s.wins} wins</p></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full motion-safe:transition-all" style={{width:(rivalry.matches?s.wins/rivalry.matches*100:0)+"%",background:colors[s.seat-1]}}/></div><p className="mt-1 text-xs text-muted-foreground">{s.forfeits} forfeits</p></div>)}</div>
   <Button size="sm" variant="ghost" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh record</Button></>:null}
  </div>}
 </section>;
}
