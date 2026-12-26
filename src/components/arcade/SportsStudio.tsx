import { packLabels } from "@/lib/studioLabels";
import {
  ArrowRight,
  Clock,
  History,
  Keyboard,
  Target,
  ChartColumn,
  ScanSearch,
} from "lucide-react";

const games = [
  ["darts", "Quiz Darts", "Answer to earn a throw", Target],
  ["sprint", "Flash Round", "Race the clock", Clock],
  ["recall", "Name Drop", "Type from memory", Keyboard],
  ["rewind", "Rewind", "Find the year", History],
  ["spotlight", "Spotlight", "Find scores and star players", ScanSearch],
  ["clash", "Stat Clash", "Compare players and teams", ChartColumn],
] as const;

export function SportsStudio({
  local = false,
  query = "",
}: {
  local?: boolean;
  query?: string;
}) {
  return (
    <section aria-label="Sports Studio" className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-3xl">Sports Studio</h2>
        <span className="text-sm text-muted-foreground">
          {packLabels.length} packs · Solo, pass &amp; play or online
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
        {games.map(([id, title, caption, Icon]) => (
          <a
            key={id}
            href={
              "/practice/studio.html?mode=" +
              id +
              (local ? "&local=1" : "") +
              (query ? "&q=" + encodeURIComponent(query) : "")
            }
            className="panel group flex min-w-0 flex-col gap-2 bg-gradient-to-br from-primary/10 to-surface p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary sm:p-5"
          >
            <span className="flex items-center justify-between text-primary">
              <Icon className="size-7" aria-hidden />
              <ArrowRight className="size-4" aria-hidden />
            </span>
            <strong className="text-lg leading-tight">{title}</strong>
            <span className="text-sm leading-snug text-muted-foreground">
              {caption}
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
