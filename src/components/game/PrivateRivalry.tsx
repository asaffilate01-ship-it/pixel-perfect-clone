import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Swords,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {privateTacticalAction} from "@/lib/tacticalRooms.functions";
import {useAuth} from "@/hooks/useAuth";

export function PrivateRivalry({roomId,revision}:{roomId:string;revision:number}){
 const {user}=useAuth();
 const [open,setOpen]=useState(false);
 const query=useQuery({
  queryKey:["private-rivalry",user?.id,roomId,revision],
  enabled:open&&!!user,gcTime:0,staleTime:0,retry:1,
  queryFn:async()=>{
   const response=await privateTacticalAction({data:{action:"rivalry",roomId}});
   if(response.error||!response.rivalry)throw new Error("Rivalry unavailable");
   return response.rivalry;
  }
 });
 const summary=query.data;
 return <section className="mt-4 rounded-xl border border-border bg-background/60 p-3" aria-label="Private head-to-head results">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="flex items-center gap-2 text-sm font-semibold"><Swords className="size-4 text-primary" aria-hidden/>Head-to-head</h4><Button type="button" size="sm" variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide rivalry":"View rivalry"}</Button></div>
  {open&&<div className="mt-3 space-y-3"><p className="text-xs text-muted-foreground">Up to 50 completed unranked matches with this opponent in the previous 30 days, across private arena games.</p>{query.isPending?<p role="status" className="text-sm">Checking your results…</p>:query.isError?<div role="alert" className="text-sm">Results unavailable. <Button variant="outline" size="sm" onClick={()=>void query.refetch()}>Retry</Button></div>:summary?<><div className="grid grid-cols-3 gap-2 text-center">{[["You won",summary.wins],["Draws",summary.draws],["Opponent won",summary.losses]].map(([label,total])=><div className="rounded-lg border border-border p-2" key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums">{total}</p></div>)}</div><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{summary.matches} completed {summary.matches===1?"match":"matches"}. No ranked points.</p><Button variant="ghost" size="sm" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div></>:null}</div>}
 </section>;
}
