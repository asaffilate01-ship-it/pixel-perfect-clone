import {Trophy} from "lucide-react";
import {projectSeasonKnockout,type SeasonKnockoutFixture} from "@/lib/knockoutResults";

/** Same read-only bracket for active and archived seasons. No room links or
 * manual result submission: actions belong to the authorized fixture list. */
export function KnockoutBracket({players,fixtures,state}:{
 players:readonly {id:string;nickname:string;you:boolean}[];
 fixtures:readonly SeasonKnockoutFixture[];
 state:"draft"|"active"|"complete"|"cancelled";
}){
 const bracket=projectSeasonKnockout(players.map(p=>p.id),fixtures);
 if(!bracket)return <p role="alert" className="text-sm">Bracket unavailable. Refresh the season to retry.</p>;
 const name=(id:string|null)=>{const p=players.find(p=>p.id===id);return p?p.nickname+(p.you?" (you)":""):"Winner to be decided";};
 const champion=state==="complete"?bracket.champion:null;
 return <section aria-label="Knockout bracket" className="rounded-xl border border-border p-3 sm:p-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="flex items-center gap-2 font-semibold"><Trophy className="size-4 text-primary" aria-hidden/>Knockout bracket</h5><span className="text-xs text-muted-foreground">{bracket.settled}/{bracket.total} confirmed matches</span></div>
  {champion&&<p role="status" className="rounded-lg border border-gold/50 bg-gold/10 p-3 font-semibold text-gold break-words">Champion: {name(champion)}</p>}
  {state==="cancelled"&&<p className="text-sm text-muted-foreground">Cancelled. No champion is awarded.</p>}
  <details className="rounded-lg border border-border p-2" open={state==="complete"}>
   <summary className="min-h-11 cursor-pointer rounded px-2 py-3 font-semibold text-sm focus-visible:outline-2 focus-visible:outline-primary">View all rounds and byes</summary>
   <div className="grid gap-3 sm:grid-cols-2">
    {bracket.rounds.map((round,i)=><section key={i} className="space-y-2" aria-label={i===bracket.rounds.length-1?"Final":`Round ${i+1}`}>
     <h6 className="text-sm font-semibold">{i===bracket.rounds.length-1?"Final":`Round ${i+1}`}</h6>
     {round.map(match=><article key={match.id} className="min-w-0 space-y-1 rounded-lg border border-border bg-surface/60 p-3 text-sm">
      {match.status==="bye"?<><p className="font-medium break-words">{name(match.winner)}</p><p className="text-xs text-muted-foreground">Bye · advances without playing</p></>:<>
       <p className="break-words font-medium">{name(match.home)}</p><p className="text-xs text-muted-foreground">vs</p><p className="break-words font-medium">{name(match.away)}</p>
       <p className="text-xs text-muted-foreground">{match.status==="settled"?`${name(match.winner)} won · confirmed`:state==="cancelled"?"Not completed":match.status==="ready"?"Pairing ready":"Waiting for earlier winners"}</p></>}
     </article>)}
    </section>)}
   </div>
  </details>
  <p className="text-xs text-muted-foreground">Seeds follow the original club roster, not skill ranking. Only confirmed server results advance winners; byes earn no points.</p>
 </section>;
}
