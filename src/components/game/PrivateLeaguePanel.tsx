import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {CalendarDays,RefreshCw,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {fetchSports,DIFFICULTIES} from "@/lib/fanzeno";
import {groupRoomHash} from "@/lib/friendChallengePolicy";
import {leagueStandings,canReplaceFixture,canOpenReplacement,seasonFormatLabel,type SeasonFormat,type LeagueAction,type LeagueSeason} from "@/lib/privateLeagues";
import {privateLeagueAction,privateLeagueAvailability} from "@/lib/privateLeagues.functions";
import type {PrivateClub} from "@/lib/privateClubs";
import {ConnectResultPanel} from "@/components/game/ConnectResultPanel";
import {KnockoutBracket} from "@/components/game/KnockoutBracket";
import {LeagueHistoryPanel} from "@/components/game/LeagueHistoryPanel";

const field="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
export function PrivateLeaguePanel({club,userId}:{club:PrivateClub;userId:string}){
 const availability=useQuery({queryKey:["private-league-availability"],queryFn:()=>privateLeagueAvailability(),staleTime:60000});
 return <section className="rounded-2xl border border-border bg-background/60 p-4 sm:p-5 space-y-4" aria-label="Club league seasons">
  <div className="flex items-start gap-3"><CalendarDays className="size-6 shrink-0 text-primary" aria-hidden/><div><p className="eyebrow">Friendly seasons</p><h4 className="text-xl font-semibold">Club competitions</h4><p className="mt-1 text-sm text-muted-foreground">Consented rosters, friendly Snakes &amp; Ladders fixtures and server-confirmed results. No global rating or prizes.</p></div></div>
  {availability.isPending?<p role="status" className="text-sm">Checking league availability…</p>:availability.isError?<div role="alert" className="text-sm">Availability could not be confirmed. <Button variant="outline" onClick={()=>void availability.refetch()}>Retry</Button></div>:!availability.data?.enabled?<p className="text-sm text-muted-foreground">Season service awaits backend activation. You can still preview fixtures in the competition planner below.</p>:<LeagueSession key={userId+":"+club.id} club={club} userId={userId} knockoutEnabled={availability.data.knockoutEnabled}/>}
 </section>;
}
function LeagueSession({club,userId,knockoutEnabled}:{club:PrivateClub;userId:string;knockoutEnabled:boolean}){
 const [format,setFormat]=useState<SeasonFormat>("single"),[sport,setSport]=useState(""),[difficulty,setDifficulty]=useState(2);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[confirm,setConfirm]=useState<LeagueAction|null>(null);
 const [round,setRound]=useState(1),[mine,setMine]=useState(true);
 const gate=useRef(false),request=useRef<{key:string;id:string}|null>(null),client=useQueryClient();
 const key=["private-league",userId,club.id];
 const query=useQuery({queryKey:key,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const result=await privateLeagueAction({data:{action:"read",clubId:club.id}});
  if(result.error||result.season===undefined)throw Error("League unavailable");return result.season;
 }});
 const season=query.data;
 const canCreate=club.role==="owner"&&!query.isPending&&!query.isError&&(!season||season.state==="complete"||season.state==="cancelled");
 const sports=useQuery({queryKey:["sports"],queryFn:fetchSports,enabled:canCreate||!!season});
 const enabledSports=(sports.data??[]).filter(s=>s.enabled);
 const selected=enabledSports.find(s=>s.id===sport)?.id??enabledSports[0]?.id??"";
 const run=async(action:LeagueAction)=>{
  if(gate.current)return false;
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{
   await client.cancelQueries({queryKey:key,exact:true});
   const result=await privateLeagueAction({data:action});
   if(result.error||!result.season){setError(result.error??"No confirmed result. Refresh before retrying.");return false;}
   client.setQueryData(key,result.season);
   void client.invalidateQueries({queryKey:["private-league-history",userId,club.id]});
   setNotice(result.duplicate?"Existing action recovered.":"Season updated.");
   return true;
  }catch{setError("Connection interrupted. Refresh before retrying.");return false;}
  finally{gate.current=false;setBusy(false);}
 };
 const create=async()=>{
  if(!selected||club.members.length<2||(format==="knockout"&&!knockoutEnabled))return;
  const setup=JSON.stringify([format,selected,difficulty]);
  if(request.current?.key!==setup)request.current={key:setup,id:crypto.randomUUID()};
  if(await run({action:"create",clubId:club.id,requestId:request.current.id,format,sportId:selected,difficulty})){request.current=null;setRound(1);}
 };
 const revision=season?{clubId:club.id,seasonId:season.id,revision:season.revision}:null;
 const me=season?.players.find(p=>p.you);
 const active=season?.state==="active"&&season.rosterCurrent;
 const rounds=season?.fixtures.reduce((n,f)=>Math.max(n,f.round),0)??0;
 const shownRound=Math.min(round,Math.max(1,rounds));
 const fixtures=season?.fixtures.filter(f=>f.round===shownRound&&(!mine||f.home===me?.id||f.away===me?.id))??[];
 const nextFixture=active?season?.fixtures.find(f=>!f.outcome&&(f.home===me?.id||f.away===me?.id)):undefined;
 const name=(id:string)=>season?.players.find(p=>p.id===id)?.nickname??"Player";
 return <div className="space-y-4">
  <div className="flex items-center justify-between gap-2"><h5 className="font-semibold">Your latest season</h5><Button variant="outline" disabled={busy||query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4" aria-hidden/>Refresh</Button></div>
  {error&&<p role="alert" className="rounded-xl border border-destructive/40 p-3 text-sm">{error}</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {query.isPending?<p role="status" className="text-sm">Loading season…</p>:query.isError?<p role="alert" className="text-sm">Season unavailable. Refresh before making changes.</p>:!season?<p className="text-sm text-muted-foreground">No season for your membership yet.</p>:revision&&<>
   <div className="rounded-xl border border-border p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><strong>{seasonFormatLabel(season.format)}</strong><span className="text-sm capitalize">{season.state}</span></div><p className="text-sm text-muted-foreground">{sports.data?.find(s=>s.id===season.sportId)?.name??"Selected sport"} · {DIFFICULTIES.find(d=>d.level===season.difficulty)?.label??"Selected difficulty"}</p><p className="text-sm">{season.players.filter(p=>p.consented).length}/{season.players.length} players consented · {season.fixtures.filter(f=>f.outcome).length}/{season.format==="knockout"?season.players.length-1:season.fixtures.length} matches settled</p></div>
   {!season.rosterCurrent&&<p role="alert" className="rounded-xl border border-border p-3 text-sm">The original roster has changed. New fixtures and settlement are paused; cancel this season before starting another.</p>}
   {season.state==="draft"&&<div className="space-y-2">
    <p className="text-sm text-muted-foreground">Joining this friendly season shares your existing club nickname and match results with the original enrolled members. Each player must explicitly accept before the owner can activate it.</p>
    <div className="grid gap-2 sm:grid-cols-2">{season.players.map(p=><div key={p.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"><span className="break-words">{p.nickname}{p.you?" (you)":""}</span><span className="text-xs text-muted-foreground">{p.consented?"Accepted":"Awaiting consent"}</span></div>)}</div>
    <div className="flex flex-wrap gap-2"><Button disabled={busy||!season.rosterCurrent} onClick={()=>void run({action:"consent",...revision,consented:!me?.consented})}>{me?.consented?"Revoke my consent":"Accept season roster"}</Button>{season.owner&&<Button variant="outline" disabled={busy||!season.rosterCurrent||season.players.some(p=>!p.consented)} onClick={()=>void run({action:"activate",...revision})}>Activate season</Button>}</div>
   </div>}
   {rounds>0&&<>
    {season.format==="knockout"?<KnockoutBracket players={season.players} fixtures={season.fixtures} state={season.state}/>:<LeagueTable season={season}/>}
    {nextFixture&&<Button variant="outline" className="min-h-11" onClick={()=>{setRound(nextFixture.round);setMine(true);}}>Show my next fixture · Round {nextFixture.round}</Button>}
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Round<select className={field} value={shownRound} onChange={e=>setRound(Number(e.target.value))}>{Array.from({length:rounds},(_,i)=><option key={i} value={i+1}>Round {i+1}</option>)}</select></label><label className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/> My fixtures only</label></div>
    {fixtures.length===0&&<p className="text-sm text-muted-foreground">No matching fixture this round (you may have a bye).</p>}
    {fixtures.map(f=>{
     const participant=me?.id===f.home||me?.id===f.away,hash=f.roomId?groupRoomHash(f.roomId):null;
     const myVote=f.retryVotes[me?.id===f.home?0:1];
     const labels={unlinked:"Not started",lobby:"Waiting for ready checks",playing:"Match in progress",result_ready:"Result ready to confirm",retryable:f.attempt>=3?"Replacement limit reached":"Replacement available",review:"Result needs review",settled:"Result confirmed"};
     return <article key={f.id} className="rounded-xl border border-border p-3 space-y-2"><div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-sm"><strong className="break-words">{name(f.home)}</strong><span className="text-xs text-muted-foreground">vs</span><strong className="break-words text-right">{name(f.away)}</strong></div><p className="text-xs text-muted-foreground">{f.outcome?name(f.outcome==="home"?f.home:f.away)+" won · confirmed":labels[f.roomState]}</p>
      {f.attempt>0&&<p className="text-xs text-muted-foreground">Room attempt {f.attempt} of 3</p>}
      {season.format!=="knockout"&&participant&&f.outcome&&(season.state==="active"||season.state==="complete")&&<ConnectResultPanel userId={userId} fixtureId={f.id}/> }
      {active&&participant&&!f.outcome&&<div className="flex flex-wrap gap-2">{!f.linked&&me?.id===f.home?<Button disabled={busy} onClick={()=>void run({action:"launch",...revision,fixtureId:f.id})}>Create fixture room</Button>:!f.linked?<span className="text-xs">The home player opens this room.</span>:<>{hash&&(f.roomState==="lobby"||f.roomState==="playing")&&<Button asChild variant="outline"><a href={hash}>Open match</a></Button>}{f.roomState==="result_ready"&&<Button disabled={busy} onClick={()=>void run({action:"settle",...revision,fixtureId:f.id})}>Confirm server result</Button>}{canReplaceFixture(season,f)&&<Button variant={myVote?"outline":"default"} disabled={busy} onClick={()=>void run({action:"retry_vote",...revision,fixtureId:f.id,ready:!myVote})}>{myVote?"Withdraw replacement consent":"Accept replacement"}</Button>}{canOpenReplacement(season,f)&&<Button disabled={busy} onClick={()=>void run({action:"retry",...revision,fixtureId:f.id})}>Create replacement room</Button>}</>}</div>}
      {active&&participant&&f.roomState==="retryable"&&f.attempt<3&&<p className="text-xs text-muted-foreground">{f.retryVotes.filter(Boolean).length}/2 consented. Both must agree; the home player creates the new room. Earlier attempts remain recorded.</p>}
     </article>;
    })}
    <p className="text-xs text-muted-foreground">{season.format==="knockout"?"Only a final eligible result from its original fixture room advances a player.":"Only a final eligible result from its original fixture room earns points."} Cancelled, turn-limited or expired unfinished rooms can be replaced by mutual consent, up to three total attempts. Missing or malformed rooms require review. No manual scores.</p>
   </>}
   {(season.state==="draft"||season.state==="active")&&<><div className="flex flex-wrap gap-2">{season.owner?<Button variant="outline" disabled={busy} onClick={()=>setConfirm({action:"cancel",...revision})}>Cancel season</Button>:<Button variant="outline" disabled={busy} onClick={()=>setConfirm({action:"withdraw",...revision})}>Withdraw from season</Button>}</div>
   {confirm&&<div className="rounded-xl border border-destructive/40 p-3 space-y-2"><p className="text-sm">This closes the season for all participants. Existing independent game rooms are not cancelled and no additional league results will be settled.</p><div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy} onClick={()=>void run(confirm).then(ok=>{if(ok)setConfirm(null);})}>Confirm closure</Button><Button variant="outline" onClick={()=>setConfirm(null)}>Keep season</Button></div></div>}</>}
  </>}
  <LeagueHistoryPanel clubId={club.id} userId={userId}/>
  {canCreate&&<div className="space-y-3 rounded-xl border border-border p-3"><h5 className="font-semibold">Create a new season</h5><p className="text-xs text-muted-foreground">All {club.members.length} current club members form the draft roster. Nothing starts until every member consents. The initial service supports friendly Snakes &amp; Ladders only.</p><div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">Format<select className={field} value={format} onChange={e=>setFormat(e.target.value==="knockout"?"knockout":e.target.value==="double"?"double":"single")}><option value="single">Single league</option><option value="double">Home and away</option><option value="knockout" disabled={!knockoutEnabled}>{knockoutEnabled?"Knockout":"Knockout (awaiting activation)"}</option></select></label><label className="text-sm">Sport<select className={field} value={selected} onChange={e=>setSport(e.target.value)}>{enabledSports.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="text-sm">Difficulty<select className={field} value={difficulty} onChange={e=>setDifficulty(Number(e.target.value))}>{DIFFICULTIES.map(d=><option key={d.level} value={d.level}>{d.label}</option>)}</select></label></div>{sports.isError&&<Button variant="outline" onClick={()=>void sports.refetch()}>Retry sports</Button>}<Button disabled={busy||!selected||club.members.length<2||(format==="knockout"&&!knockoutEnabled)} onClick={()=>void create()}>Create draft season</Button></div>}
 </div>;
}
function LeagueTable({season}:{season:LeagueSeason}){
 const standings=leagueStandings(season);
 return <div className="rounded-xl border border-border p-3"><h5 className="flex gap-2 items-center font-semibold"><Trophy className="size-4 text-primary" aria-hidden/>Friendly standings</h5><div className="overflow-x-auto"><table className="mt-2 w-full text-left text-xs sm:text-sm"><thead><tr className="text-muted-foreground"><th className="p-2">Player</th><th className="p-2 text-right">P</th><th className="p-2 text-right">W</th><th className="p-2 text-right">L</th><th className="p-2 text-right">Pts</th></tr></thead><tbody>{standings.map(p=><tr key={p.id} className="border-t border-border"><th scope="row" className="p-2 font-medium break-words">{p.nickname}</th><td className="p-2 text-right tabular-nums">{p.played}</td><td className="p-2 text-right tabular-nums">{p.wins}</td><td className="p-2 text-right tabular-nums">{p.losses}</td><td className="p-2 text-right font-semibold tabular-nums">{p.points}</td></tr>)}</tbody></table></div><p className="text-xs text-muted-foreground">3 points per win. Equal points and wins remain tied.</p></div>;
}
