import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {useEffect,useState} from "react";
import { ArrowRight, Award, Check, Flame, Target, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { arcadeProgressSummary, dailyAnswerMission } from "@/lib/arcadeProgress";
import { Button } from "@/components/ui/button";

export function ArcadeProgress({ userId, compact = false }: { userId: string; compact?: boolean }) {
  const query = useQuery({
    queryKey: ["arcade-progress", userId],
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 60_000,
    queryFn: async ({signal}) => {
      const {data,error} = await supabase.from("player_arcade_progress")
        .select("xp,rank_points,answered,correct_answers,best_answer_streak,best_daily_streak,last_correct_date")
        .eq("user_id",userId).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data ? arcadeProgressSummary(data) : null;
    },
  });
  const progress = query.data;
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{const tick=()=>setNow(Date.now());tick();const timer=window.setInterval(tick,60_000);return()=>window.clearInterval(timer);},[]);
  const mission = now===null||!progress||query.isError?"unknown":dailyAnswerMission(progress.lastCorrectDate,progress.correct,now);
  return <section className="panel stadium-line mt-5 overflow-hidden p-4 sm:p-6" aria-label="Your arcade progression">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold/15"><Zap className="size-5 text-gold" aria-hidden/></span><div className="min-w-0"><p className="eyebrow">Player progression</p><h2 className="mt-1 text-2xl sm:text-3xl">Your arcade journey</h2><p className="mt-1 text-xs text-muted-foreground">Private server-recorded XP and answer statistics. Separate from grid ratings, offline scores and prizes.</p></div></div>
      {compact && <Button asChild variant="outline"><Link to="/profile">Full dashboard <ArrowRight className="size-4" aria-hidden/></Link></Button>}
    </div>
    {query.isPending ? <p role="status" className="mt-4 text-sm">Loading progression…</p> : query.isError ? <div role="alert" className="mt-4 text-sm"><p>Progress could not refresh. Your recorded scores have not been changed.</p><Button variant="outline" className="mt-3" onClick={()=>void query.refetch()}>Retry progression</Button></div> : !progress ? <div className="mt-4 rounded-xl border border-dashed border-border p-4"><p className="text-sm text-muted-foreground">No arcade progression record yet. Answer verified questions in supported arcade games to start your journey.</p><Button asChild className="mt-3"><Link to="/arcade/rooms">Find an online room</Link></Button></div> :
      <>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="min-w-0"><p className="eyebrow">Daily personal mission · UTC</p><h3 className="mt-1 text-xl">Get one verified answer right</h3><p role="status" className="mt-1 text-xs text-muted-foreground">{mission==="complete"?"Completed for today":mission==="open"?"Complete a supported arcade question today":"Today's completion is not confirmed"} · No bonus points or prizes.</p></div>
          {mission==="complete"?<span className="flex items-center gap-2 text-sm font-semibold text-primary"><Check aria-hidden className="size-5"/> Complete</span>:<Button asChild variant="outline"><Link to="/arcade/rooms">Play a room</Link></Button>}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Arcade XP</p><p className="mt-1 font-display text-5xl tabular-nums">{progress.xp.toLocaleString("en-GB")}</p>
            <p className="mt-2 text-sm font-semibold">{progress.next === null ? "All current XP milestones reached" : `${progress.remaining.toLocaleString("en-GB")} XP to ${progress.next.toLocaleString("en-GB")}`}</p>
            <div role="progressbar" aria-label="Progress to next XP milestone" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} className="mt-3 h-2.5 overflow-hidden rounded-full bg-background/70"><div className="h-full rounded-full bg-primary" style={{width:`${progress.percent}%`}}/></div>
            <p className="mt-2 text-xs text-muted-foreground">Milestones are personal goals, not rewards or additional points.</p>
          </div>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ["Arcade rank points",progress.points.toLocaleString("en-GB")],
              ["Correct answers",`${progress.correct}/${progress.answered}`],
              ["Answer accuracy",progress.accuracy===null?"—":`${progress.accuracy}%`],
              ["Best answer streak",String(progress.bestAnswer)],
            ].map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-border bg-background/50 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-display text-2xl text-foreground tabular-nums">{value}</dd></div>)}
          </dl>
        </div>
        {!compact && <><div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-border p-3 text-sm"><Flame className="size-5 shrink-0 text-gold" aria-hidden/><span><strong>Best daily answer streak: {progress.bestDays} {progress.bestDays===1?"day":"days"}</strong><small className="block text-muted-foreground">{progress.lastCorrectDate?`Last recorded correct day: ${progress.lastCorrectDate}`:"No correct day recorded yet."}</small></span></div>
        <h3 className="mt-5 flex items-center gap-2 text-xl"><Award className="size-5 text-gold" aria-hidden/>Personal milestones</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{progress.milestones.map(m=><div key={m.id} className={`rounded-xl border p-3 ${m.earned?"border-primary/35 bg-primary/5":"border-border"}`}><div className="flex items-start gap-2">{m.earned?<Check className="size-4 shrink-0 text-primary" aria-hidden/>:<Target className="size-4 shrink-0 text-muted-foreground" aria-hidden/>}<span className="min-w-0 flex-1"><strong className="block text-sm">{m.label}</strong><small className="block text-muted-foreground">{m.earned?"Reached":`${m.current.toLocaleString("en-GB")} / ${m.target.toLocaleString("en-GB")}`}</small></span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{width:`${m.percent}%`}}/></div></div>)}</div></>}
        <div className="mt-4 flex flex-wrap items-center gap-2"><Button asChild><Link to="/arcade/rooms">Play online <ArrowRight className="size-4" aria-hidden/></Link></Button>{!compact&&<Button asChild variant="outline"><Link to="/arcade">Browse arcade</Link></Button>}</div>
      </>}
  </section>;
}
