import {Check,RefreshCw,Users} from "lucide-react";
import {Button} from "@/components/ui/button";
import {canGroupRematch,canOpenGroupRematch,groupRematchCount,type GroupRoom,type GroupAction} from "@/lib/groupRace";
export function GroupRematchPanel({room,disabled,open,onOpen,submit}:{room:GroupRoom;disabled:boolean;open:boolean;onOpen:()=>void;submit:(action:GroupAction)=>Promise<boolean>}){
 if(!canGroupRematch(room))return null;
 const count=groupRematchCount(room),mine=room.rematchVotes[room.seat-1]===true;
 return <section className="rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5" aria-label="Group rematch">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Run it back</p><h4 className="flex items-center gap-2 text-xl font-semibold"><Users className="size-5 text-primary" aria-hidden/>Play again together</h4></div><Button variant="outline" aria-expanded={open} onClick={onOpen}>{open?"Hide rematch":room.rematchId?"Open rematch options":"Rematch options"}</Button></div>
  {open&&<div className="mt-4 space-y-3">
   <p className="text-sm text-muted-foreground">All original players must accept. The host opens a new lobby, then everyone marks ready again. Your previous match stays recorded.</p>
   {room.mode==="daily-grid"&&<p className="text-xs text-muted-foreground">The server selects the latest eligible public Daily 9 at start; it may be the same puzzle. Friendly unranked play only.</p>}
   <div className="flex items-center justify-between text-sm font-semibold"><span>Rematch consent</span><span>{count}/{room.capacity}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary motion-safe:transition-all" style={{width:(count/room.capacity*100)+"%"}}/></div>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{room.rematchVotes.map((accepted,i)=><div key={i} className={`rounded-lg border p-2 ${accepted?"border-primary/40 bg-primary/10":"border-border"}`}><p className="text-xs font-semibold">{room.seat===i+1?"You":i===0?"Host":"Player "+(i+1)}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">{accepted&&<Check className="size-3 text-primary" aria-hidden/>}{accepted?"Accepted":"Not accepted"}</p></div>)}</div>
   {room.rematchId?<><p role="status" className="text-sm font-semibold">Everyone agreed. Your new private lobby is ready.</p><Button className="min-h-12 w-full sm:w-auto" disabled={disabled} onClick={()=>void submit({action:"read",roomId:room.rematchId!})}>Open rematch lobby</Button></>:<div className="flex flex-wrap gap-2"><Button className="min-h-11" variant={mine?"outline":"default"} disabled={disabled} onClick={()=>void submit({action:"rematch_vote",roomId:room.id,revision:room.revision,ready:!mine})}>{mine?"Withdraw consent":"Accept rematch"}</Button>{room.seat===1&&<Button className="min-h-11" disabled={disabled||!canOpenGroupRematch(room)} onClick={()=>void submit({action:"open_rematch",roomId:room.id,revision:room.revision})}>Create rematch lobby</Button>}<Button variant="ghost" size="sm" disabled={disabled} onClick={()=>void submit({action:"read",roomId:room.id})}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>}
   {!room.rematchId&&<p className="text-xs text-muted-foreground">Consent is revocable until the new lobby is created. The new lobby keeps the same roster; leaving it cancels the rematch. Race starting seats rotate.</p>}
  </div>}
 </section>;
}
