import { SportsStudio } from "@/components/arcade/SportsStudio";
import {LocalPracticeResume} from "@/components/game/LocalPracticeResume";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { QuizPrefs } from "@/lib/quizPrefs";
import {
  ArrowRight,
  WifiOff,
  Gem,
  Grid3x3,
  Heart,
  Infinity as InfinityIcon,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Users,
  Zap,
} from "lucide-react";
import { GridDisplay } from "@/components/game/GridDisplay";
import { ResumePlay } from "@/components/game/ResumePlay";
import { ArcadeProgress } from "@/components/game/ArcadeProgress";
import { InstallFanzeno } from "@/components/site/InstallFanzeno";
import { fetchSports } from "@/lib/fanzeno";
import { SportCascadePicker } from "@/components/game/SportCascadePicker";
import { scopeLabel, useQuizPrefs } from "@/lib/quizPrefs";
import { Button } from "@/components/ui/button";
import { SideAdRail, TopAdBanner } from "@/components/site/AdSlots";
import { useAuth } from "@/hooks/useAuth";
import { changeCompetition, changeSport, GRID_SPORTS } from "@/lib/playerJourney";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fanzeno — Play the daily sports grid" },
      {
        name: "description",
        content:
          "Nine squares. Two criteria. One answer that proves you know your sport. Play football, cricket and NBA grids.",
      },
      { property: "og:title", content: "Fanzeno — Play the daily sports grid" },
      {
        property: "og:description",
        content: "The global sports knowledge grid. Daily puzzles, tactical practice and private rooms.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const { data: sports } = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const { prefs, hydrated, setPrefs } = useQuizPrefs();
  const { user, onboarded, loading: authLoading } = useAuth();
  const [sport, setSportLocal] = useState("football");
  useEffect(() => {
    if (hydrated) setSportLocal(prefs.sport);
  }, [hydrated, prefs.sport]);
  const persist = async (next: QuizPrefs) => {
    const saved = await setPrefs(next);
    if (saved === "session") toast.error("Preferences kept for this session only. Storage or sync is unavailable.");
    else if (user && saved === "device") toast("Preferences saved on this device; account sync unavailable.");
  };
  const setSport = (slug: string) => {
    setSportLocal(slug);
    if (slug !== prefs.sport) {
      void persist(changeSport(prefs, slug));
    }
  };
  const playable = new Set<string>(GRID_SPORTS);
  const sportName = sports?.find((s) => s.slug === sport)?.name;
  const canPlaySelectedSport = playable.has(sport);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:py-8">
      <SideAdRail placement="home" />
      {user && onboarded === false && (
        <Link
          to="/onboarding"
          className="mb-4 flex items-center gap-4 rounded-2xl border border-primary/40 bg-primary/8 p-4 transition-colors hover:border-primary"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15">
            <Sparkles className="size-5 text-primary" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-xl">Finish setting up your arena</span>
            <span className="block text-xs text-muted-foreground">
              Name, avatar, sports and difficulty — four quick steps.
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-primary" />
        </Link>
      )}
      <section className="play-hero">
        <div className="hero-copy">
          <p className="eyebrow">Daily sports trivia</p>
          <h1 className="hero-title">
            The daily <span>nine.</span>
          </h1>
          <p className="mt-4 max-w-sm text-base text-muted-foreground">
            Name an athlete who fits both clues in each square. How many of the nine can you fill?
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button
              size="lg"
              className="min-h-11 font-bold"
              disabled={!canPlaySelectedSport}
              onClick={() => navigate({ to: "/play/$sport", params: { sport } })}
            >
              {canPlaySelectedSport ? "Play the latest grid" : "Grid unavailable"} <ArrowRight />
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11">
              <Link to="/arcade">Explore arcade</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground" role="status">
            {canPlaySelectedSport
              ? `Selected sport · ${sportName ?? (sport === "nba" ? "NBA" : sport.charAt(0).toUpperCase() + sport.slice(1))}`
              : "Choose Football, Cricket or NBA below to play the daily grid."}
          </p>
        </div>
        <GridDisplay />
      </section>

      <SportsStudio />
      <section className="mt-7" aria-labelledby="circuit-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="circuit-heading" className="text-3xl">Match circuit</h2>
          <Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary" to="/arcade">All games <ArrowRight className="size-4" /></Link>
        </div>
        <p className="text-sm text-muted-foreground">Solo or pass &amp; play · Four difficulties · Earn XP on this device</p>
        <div className="fz-spotlights">
          {[
            ["final","Final Call","Quiz · 20 competitions"],
            ["rare","Rare Honour","Find the rarest champions"],
            ["oche","Oche Rush","Finish on a double"]
          ].map(([id,title,sub])=><a key={id} href={"/practice/circuit.html?game="+id} className={"fz-feature "+id}>
            <img width="180" height="110" alt="" src={"/practice/"+id+".svg"}/>
            <span><strong>{title}</strong><small>{sub}</small></span><ArrowRight aria-hidden/>
          </a>)}
        </div>
      </section>
      {!authLoading&&<LocalPracticeResume key={user?.id??"guest"} accountId={user?.id}/>}
      {user && !authLoading && <><ResumePlay key={user.id} userId={user.id} /><ArcadeProgress key={"mission-"+user.id} userId={user.id} compact /></>}

      <nav aria-label="Choose how to play" className="play-lanes">
        <Link to="/competitions" className="play-lane"><Sparkles aria-hidden/><span><strong>Competitions</strong><small>Monthly events and standings</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/compete" className="play-lane"><Users aria-hidden/><span><strong>Play together</strong><small>One screen or invite a friend online</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/arcade" search={{category:"saved"}} className="play-lane"><Heart aria-hidden /><span><strong>Saved games</strong><small>Return to your favourites</small></span><ArrowRight aria-hidden /></Link>
        <Link to="/clue/$sport" params={{ sport }} className="play-lane">
          <Thermometer />
          <span>
            <strong>Clue Ladder</strong>
            <small>Solo · Five clues</small>
          </span>
          <ArrowRight />
        </Link>
        <Link to="/arcade/rooms" className="play-lane">
          <Users />
          <span>
            <strong>Play with friends</strong>
            <small>Online · Join or host a room</small>
          </span>
          <ArrowRight />
        </Link>
        <a href="/practice/index.html" className="play-lane">
          <WifiOff />
          <span>
            <strong>Offline practice</strong>
            <small>Kit Pairs · Solo or pass &amp; play</small>
          </span>
          <ArrowRight />
        </a>
      </nav>

      <InstallFanzeno />
      <TopAdBanner placement="home" />

      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl">Choose your sport</h2>
          <Link
            to="/filters"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary hover:underline"
          >
            <SlidersHorizontal className="size-3.5" />
            League filters
            <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.6rem] normal-case tracking-normal text-foreground">
              {scopeLabel(prefs, sportName)}
            </span>
          </Link>
        </div>
        <div className="mt-4">
          <SportCascadePicker
            sports={sports ?? []}
            sport={sport}
            competitionId={prefs.competitionId}
            playable={playable}
            onSportChange={setSport}
            onCompetitionChange={(competitionId, competitionName) =>
              void persist(changeCompetition(changeSport(prefs, sport), competitionId, competitionName))
            }
          />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl">Ways to play</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <ModeCard
            icon={<Grid3x3 className="size-5 text-primary" />}
            title="Daily 9"
            sub="One grid. One global score."
            to="/play/$sport"
            params={{ sport }}
            disabled={!canPlaySelectedSport}
          />
          <ModeCard
            icon={<Zap className="size-5 text-primary" />}
            title="Grid battle"
            sub="Pass & play or vs CPU — pick a difficulty."
            to="/modes/$sport"
            params={{ sport }}
            disabled={!canPlaySelectedSport}
          />
          <ModeCard
            icon={<InfinityIcon className="size-5 text-primary" />}
            title="Endless"
            sub="Fresh grids built from verified facts."
            to="/endless/$sport"
            params={{ sport }}
            disabled={!canPlaySelectedSport}
          />
          <ModeCard
            icon={<Users className="size-5 text-primary" />}
            title="Challenge"
            sub="Pick a friend or share a room code."
            to="/compete"
          />
        </div>
      </section>

      <Link
        to="/upgrade"
        className="panel mt-12 flex items-center gap-4 p-5 transition-colors hover:border-gold/60"
      >
        <span className="grid size-11 place-items-center rounded-xl bg-gold/15">
          <Gem className="size-5 text-gold" />
        </span>
        <span className="flex-1">
          <span className="block font-display text-xl">Fanzeno Pro</span>
          <span className="block text-xs text-muted-foreground">
            Lifetime ad-free pass · checkout coming soon.
          </span>
        </span>
        <span className="font-display text-xl text-gold">£4.99 planned</span>
      </Link>
    </div>
  );
}

function ModeCard({
  icon,
  title,
  sub,
  to,
  params,
  disabled = false,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  to: "/play/$sport" | "/modes/$sport" | "/endless/$sport" | "/compete" | "/leaderboard";
  params?: { sport: string };
  disabled?: boolean;
}) {
  const content = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12">
        {icon}
      </span>
      <span>
        <span className="block font-display text-xl tracking-wide">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
        {disabled && (
          <span className="mt-1 block text-xs font-semibold text-gold">
            Not yet available for this sport
          </span>
        )}
      </span>
    </>
  );
  if (disabled) {
    return (
      <div className="panel flex items-start gap-4 p-5 opacity-75" aria-disabled="true">
        {content}
      </div>
    );
  }
  return (
    <Link
      to={to}
      params={params as never}
      className="panel flex items-start gap-4 p-5 transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary"
    >
      {content}
    </Link>
  );
}
