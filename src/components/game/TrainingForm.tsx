import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isGridSport } from "@/lib/playerJourney";
import { summarizeTraining, TRAINING_SAMPLE_SIZE } from "@/lib/trainingForm";

/** Private, bounded history query, using the existing saved-grid source of truth. */
export function TrainingForm({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: ["training-form", userId],
    queryFn: async () => {
      const { data } = await supabase.from("games")
        .select("id,score,grids!inner(sports!inner(slug,name))")
        .eq("player_one", userId)
        .in("mode", ["daily", "endless"])
        .eq("status", "completed")
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(TRAINING_SAMPLE_SIZE)
        .throwOnError();
      return summarizeTraining(data.map(row => ({ id: row.id, score: row.score, sport: row.grids.sports })));
    },
  });

  const form = query.data;
  return (
    <section className="panel mt-6 p-4 sm:p-6" aria-labelledby="training-form-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/15">
          <Target className="size-5 text-primary" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Training centre</p>
          <h2 id="training-form-heading" className="mt-1 text-2xl">Your recent form</h2>
          <p className="mt-1 text-xs text-muted-foreground">Last {TRAINING_SAMPLE_SIZE} completed Daily 9 and Endless grids, across all sports. Offline practice and room scores are excluded.</p>
        </div>
      </div>
      {query.isPending ? <p role="status" className="mt-4 text-sm text-muted-foreground">Loading completed grids…</p> :
        query.isError ? <p role="alert" className="mt-4 text-sm">Your training history is unavailable. <button type="button" className="min-h-11 text-primary underline" onClick={() => void query.refetch()}>Retry</button></p> :
        form && form.played === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border p-4">
            <p className="text-sm text-muted-foreground">Finish a grid to unlock your personal form report.</p>
            <Link to="/" className="mt-1 inline-flex min-h-11 items-center gap-2 font-semibold text-primary">Find a grid <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        ) : form ? (
          <>
            <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Completed", String(form.played)],
                ["Squares correct", `${form.accuracy}%`],
                ["Best grid", `${form.best}/9`],
                ["Perfect grids", String(form.perfect)],
              ].map(([label,value]) => <div key={label} className="min-w-0 rounded-xl border border-border bg-background/50 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-display text-3xl text-primary">{value}</dd></div>)}
            </dl>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {form.sports.map(sport => (
                <div key={sport.slug} className="min-w-0 rounded-xl border border-border bg-surface/60 p-3">
                  <div className="flex items-center justify-between gap-2"><h3 className="break-words font-semibold">{sport.name}</h3><strong className="shrink-0 text-primary">{sport.accuracy}%</strong></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{ width: `${sport.accuracy}%` }} /></div>
                  <p className="mt-2 text-xs text-muted-foreground">{sport.played} {sport.played === 1 ? "grid" : "grids"} · best {sport.best}/9{sport.played < 3 ? " · small sample" : ""}</p>
                </div>
              ))}
            </div>
            {form.focus && isGridSport(form.focus.slug) ? (
              <div className="mt-4 rounded-xl border border-primary/30 bg-primary/10 p-4">
                <p className="text-sm font-bold">Suggested practice · {form.focus.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">Lowest average among sports with at least three completed grids in this sample. This is a practice suggestion, not a ranked ability score.</p>
                <Link to="/endless/$sport" params={{ sport: form.focus.slug }} className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-primary">Practise {form.focus.name} <ArrowRight className="size-4" aria-hidden /></Link>
              </div>
            ) : <p className="mt-4 text-xs text-muted-foreground">Play at least three grids in a sport to identify a practice focus when there are missed squares.</p>}
          </>
        ) : null}
    </section>
  );
}
