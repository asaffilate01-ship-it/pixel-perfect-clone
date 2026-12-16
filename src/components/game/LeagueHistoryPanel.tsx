import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Archive,ChevronLeft,ChevronRight,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {privateLeagueAction} from "@/lib/privateLeagues.functions";
import {leagueHistoryPageSchema,leagueStandings,seasonFormatLabel,type LeagueHistoryDetail} from "@/lib/privateLeagues";
import {KnockoutBracket} from "@/components/game/KnockoutBracket";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";

export function LeagueHistoryPanel({clubId,userId}:{clubId:string;userId:string}){
 const [open,setOpen]=useState(false);
 return <section className="rounded-xl border border-border p-3 sm:p-4 space-y-3" aria-label="Private season archive">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h5 className="flex items-center gap-2 font-semibold"><Archive className="size-4 text-primary" aria-hidden/>Season archive</h5><p className="mt-1 text-xs text-muted-foreground">Completed and cancelled seasons from your original membership.</p></div><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Close archive":"Browse seasons"}</Button></div>
  {open&&<ArchiveSession key={userId+":"+clubId} clubId={clubId} userId={userId}/>}
 </section>;
}
function ArchiveSession({clubId,userId}:{clubId:string;userId:string}){
 const [cursors,setCursors]=useState<(string|null)[]>([null]);
 const [selected,setSelected]=useState<string|null>(null);
 const before=cursors.at(-1)??null;
 const page=useQuery({queryKey:["private-league-history",userId,clubId,before],gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateLeagueAction({data:{action:"history",clubId,...(before?{beforeSeasonId:before}:{})}});
  if(result.error)throw Error("Archive unavailable");
  const parsed=leagueHistoryPageSchema.safeParse({history:result.history,nextCursor:result.nextCursor});
  if(!parsed.success)throw Error("Archive unavailable");return parsed.data;
 }});
 const visible=!page.isError&&!!page.data?.history.some(s=>s.id===selected);
 const detail=useQuery({queryKey:["private-league-history-detail",userId,clubId,selected],enabled:visible&&!!selected,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  if(!selected)throw Error("No season selected");
  const result=await privateLeagueAction({data:{action:"read_history",clubId,seasonId:selected}});
  if(result.error||!result.historyDetail||result.historyDetail.id!==selected)throw Error("Archive unavailable");
  return result.historyDetail;
 }});
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:!!page.data?.history.length});
 const sportName=(id:string)=>sports.data?.find(s=>s.id===id)?.name??"Selected sport";
 const go=(cursor:string)=>{setSelected(null);setCursors(old=>[...old,cursor]);};
 return <div className="space-y-3">
  <p className="text-xs text-muted-foreground">Read-only archive. Only your original club membership can access these records. Historical room links, invitations and account identities are not included.</p>
  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Page {cursors.length}</span><Button variant="outline" disabled={page.isFetching} onClick={()=>{setSelected(null);setCursors([null]);void page.refetch();}}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
  {page.isPending?<p role="status" className="text-sm">Loading archived seasons…</p>:page.isError?<p role="alert" className="text-sm">Archive unavailable. Refresh or return to the first page.</p>:page.data.history.length===0?<p className="text-sm text-muted-foreground">No more closed seasons for this membership.</p>:<div className="grid gap-2 sm:grid-cols-2">
   {page.data.history.map(s=><button type="button" key={s.id} aria-pressed={selected===s.id} onClick={()=>setSelected(s.id===selected?null:s.id)} className="min-w-0 rounded-xl border border-border p-3 text-left aria-pressed:border-primary aria-pressed:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary">
    <div className="flex flex-wrap justify-between gap-1"><strong className="text-sm">{seasonFormatLabel(s.format)}</strong><span className="text-xs capitalize">{s.state}</span></div>
    <p className="mt-1 break-words text-xs text-muted-foreground">{sportName(s.sportId)} · {new Date(s.createdAt).toLocaleDateString("en-GB",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"})} UTC</p>
    <p className="mt-2 text-xs">{s.players} players · {s.settled}/{s.format==="knockout"?s.players-1:s.fixtures} confirmed</p>
   </button>)}
  </div>}
  <div className="flex flex-wrap justify-between gap-2"><Button variant="outline" disabled={cursors.length<=1||page.isFetching} onClick={()=>{setSelected(null);setCursors(old=>old.slice(0,-1));}}><ChevronLeft className="size-4" aria-hidden/>Newer</Button><Button variant="outline" disabled={!page.data?.nextCursor||page.isFetching||page.isError} onClick={()=>{if(page.data?.nextCursor)go(page.data.nextCursor);}}>Older<ChevronRight className="size-4" aria-hidden/></Button></div>
  {visible&&selected&&(detail.isPending?<p role="status" className="text-sm">Opening season…</p>:detail.isError?<p role="alert" className="text-sm">Season unavailable. Select it again or refresh the archive.</p>:detail.data&&<ArchiveDetail key={detail.data.id} season={detail.data} sport={sportName(detail.data.sportId)}/>)}
 </div>;
}
function ArchiveDetail({season,sport}:{season:LeagueHistoryDetail;sport:string}){
 const [round,setRound]=useState(1),[mine,setMine]=useState(true);
 const me=season.players.find(p=>p.you)?.id;
 const standings=leagueStandings(season);
 const rounds=Math.max(0,...season.fixtures.map(f=>f.round));
 const selectedRound=Math.min(Math.max(round,1),Math.max(rounds,1));
 const fixtures=season.fixtures.filter(f=>f.round===selectedRound&&(!mine||f.home===me||f.away===me));
 const name=(id:string)=>season.players.find(p=>p.id===id)?.nickname??"Player";
 return <section className="rounded-xl border border-primary/40 p-3 sm:p-4 space-y-3" aria-label="Archived season detail">
  <div><h5 className="font-semibold">{season.format==="knockout"?"Archived knockout":"Archived standings"} · {season.state}</h5><p className="text-xs text-muted-foreground">{sport} · {DIFFICULTIES.find(d=>d.level===season.difficulty)?.label??"Selected difficulty"} · {season.fixtures.filter(f=>f.outcome).length}/{season.format==="knockout"?season.players.length-1:season.fixtures.length} confirmed matches</p></div>
  {season.state==="cancelled"&&<p className="text-xs text-muted-foreground">This season was cancelled. Only previously confirmed results count; no overall winner is awarded here.</p>}
  {season.format==="knockout"? (rounds>0?<KnockoutBracket players={season.players} fixtures={season.fixtures} state={season.state}/>:<p className="text-sm text-muted-foreground">This draft closed before any fixtures were created.</p>):<div className="overflow-x-auto"><table className="w-full text-left text-xs sm:text-sm"><thead><tr><th className="p-2">Player</th><th className="p-2 text-right">P</th><th className="p-2 text-right">W</th><th className="p-2 text-right">Pts</th></tr></thead><tbody>{standings.map(p=><tr key={p.id} className="border-t border-border"><th scope="row" className="p-2 break-words font-medium">{p.nickname}{p.id===me?" (you)":""}</th><td className="p-2 text-right tabular-nums">{p.played}</td><td className="p-2 text-right tabular-nums">{p.wins}</td><td className="p-2 text-right tabular-nums font-semibold">{p.points}</td></tr>)}</tbody></table></div>}
  {rounds>0&&<><div className="flex flex-wrap items-center gap-3"><label className="text-xs">Round <select className="min-h-11 rounded-lg border border-border bg-background px-2" value={selectedRound} onChange={e=>setRound(Number(e.target.value))}>{Array.from({length:rounds},(_,i)=><option key={i} value={i+1}>Round {i+1}</option>)}</select></label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/>My fixtures</label></div>
   {fixtures.length===0?<p className="text-xs text-muted-foreground">No matching fixture in this round.</p>:fixtures.map(f=><div key={f.id} className="rounded-lg border border-border p-3"><div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 text-sm"><strong className="break-words">{name(f.home)}</strong><span>vs</span><strong className="break-words text-right">{name(f.away)}</strong></div><p className="mt-1 text-xs text-muted-foreground">{f.outcome?name(f.outcome==="home"?f.home:f.away)+" won · confirmed":"No confirmed result"}</p></div>)}
  </>}
  <p className="text-xs text-muted-foreground">{season.format==="knockout"?"Only the confirmed final winner becomes champion.":"Three points for a confirmed win. Tied players retain equal points."} Archived records cannot be changed from this view.</p>
 </section>;
}
