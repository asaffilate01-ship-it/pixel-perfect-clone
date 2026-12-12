import {useMemo,useState} from "react";
import {CalendarDays,GitBranch,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {planLeague,planKnockout,type LeagueFormat} from "@/lib/competitionPlan";
import type {PrivateClub} from "@/lib/privateClubs";

type Format=LeagueFormat|"knockout";
const formats=[{id:"single",label:"Single league",description:"One meeting per pair"},{id:"double",label:"Home & away",description:"Two meetings per pair"},{id:"knockout",label:"Knockout",description:"Single elimination"}] as const;

export function ClubCompetitionPlanner({members}:{members:PrivateClub["members"]}){
 const [open,setOpen]=useState(false),[format,setFormat]=useState<Format>("single"),[selectedRound,setSelectedRound]=useState(1);
 const roster=useMemo(()=>members.map(m=>m.id),[members]);
 const league=useMemo(()=>format==="knockout"?null:planLeague(roster,format),[roster,format]);
 const knockout=useMemo(()=>format==="knockout"?planKnockout(roster):null,[roster,format]);
 const roundCount=league?.rounds.length??knockout?.rounds??0;
 const round=Math.min(Math.max(selectedRound,1),Math.max(roundCount,1));
 const fixtures=league?.rounds[round-1];
 const total=league?league.rounds.reduce((n,r)=>n+r.fixtures.length,0):knockout?roster.length-1:0;
 const name=(id:string|null)=>{
  if(id===null)return "Bye";
  const i=members.findIndex(m=>m.id===id);
  const m=members[i];return m?m.nickname+" · "+(i+1):"Member unavailable";
 };
 return <section className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5" aria-label="Friendly competition planner">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Competition workshop</p><h4 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays className="size-5 text-primary" aria-hidden/>Plan a competition</h4><p className="mt-1 text-xs text-muted-foreground">Draft fixtures from your current club roster.</p></div><Button variant="outline" className="min-h-11" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide planner":"Open planner"}</Button></div>
  {open&&<div className="mt-4 space-y-4">
   <p className="text-xs text-muted-foreground">Preview only. Nothing is scheduled, published or scored. Membership changes recalculate this draft.</p>
   <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Competition format">{formats.map(f=><button key={f.id} type="button" aria-pressed={format===f.id} onClick={()=>{setFormat(f.id);setSelectedRound(1);}} className={`min-h-16 rounded-xl border p-3 text-left ${format===f.id?"border-primary/60 bg-primary/10":"border-border bg-surface/60"}`}><p className="font-semibold text-sm">{f.label}</p><p className="mt-1 text-xs text-muted-foreground">{f.description}</p></button>)}</div>
   {roundCount===0?<p className="rounded-xl border border-dashed border-border p-3 text-sm">At least two distinct members are required.</p>:<>
    <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">Players</p><p className="font-display text-2xl tabular-nums">{members.length}</p></div><div className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">Rounds</p><p className="font-display text-2xl tabular-nums">{roundCount}</p></div><div className="rounded-xl border border-border p-3"><p className="text-xs text-muted-foreground">Matches</p><p className="font-display text-2xl tabular-nums">{total}</p></div></div>
    <label className="block text-sm font-medium">Preview round<select className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base" value={round} onChange={e=>setSelectedRound(Number(e.target.value))}>{Array.from({length:roundCount},(_,i)=><option value={i+1} key={i}>Round {i+1}{knockout&&i+1===roundCount?" · Final":""}</option>)}</select></label>
    {fixtures?<div className="space-y-2">{fixtures.fixtures.map(f=><Fixture key={f.id} home={name(f.home)} away={name(f.away)}/>)}{fixtures.bye&&<p className="rounded-lg border border-dashed border-border p-3 text-sm">Bye this round: {name(fixtures.bye)}</p>}</div>:knockout&&round===1?<div className="space-y-2">{knockout.firstRound.map(f=>f.bye!==null?<div key={f.id} className="rounded-xl border border-border p-3 text-sm"><p className="font-semibold">{name(f.bye)}</p><p className="text-xs text-muted-foreground">Draft bye to next round</p></div>:<Fixture key={f.id} home={name(f.home)} away={name(f.away)}/>)}</div>:knockout?<div className="space-y-2">{Array.from({length:knockout.size/2**round},(_,i)=><Fixture key={i} home={`Winner of R${round-1} match ${2*i+1}`} away={`Winner of R${round-1} match ${2*i+2}`}/>)}</div>:null}
    {knockout?<div className="flex items-start gap-2 text-xs text-muted-foreground"><GitBranch className="size-4 shrink-0 text-primary" aria-hidden/>Seed order follows the current roster, not skill ranking. Byes and later pairings are provisional; no match winner is assigned.</div>:<div className="flex items-start gap-2 text-xs text-muted-foreground"><Trophy className="size-4 shrink-0 text-primary" aria-hidden/>Planned friendly scoring: win 3, draw 1, loss 0. Standings require a future trusted match-result service.</div>}
   </>}
  </div>}
 </section>;
}
function Fixture({home,away}:{home:string;away:string}){
 return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-border bg-surface/60 p-3 text-sm"><span className="break-words font-medium">{home}</span><span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">vs</span><span className="break-words text-right font-medium">{away}</span></div>;
}
