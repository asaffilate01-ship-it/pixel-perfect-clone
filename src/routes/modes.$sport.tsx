import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {isGridSport} from "@/lib/playerJourney";
import {useAuth} from "@/hooks/useAuth";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Cpu, Infinity as InfinityIcon, Shuffle, Smartphone, UserPlus } from "lucide-react";
import { DIFFICULTIES, type DifficultyLevel } from "@/lib/fanzeno";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/modes/$sport")({
  head: ({ params }) => {
    const name = params.sport.charAt(0).toUpperCase() + params.sport.slice(1);
    const title = `${name} grid battle — choose how to play | Fanzeno`;
    const description = `Pick a difficulty and play ${name} grids: pass & play on one device, solo against the CPU, endless verified grids or online rivals.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: ModesPage,
});

function ModesPage() {
  const { sport } = Route.useParams();
  const navigate = useNavigate();
  const [level, setLevel] = useState<DifficultyLevel>(2);
  const name = sport.charAt(0).toUpperCase() + sport.slice(1);
  const chosen = DIFFICULTIES.find((d) => d.level === level)!;
  const {user}=useAuth();
  if(!isGridSport(sport))return <main className="mx-auto max-w-xl p-5"><h1 className="text-3xl">Grid battle unavailable for this sport</h1><p className="mt-3 text-sm">Choose Football, Cricket or NBA for grid battles, or browse other arcade games.</p><Button asChild className="mt-4"><Link to="/">Choose sport</Link></Button><Button asChild variant="outline" className="ml-2 mt-4"><Link to="/arcade">Other games</Link></Button></main>;

  const local = (mode: "pass" | "cpu") =>
    navigate({ to: "/play/$sport", params: { sport }, search: { mode, difficulty: level } });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <p className="eyebrow">{name} grid battle</p>
      <h1 className="mt-2 text-4xl">Choose how to play</h1>

      <QuickGameGuide game="tic-tac-toe"/>
      <section className="panel mt-6 p-5">
        <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          Question difficulty
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.level}
              type="button"
              onClick={() => setLevel(d.level)}
              aria-pressed={d.level === level}
              className={`rounded-xl border px-3 py-3 text-center transition-colors ${
                d.level === level
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background/60 text-muted-foreground hover:border-primary/60"
              }`}
            >
              <span className="block font-display text-lg tracking-wide">{d.label}</span>
              <span className="block text-[0.6rem] font-bold uppercase tracking-[0.12em] opacity-80">
                {d.range} question band
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Grid battles start on the published daily grid. The selected level controls CPU speed and tactics. {user?"You can generate a fresh verified question grid at this level from the match screen.":"Sign in if you want to generate a fresh question grid."} Battle results are decided by the claimed line, not ranked points.
        </p>
      </section>

      <div className="mt-6 grid gap-3">
        <ModeRow
          icon={<Smartphone className="size-5 text-primary" />}
          title="Pass & Play"
          sub="Two players, one device. Hand it over after every move — first to three in a row wins."
          onClick={() => void local("pass")}
        />
        <ModeRow
          icon={<Cpu className="size-5 text-primary" />}
          title="Solo vs Computer"
          sub={`Play the Fanzeno CPU at ${chosen.label} strength.`}
          onClick={() => void local("cpu")}
        />
        <ModeRow
          icon={<InfinityIcon className="size-5 text-primary" />}
          title="Endless verified grids"
          sub="Fresh, never-repeated grids built only from verified facts. Sign-in required."
          onClick={() =>
            void navigate({ to: "/endless/$sport", params: { sport }, search: { difficulty: level } })
          }
        />
        <ModeRow
          icon={<Shuffle className="size-5 text-primary" />}
          title="Random online arcade rival"
          sub="Find a live quiz race or Mastermind opponent using this sport and difficulty. Live grid battles are not yet offered here."
          onClick={() => void navigate({ to: "/arcade/rooms", search: { sport, difficulty: level } })}
        />
        <ModeRow
          icon={<UserPlus className="size-5 text-primary" />}
          title="Share a grid with a friend"
          sub="Create or enter a shared daily-grid code. Both players solve the same published puzzle independently."
          onClick={() => void navigate({ to: "/compete", search: { sport } })}
        />
      </div>

      <Button asChild variant="outline" className="mt-6 min-h-11"><Link to="/arcade/connect-four" search={{session:"local",game:"tic-tac-toe"}}>Play same-device Tic-Tac-Toe instead</Link></Button>
      <Button asChild variant="ghost" className="mt-6">
        <Link to="/play/$sport" params={{ sport }}>
          Just play today&apos;s Daily 9
        </Link>
      </Button>
    </div>
  );
}

function ModeRow({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="panel flex items-center gap-4 p-5 text-left transition-colors hover:border-primary/60"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/12">{icon}</span>
      <span className="flex-1">
        <span className="block font-display text-xl tracking-wide">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight className="size-5 text-muted-foreground" />
    </button>
  );
}
