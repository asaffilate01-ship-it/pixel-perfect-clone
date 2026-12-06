import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Award, CalendarDays, ScrollText, ShieldCheck, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { competitionAccess, monthlyReturnPath } from "@/lib/privateCompetition";
import { competitionState, selectCompetition, publicSlug, monthlyRanks, safeRulesUrl, MONTHLY_PAGE_SIZE, parseDivision, filterCompetitionDivision, type DivisionFilter } from "@/lib/competitiveHub";

export const Route = createFileRoute("/competitions")({
  validateSearch: (raw: Record<string,unknown>): { event?: string; division?: DivisionFilter } => {
    const event=publicSlug(raw["event"]), division=parseDivision(raw["division"]);
    return {...(event ? {event} : {}), ...(division === "all" ? {} : {division})};
  },
  head: () => ({meta:[
    {title:"Monthly skill competitions — Fanzeno"},
    {name:"description",content:"Open and Pro divisions, server-verified scores and published competition rules."},
    {property:"og:title",content:"Monthly skill competitions — Fanzeno"},
  ]}),
  component: CompetitionsPage,
});

async function fetchCompetitions() {
  const {data} = await supabase.from("monthly_competitions")
    .select("id,slug,name,division,starts_at,ends_at,prize_type,prize_description,official_rules_url,minimum_age,free_entry_available,status,scoring_rules")
    .in("status",["open","review","final"]).order("starts_at",{ascending:false}).order("slug").throwOnError();
  return data;
}
async function fetchScores(id:string,signal:AbortSignal) {
  const {data} = await supabase.from("monthly_competition_scores")
    .select("user_id,verified_points,verified_wins,verified_games,tie_break_ms,integrity_status")
    .eq("competition_id",id).eq("integrity_status","verified")
    .order("verified_points",{ascending:false}).order("verified_wins",{ascending:false}).order("tie_break_ms",{ascending:true}).order("user_id")
    .limit(MONTHLY_PAGE_SIZE).abortSignal(signal).throwOnError();
  const names = new Map<string,string>();
  let namesUnavailable = false;
  if (data.length) {
    // Profiles are private per player; the server returns names for verified standings only.
    const {data:profiles,error} = await supabase.rpc("fz_monthly_standing_names",{p_competition_id:id}).abortSignal(signal);
    namesUnavailable = !!error;
    for(const p of profiles??[]) names.set(p.user_id,p.display_name??"Anonymous fan");
  }
  return { ranks: monthlyRanks(data.map(r=>({...r,name:names.get(r.user_id)??"Anonymous fan"}))), namesUnavailable };
}
function fmt(iso:string) {
  const d=new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}) : "Date unavailable";
}
function CompetitionsPage() {
  const {user,loading:authLoading}=useAuth();
  const {event,division="all"}=Route.useSearch();
  const access=competitionAccess(authLoading,user?.id);
  const navigate=Route.useNavigate();
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),30000);return()=>window.clearInterval(t);},[]);
  const comps=useQuery({queryKey:["monthly-competitions","published"],queryFn:fetchCompetitions});
  const filtered=filterCompetitionDivision(comps.data??[],division);
  const selected=selectCompetition(filtered,event,now);
  const state=selected?competitionState(selected,now):undefined;
  const rules=selected?safeRulesUrl(selected.official_rules_url):undefined;
  const scores=useQuery({queryKey:["monthly-verified-scores",user?.id,selected?.id],enabled:!!selected&&access==="member",gcTime:0,queryFn:({signal})=>fetchScores(selected!.id,signal)});
  const mine=useQuery({
    queryKey:["monthly-own-score",selected?.id,user?.id],enabled:!!selected&&!!user&&!authLoading,
    queryFn:async({signal})=>{
      const {data}=await supabase.from("monthly_competition_scores").select("verified_points,verified_games,verified_wins,integrity_status")
        .eq("competition_id",selected!.id).eq("user_id",user!.id).abortSignal(signal).maybeSingle().throwOnError();
      return data;
    },
  });
  return <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:py-10">
    <header className="panel stadium-line p-5 sm:p-7">
      <p className="eyebrow">Competitive play</p><h1 className="mt-2 text-4xl sm:text-5xl">Monthly competitions</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">Explore published Open and Pro events. Only server-verified results enter member standings; awards remain subject to official rules and eligibility review.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2"><Button asChild variant="outline"><Link to="/leaderboard">Season ranks</Link></Button><nav aria-label="Competition divisions" className="flex flex-wrap gap-2">{(["all","open","pro"] as const).map(value => <Button key={value} variant={division === value ? "default" : "outline"} aria-pressed={division === value} onClick={() => void navigate({search:value === "all" ? {} : {division:value},resetScroll:false})}>{value === "all" ? "All divisions" : value === "open" ? "Open" : "Pro"}</Button>)}</nav></div>
    </header>
    {comps.isPending ? <p role="status" className="mt-5">Loading competitions…</p> : comps.isError ? <p role="alert" className="mt-5">Could not load competitions. <Button variant="outline" onClick={()=>void comps.refetch()}>Retry</Button></p> :
      !filtered.length ? <p className="panel mt-5 p-5 text-sm text-muted-foreground">No published competition in this division. Choose another division to browse events.</p> :
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
        <section className="panel p-4" aria-label="Published competitions">
          <h2 className="text-xl">Event calendar</h2>
          <p className="mt-1 text-xs text-muted-foreground">Choose an event to view its standings.</p>
          <div className="mt-3 grid max-h-[32rem] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-1">{filtered.map(c=><Link key={c.id} to="/competitions" search={{event:c.slug,...(division==="all"?{}:{division})}} resetScroll={false} aria-current={selected?.id===c.id?"location":undefined} className={`block rounded-xl border p-3 ${selected?.id===c.id?"border-primary bg-primary/10":"border-border hover:border-primary/60"}`}>
            <strong className="block break-words text-sm">{c.name}</strong><small className="mt-1 block text-muted-foreground">{c.division} · {competitionState(c,now)}</small><small className="block text-muted-foreground">{fmt(c.starts_at)} – {fmt(c.ends_at)}</small>
          </Link>)}</div>
        </section>
        {!selected ? <section role="alert" className="panel p-5"><h2 className="text-xl">Competition unavailable</h2><p className="mt-2 text-sm text-muted-foreground">This link does not match a published event.</p><Button className="mt-3" onClick={()=>void navigate({search:division==="all"?{}:{division},resetScroll:false})}>Show current event</Button></section> :
        <section className="panel min-w-0 p-4 sm:p-6" aria-label={selected.name}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0"><p className="eyebrow">{selected.division} division · {state}</p><h2 className="mt-2 break-words text-3xl">{selected.name}</h2><p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-4 shrink-0" aria-hidden/>{fmt(selected.starts_at)} – {fmt(selected.ends_at)} (UTC)</p></div>
            <div className="max-w-xs text-xs text-muted-foreground"><p className="flex items-center gap-1 font-semibold"><Award className="size-4 text-gold" aria-hidden/>{selected.prize_type} prize</p><p className="mt-1">{selected.prize_description}</p></div>
          </div>
          <div className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            <p className="flex items-start gap-2 rounded-xl border border-border p-3"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden/>Member standings exclude pending, review and disqualified results.</p>
            <p className="flex items-start gap-2 rounded-xl border border-border p-3"><ScrollText className="size-4 shrink-0 text-primary" aria-hidden/>{selected.free_entry_available?"Free entry route available":"Entry restricted"} · {selected.minimum_age}+ only.</p>
          </div>
          {rules ? <a href={rules} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline"><ScrollText className="size-4" aria-hidden/>Read official rules</a> : <p role="status" className="mt-2 text-xs text-muted-foreground">Official rules link is unavailable. Do not assume eligibility.</p>}
          <div className="mt-5 border-t border-border pt-4">
            <h3 className="text-xl">Verified standings</h3><p className="mt-1 text-xs text-muted-foreground">Top {MONTHLY_PAGE_SIZE} verified scores, ordered by points, wins and cumulative tie-break time. Equal values share a position. These are standings, not prize awards.</p>
            {access==="checking" ? <p role="status" className="mt-3">Checking account…</p> : access==="guest" ? <div className="mt-3 rounded-xl border border-border p-4"><p className="text-sm text-muted-foreground">Sign in to view player standings. The event calendar and rules remain available to guests.</p><Button asChild className="mt-3"><Link to="/auth" search={{next:monthlyReturnPath(selected.slug,division)}}>Sign in to standings</Link></Button></div> : scores.isPending ? <p role="status" className="mt-3">Loading standings…</p> : scores.isError ? <p role="alert" className="mt-3">Could not load standings. <Button variant="outline" onClick={()=>void scores.refetch()}>Retry</Button></p> : !scores.data?.ranks.length ? <p className="mt-3 text-sm text-muted-foreground">No verified scores for this event.</p> :
            <>{scores.data.namesUnavailable && <p role="status" className="mt-3 text-xs text-muted-foreground">Player names could not refresh. Verified scores are shown without names. <button className="min-h-11 text-primary underline" onClick={()=>void scores.refetch()}>Retry names</button></p>}<ol className="mt-3 divide-y divide-border">{scores.data.ranks.map(({row,rank})=><li key={row.user_id} className={`flex min-w-0 items-center gap-3 py-3 ${row.user_id===user?.id?"text-primary":""}`}><span className="w-7 shrink-0 font-display text-xl">{rank}</span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.name}{row.user_id===user?.id?" (you)":""}</strong><small className="block text-muted-foreground">{row.verified_wins} wins · {row.verified_games} games</small></span><strong className="shrink-0 font-display text-xl">{row.verified_points} pts</strong></li>)}</ol></>}
          </div>
          {user&&!authLoading&&<section className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4" aria-label="Your competition status">
            <h3 className="font-bold">Your competition record</h3>
            {mine.isPending?<p role="status" className="mt-2 text-sm">Checking your record…</p>:mine.isError?<p role="alert" className="mt-2 text-sm">Could not load your record. <button className="min-h-11 text-primary underline" onClick={()=>void mine.refetch()}>Retry</button></p>:mine.data?<><p className="mt-2 text-sm">{mine.data.verified_points} points · {mine.data.verified_wins} wins · {mine.data.verified_games} games</p><p className="mt-1 text-xs text-muted-foreground">Integrity status: {mine.data.integrity_status}. Only verified results appear in member standings.</p></>:<p className="mt-2 text-sm text-muted-foreground">No competition score record for this account.</p>}
          </section>}
          {state==="open"&&rules?<div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link to="/arcade/rooms">Explore online games</Link></Button><span className="self-center text-xs text-muted-foreground">Check eligibility and official rules before playing for recognition.</span></div>:<p className="mt-5 text-sm text-muted-foreground">This event is not currently open for play.</p>}
        </section>}
      </div>}
    <p className="mt-6 text-xs text-muted-foreground">Competition recognition and prize awards are governed by the published rules. This page does not collect payments, enrol players or award prizes.</p>
  </main>;
}
