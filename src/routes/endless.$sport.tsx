import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {createGameOperationGate,gameSessionKey,gridDifficulty,gridIdOrUndefined} from "@/lib/gridSessionSafety";
import {isGridSport} from "@/lib/playerJourney";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Infinity as InfinityIcon, ShieldCheck } from "lucide-react";
import { difficultyMeta, fetchSports, generateEndlessGrid } from "@/lib/fanzeno";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

type EndlessSearch = { difficulty?: number };

export const Route = createFileRoute("/endless/$sport")({
  validateSearch: (raw: Record<string, unknown>): EndlessSearch => {
    const d=gridDifficulty(raw["difficulty"]);
    return d!==undefined?{difficulty:d}:{};
  },
  head: ({ params }) => {
    const name = params.sport.charAt(0).toUpperCase() + params.sport.slice(1);
    const title = `Endless ${name} grids — Fanzeno`;
    const description = `Never-repeating ${name} knowledge grids generated from verified facts only. Pick a difficulty and keep going.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: EndlessPage,
});

function EndlessPage(){
 const {sport}=Route.useParams();const {difficulty=2}=Route.useSearch();const {user,loading}=useAuth();const {prefs,hydrated}=useQuizPrefs();
 if(loading||!hydrated)return <main className="mx-auto max-w-xl p-5"><p role="status">Loading your game setup…</p></main>;
 if(!isGridSport(sport))return <main className="mx-auto max-w-xl p-5"><h1 className="text-3xl">Choose a supported grid sport</h1><p className="mt-3 text-sm">Football, Cricket and NBA grids are currently supported.</p><Button asChild className="mt-4"><Link to="/">Choose a sport</Link></Button></main>;
 return <EndlessSession key={gameSessionKey({sport,mode:"endless",account:user?.id??null,competition:prefs.sport===sport?prefs.competitionId:null,difficulty})}/>;
}
function EndlessSession() {
  const { sport } = Route.useParams();
  const { difficulty = 2 } = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { prefs, hydrated } = useQuizPrefs();
  const { data: sports, isError: sportsError, isPending: sportsPending, refetch: retrySports } = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const [error, setError] = useState<string | null>(null);
  const [busy,setBusy]=useState(false);
  const gate=useRef(createGameOperationGate());
  const meta = difficultyMeta(difficulty);
  const sportRow = sports?.find((s) => s.slug === sport && s.enabled);

  useEffect(()=>()=>gate.current.invalidate(),[]);
  const generate=async()=>{
    if(loading||!hydrated||!user||!sportRow||sportsError)return;
    const token=gate.current.begin();if(!token)return;
    setBusy(true);setError(null);
    try{
      const id=gridIdOrUndefined(await generateEndlessGrid({sportId:sportRow.id,competitionId:prefs.sport===sport?prefs.competitionId:null,difficulty}));
      if(!id)throw Error("No new verified grid was confirmed.");
      if(!gate.current.current(token))return;
      await navigate({to:"/play/$sport",params:{sport},search:{mode:"endless",grid:id,difficulty},replace:true});
    }catch(error){if(gate.current.current(token))setError(error instanceof Error?error.message:"Could not generate a grid.");}
    finally{if(gate.current.finish(token))setBusy(false);}
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/12">
        <InfinityIcon className="size-7 text-primary" />
      </span>
      <p className="eyebrow mt-6">Endless verified grids · {meta.label}</p>
      <h1 className="mt-2 text-4xl">{sportRow?.name ?? sport}</h1>
      <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-3 py-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 text-primary" /> Verified question grid · sign-in required
      </p>

      <QuickGameGuide game="endless-grid"/>
      {!loading && !user && (
        <div className="panel mt-8 p-5">
          <p className="text-sm text-muted-foreground">
            Endless mode tracks which grids you&apos;ve already seen, so it needs an account.
          </p>
          <Button asChild className="mt-4">
            <Link to="/auth" search={{next: `/endless/${encodeURIComponent(sport)}?difficulty=${difficulty}`}}>Sign in to play</Link>
          </Button>
        </div>
      )}

      {user&&<div className="panel mt-6 space-y-3 p-5 text-left">
        <p className="text-sm font-semibold">Choose question difficulty</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[1,2,3,4].map(level=><Button key={level} disabled={busy} aria-pressed={difficulty===level} variant={difficulty===level?"default":"outline"} onClick={()=>void navigate({to:"/endless/$sport",params:{sport},search:{difficulty:level},replace:true})}>{difficultyMeta(level).label}</Button>)}</div>
        <p className="text-sm text-muted-foreground">Generate only when ready. Existing saved grids remain available in your account. The exact question pool may be limited for this sport or competition.</p>
        {sportsError?<div role="alert"><p className="text-sm">Sport catalogue could not load.</p><Button variant="outline" className="mt-3" onClick={()=>void retrySports()}>Retry sports</Button></div>:sportsPending||!hydrated?<p role="status" className="text-sm">Loading available sport…</p>:!sportRow?<p role="alert" className="text-sm">No enabled sport matches this selection.</p>:<Button className="min-h-12 w-full" disabled={busy} onClick={()=>void generate()}>{busy?"Building your verified grid…":error?"Retry grid generation":"Generate and play"}</Button>}
        {error&&<p role="alert" className="text-sm text-destructive break-words">{error} Try a lower difficulty or change your competition scope.</p>}
        <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/filters">Change scope</Link></Button><Button asChild variant="ghost"><Link to="/play/$sport" params={{sport}}>Play Daily 9 instead</Link></Button></div>
      </div>}

    </div>
  );
}
