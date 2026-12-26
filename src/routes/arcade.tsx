import { SportsStudio } from "@/components/arcade/SportsStudio";
import {LocalPracticeResume} from "@/components/game/LocalPracticeResume";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutGrid, Puzzle, User, Target, Medal, Shirt, Calculator, Zap, Trophy,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Gamepad2,
  Gem,
  Heart,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
  WifiOff,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SideAdRail, TopAdBanner } from "@/components/site/AdSlots";
import { useEntitlements } from "@/lib/entitlements";
import { useAuth } from "@/hooks/useAuth";
import { ArcadeProgress } from "@/components/game/ArcadeProgress";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { gridSportOrDefault } from "@/lib/playerJourney";
import { arcadeGuide, arcadeLaunch, gameMatchesSearch } from "@/lib/gameGuide";
import { Button } from "@/components/ui/button";
import { savedGameKey, parseSavedGames, toggleSavedGame } from "@/lib/savedGames";
import {OFFLINE_PRACTICE,practiceMatches,accessDecision,secondaryArcadeLaunch,savedCatalogueCount} from "@/lib/arcadeEntryOptions";
import { GAME_ART, GAME_FILTERS, TONE_GRADIENT, TONE_TEXT, type GameArt } from "@/lib/gameCatalog";
import statCards from "@/assets/games/stat-cards.jpg";

const categoryIcons={all:LayoutGrid,solo:User,local:Users,board:Puzzle,live:Radio,saved:Heart,offline:WifiOff,new:Sparkles,pro:Gem,free:Zap};
const practiceArt={
  "final-call":[Zap,"final"],"rare-honour":[Medal,"rare"],"oche-rush":[Target,"oche"],
  "podium-picks":[Trophy,"podium"],"kit-pairs":[Shirt,""],"score-school":[Calculator,""]
} as const;
type ArcadeFilter = (typeof GAME_FILTERS)[number]["key"];
type ArcadeSearch = { category?: ArcadeFilter; q?: string };



export const Route = createFileRoute("/arcade")({
  validateSearch: (raw: Record<string, unknown>): ArcadeSearch => {
    const category = GAME_FILTERS.find(f => f.key === raw["category"])?.key;
    const q = raw["q"];
    return { ...(category && category !== "all" ? {category} : {}), ...(typeof q === "string" && q ? {q: q.slice(0,120)} : {}) };
  },
  head: () => ({
    meta: [
      { title: "Tactical Arcade — Fanzeno" },
      {
        name: "description",
        content:
          "Quiz Ludo, Snakes & Ladders, Sports Mastermind, Connect Four, Territory, Category Tower and more — sports knowledge, tactical twist.",
      },
      { property: "og:title", content: "Tactical Arcade — Fanzeno" },
      {
        property: "og:description",
        content: "Play sports trivia, tactical boards, quiz races and puzzle challenges.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Arcade,
});

async function fetchGameModes() {
  const { data, error } = await supabase
    .from("game_modes")
    .select("slug, name, description, min_players, max_players, sort_order, access_tier")
    .eq("enabled", true)
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

const FALLBACK_ART: GameArt = {
  art: statCards,
  icon: Gamepad2,
  tone: "secondary",
  kind: "solo",
  kindLabel: "Soon",
  time: "—",
};

function Arcade() {
  const { user, loading } = useAuth();
  // Remount the local preference state on account transition, never show another account's list.
  return <ArcadeCatalogue key={loading ? "loading" : user?.id ? savedGameKey(user.id) : "guest"} />;
}

function ArcadeCatalogue() {
  const {category: filter = "all", q = ""} = Route.useSearch();
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["game-modes"],
    queryFn: fetchGameModes,
    enabled: filter !== "offline",
  });
  const { pro, loading: membershipLoading, error: membershipError, retry: retryMembership } = useEntitlements();
  const { prefs } = useQuizPrefs();
  const { user, loading: authLoading } = useAuth();
  const [saved, setSaved] = useState<string[]>([]);
  const savedRef = useRef<string[]>([]);
  const [savedReady, setSavedReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const storageKey = savedGameKey(user?.id);
  useEffect(() => {
    if (authLoading) return;
    try { const next=parseSavedGames(window.localStorage.getItem(storageKey)); savedRef.current=next; setSaved(next); }
    catch { setStorageError(true); }
    setSavedReady(true);
  }, [authLoading, storageKey]);
  const toggleFavourite = (slug: string) => {
    if (!savedReady || authLoading) return;
    const next = toggleSavedGame(savedRef.current, slug);
    savedRef.current=next;
    setSaved(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
  };
  const gridSport = gridSportOrDefault(prefs.sport);
  const navigate = Route.useNavigate();
  const setFilter = (category: ArcadeFilter) => void navigate({search: q ? {category, q} : {category}, resetScroll: false});
  const setQ = (value: string) => void navigate({search: {category: filter, q: value}, replace: true, resetScroll: false});
  const offlineOnly = filter === "offline";
  const practice = practiceMatches(filter,q,saved);
  const duels=filter==="live"?practiceMatches("new",q,saved).filter(g=>g.href.includes("circuit.html")):[];

  const modes = useMemo(() => {
    if (offlineOnly) return [];
    return (data ?? []).filter((m) => {
      const art = (Object.hasOwn(GAME_ART,m.slug) ? GAME_ART[m.slug] : undefined) ?? FALLBACK_ART;
      const isPro = m.access_tier === "pro";
      const guide = arcadeGuide(m.slug);
      const passes =
        filter === "all" ||
        (filter === "saved" && saved.includes(m.slug) && !!arcadeLaunch(m.slug,gridSport)) ||
        (filter === "new" && !!art.isNew) ||
        (filter === "free" && m.access_tier === "free") ||
        (filter === "pro" && isPro) ||
        ((filter === "solo" || filter === "board" || filter === "local" || filter === "live") && !!guide?.styles.includes(filter));
      return (
        passes &&
        gameMatchesSearch(q,m.name,m.description,m.slug,guide?.tags,guide?.label)
      );
    });
  }, [data, filter, q, saved, gridSport, offlineOnly]);

  const listedCount = new Set((data ?? []).filter((m) => arcadeLaunch(m.slug,gridSport) && (m.access_tier === "free" || m.access_tier === "pro")).map(m => m.slug)).size;
  const filtersActive = filter !== "all" || q.trim().length > 0;
  const catalogueFailed = isError && !data;
  const clearFilters = () => void navigate({search: {}, resetScroll: false});

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Fanzeno arcade</p>
          <h1 className="mt-3 text-5xl">Game centre</h1>
          <p className="mt-3 max-w-lg text-sm text-muted-foreground">
            {listedCount > 0 ? `Explore ${listedCount} listed arcade modes` : "Explore the arcade"}, from
            verified questions to casual practice puzzles.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link to="/arcade/rules">
            <BookOpen className="size-4" /> <span className="hidden sm:inline">How to play</span>
            <span className="sm:hidden">Rules</span>
          </Link>
        </Button>
      </div>

      {["all","offline","local","new","free","solo"].includes(filter) && (
        <SportsStudio local={filter==="local"} query={q.trim()}/>
      )}
      <nav className="play-lanes" aria-label="Play options">
        <Link to="/play/$sport" params={{sport:gridSport}} className="play-lane"><Gamepad2 aria-hidden/><span><strong>Daily 9</strong><small>One puzzle · solo sports grid</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/modes/$sport" params={{sport:gridSport}} className="play-lane"><Gamepad2 aria-hidden/><span><strong>Grid battles</strong><small>Solo vs CPU or pass &amp; play</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/arcade" search={{category:"local"}} className="play-lane"><Users aria-hidden/><span><strong>Same-device games</strong><small>Choose a game for friends on one device</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/arcade" search={{category:"offline"}} className="play-lane"><WifiOff aria-hidden/><span><strong>Offline practice</strong><small>Studio & practice · Play after download</small></span><ArrowRight aria-hidden/></Link>
        <Link to="/compete" className="play-lane"><Users/><span><strong>Private arena</strong><small>Clubs, leagues and challenges</small></span><ArrowRight/></Link>
        <Link to="/arcade/rooms" className="play-lane"><Users /><span><strong>Online rooms</strong><small>Host, join by code or find a match</small></span><ArrowRight /></Link>
      </nav>
      {!authLoading&&!offlineOnly&&<LocalPracticeResume key={user?.id??"guest"} accountId={user?.id}/>}
      {user && !authLoading && !offlineOnly && <ArcadeProgress key={user.id} userId={user.id} compact />}
      <TopAdBanner placement="arcade" />
      <SideAdRail placement="arcade" />

      {/* Filter bar */}
      <div className="relative z-10 -mx-4 mt-6 border-y border-border bg-background/85 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div
            role="group"
            aria-label="Filter arcade games"
            className="fz-filters"
          >
            {GAME_FILTERS.map((f) => {
              const on = f.key === filter;
              const FilterIcon=categoryIcons[f.key];
              return (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.key)}
                  className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                    on
                      ? f.key === "pro"
                        ? "border-gold bg-gold text-gold-foreground"
                        : "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <FilterIcon aria-hidden className="size-5" />
                  {f.label}
                </button>
              );
            })}
          </div>
          <label className="relative block w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              maxLength={120}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search games"
              aria-label="Search games"
              className="h-11 w-full rounded-xl border border-border bg-surface/60 pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary"
            />
          </label>
        </div>
      </div>

      {filter === "saved" && <p role="status" className="mt-3 text-sm text-muted-foreground">{!savedReady ? "Loading saved games…" : storageError ? "Saved games are available for this session only. Device storage is unavailable." : "Your saved games are kept on this device for the current account or guest. They do not sync between devices."}</p>}
      {membershipError && <div role="alert" className="panel mt-5 flex flex-wrap items-center justify-between gap-3 p-4 text-sm">Membership verification unavailable. Free games are still available.<Button variant="outline" onClick={retryMembership}>Retry membership</Button></div>}
      {!pro && !membershipLoading && !membershipError && (
        <Link
          to="/upgrade"
          className="mt-5 flex items-center gap-3 rounded-2xl border border-gold/40 bg-gold/8 p-4 text-xs text-gold/90 hover:border-gold"
        >
          <Gem className="size-4 shrink-0 text-gold" />
          <span>
            <span className="font-black uppercase tracking-[0.14em]">Fanzeno Pro</span> includes
            premium arcade modes for existing members. New lifetime purchases are coming soon.
          </span>
          <ArrowRight className="ml-auto size-4 shrink-0" />
        </Link>
      )}

      {(offlineOnly || (!catalogueFailed && !isLoading) || (filter==="saved"&&practice.length>0)) && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="text-xs font-semibold text-muted-foreground">
            Showing {modes.length + practice.length + duels.length} of {filter === "saved" ? savedCatalogueCount(data??[],saved,gridSport) : OFFLINE_PRACTICE.length + (offlineOnly ? 0 : (data?.length ?? 0))} {filter === "saved" ? "saved games" : offlineOnly ? "offline games" : "games"}
          </p>
          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-bold text-primary hover:bg-primary/10"
            >
              <X className="size-4" aria-hidden /> Clear filters
            </button>
          )}
        </div>
      )}

      {!offlineOnly && catalogueFailed && (
        <div role="alert" className="panel mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
            <div>
              <p className="font-semibold">Couldn&apos;t load the arcade catalogue</p>
              <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again. Your game progress hasn&apos;t been changed. You can still open the two offline practice games without the catalogue.</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="outline" className="min-h-11" disabled={isFetching} onClick={() => void refetch()}>
              <RefreshCw className="size-4" aria-hidden /> Try again
            </Button>
            <Button asChild className="min-h-11">
              <Link to="/arcade" search={{category:"offline"}}>Offline practice <ArrowRight className="size-4" aria-hidden /></Link>
            </Button>
          </div>
        </div>
      )}
      {!offlineOnly && isError && data && (
        <p role="status" className="mt-3 text-xs text-gold">Unable to refresh right now. Showing the last loaded games.</p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {duels.map(({slug,title,href})=><a className="panel fz-practice p-5 hover:border-primary" key={slug} href={"/arcade/rooms?circuit="+href.split("=")[1]}><div className="fz-art"><img alt="" src={"/practice/"+practiceArt[slug][1]+".svg"}/></div><h2 className="mt-4 text-3xl">{title}</h2><p className="my-3 text-muted-foreground">2 players · 3 rounds · Circuit XP</p><strong className="text-primary">Live duel →</strong></a>)}
        {practice.map(({slug,title,href,description}) => {
          const [Icon,image]=practiceArt[slug];
          const circuit=href.includes("circuit.html");
          const favourite=saved.includes(slug);
          return <div key={slug} className="flex min-w-0 flex-col gap-1">
            <a href={circuit&&filter==="local"?href+"&local=1":href} className="fz-practice panel group flex flex-1 flex-col gap-3 border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-5 hover:border-primary">
              <div className="flex items-center justify-between gap-2 text-sm font-semibold text-primary"><Icon className="size-5" aria-hidden/>{circuit?"1–2 players · Local XP":"Offline practice"}</div>
              <div className={"fz-art "+image}>{image?<img src={"/practice/"+image+".svg"} alt="" />:<Icon aria-hidden className="size-20 text-primary"/>}</div>
              <h2 className="font-display text-3xl">{title}</h2>
              <p className="flex-1 text-sm text-muted-foreground">{description}</p>
              <span className="flex items-center justify-between font-bold">{circuit&&filter==="local"?"Pass & play":"Play free"} <ArrowRight className="size-4" aria-hidden/></span>
            </a>
            <Link to="/arcade/rules" hash={slug} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium text-primary hover:underline"><BookOpen className="size-4" aria-hidden/>How to play {title}</Link>
            <Button type="button" variant="ghost" disabled={!savedReady||authLoading} aria-pressed={favourite} aria-label={(favourite?"Remove ":"Save ")+title} className="min-h-11 justify-start" onClick={()=>toggleFavourite(slug)}><Heart aria-hidden className={favourite?"size-4 fill-primary text-primary":"size-4"}/>{favourite?"Saved":"Save game"}</Button>
          </div>;
        })}
        {!offlineOnly && isLoading && !data &&
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="panel h-72 motion-safe:animate-pulse" aria-hidden />
          ))}
        {modes.map((mode) => {
          const art = (Object.hasOwn(GAME_ART,mode.slug) ? GAME_ART[mode.slug] : undefined) ?? FALLBACK_ART;
          const isPro = mode.access_tier === "pro";
          const route = arcadeLaunch(mode.slug,gridSport);
          const guide = arcadeGuide(mode.slug);
          const access=accessDecision(mode.access_tier,!!route,pro,membershipLoading,membershipError);
          const locked = access==="membership"||access==="checking"||access==="retry";
          const playable = access!=="unavailable";
          const secondary=secondaryArcadeLaunch(mode.slug);
          const players =
            mode.min_players === mode.max_players
              ? `${mode.min_players} player${mode.min_players === 1 ? "" : "s"}`
              : `${mode.min_players}–${mode.max_players} players`;
          const GameIcon = art.icon;

          const body = (
            <>
              <span className="relative block aspect-[3/2] overflow-hidden bg-gradient-to-br bg-surface-strong">
                <span className={`absolute inset-0 bg-gradient-to-br ${TONE_GRADIENT[art.tone]}`} />
                <img
                  src={art.art}
                  alt=""
                  width={768}
                  height={512}
                  loading="lazy"
                  className={`absolute inset-0 size-full object-cover opacity-95 motion-safe:transition-transform motion-safe:duration-500 ${
                    playable ? "motion-safe:group-hover:scale-105" : "saturate-50"
                  }`}
                />
                <span className="absolute bottom-2 right-3 z-10 grid size-8 place-items-center rounded-full border border-white/15 bg-background/80">
                  <GameIcon className={`size-4 ${TONE_TEXT[art.tone]}`} />
                </span>
                <span className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-card to-transparent" />
                <span className="absolute left-3 top-3 flex gap-1.5">
                  {art.isNew && (
                    <Badge tone="primary">
                      <Sparkles className="size-3" /> New
                    </Badge>
                  )}
                  {isPro && (
                    <Badge tone="gold">
                      <Gem className="size-3" /> Pro
                    </Badge>
                  )}
                  {!playable && <Badge tone="muted">Unavailable</Badge>}
                </span>
                {locked && (
                  <span className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-background/70 text-gold backdrop-blur">
                    <Lock className="size-4" />
                  </span>
                )}
              </span>
              <span className="flex flex-1 flex-col p-4 pt-2">
                <span className="font-display text-2xl leading-none tracking-wide">
                  {mode.name}
                </span>
                <span className="mt-1.5 line-clamp-2 flex-1 text-xs text-muted-foreground">
                  {mode.description}
                </span>
                <span className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" /> {players}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" /> {art.time}
                  </span>
                  <span>{guide?.label ?? art.kindLabel}</span>
                </span>
                <span
                  className={`mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-xs font-black uppercase tracking-[0.16em] transition-colors ${
                    !playable
                      ? "bg-surface-strong text-muted-foreground"
                      : locked
                        ? "bg-gold text-gold-foreground group-hover:brightness-110"
                        : "bg-primary text-primary-foreground group-hover:brightness-110"
                  }`}
                >
                  {!playable ? (
                    "Not available"
                  ) : locked ? (
                    <>
                      <Gem className="size-3.5" /> {access==="checking" ? "Checking membership" : access==="retry" ? "Retry membership above" : "Pro members only"}
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5 fill-current" /> {secondary?.kind === "online" ? "Same-device setup" : mode.slug === "connect-four" ? "Play vs CPU" : mode.slug === "tic-tac-toe" ? "Open grid battle" : "Open game"}
                    </>
                  )}
                </span>
              </span>
            </>
          );

          const cls = `game-card group relative flex flex-col overflow-hidden p-0 text-left transition-all ${
            playable
              ? "motion-safe:hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl hover:shadow-black/40 motion-safe:active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary"
              : "opacity-75"
          }`;
          if (!route || !playable) {
            return (
              <div key={mode.slug} className={cls} aria-disabled>
                {body}
              </div>
            );
          }
          const card = access==="checking" || access==="retry" ? (
              <div className={cls+" flex-1"} aria-disabled>{body}</div>
            ) : access==="membership" ? (
              <Link to="/upgrade" className={cls + " hover:border-gold/60 flex-1"}>{body}</Link>
            ) : "params" in route ? (
              <Link {...route} className={cls + " flex-1"}>{body}</Link>
            ) : "search" in route ? (
              <Link to={route.to} search={route.search as never} className={cls + " flex-1"}>{body}</Link>
            ) : (
              <Link to={route.to} className={cls + " flex-1"}>{body}</Link>
            );
          const favourite = saved.includes(mode.slug);
          return <div key={mode.slug} className="flex min-w-0 flex-col gap-1">
            {card}
            {access==="play"&&secondary?.kind==="same-device"&&<Link to="/arcade/connect-four" search={{session:"local",game:secondary.game}} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-primary hover:underline"><Users className="size-4" aria-hidden/>{secondary.label}</Link>}
            {access==="play"&&secondary?.kind==="online"&&<Link to="/arcade/rooms" search={{mode:secondary.mode}} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-primary hover:underline"><Radio className="size-4" aria-hidden/>{secondary.label}</Link>}
            {guide&&<Link to="/arcade/rules" hash={mode.slug} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium text-primary hover:underline"><BookOpen className="size-4" aria-hidden/> How to play {mode.name}</Link>}
            <Button type="button" variant="ghost" disabled={!savedReady || authLoading} aria-pressed={favourite} aria-label={(favourite ? "Remove " : "Save ") + mode.name} className="min-h-11 justify-start text-muted-foreground hover:text-primary" onClick={()=>toggleFavourite(mode.slug)}>
              <Heart className={favourite ? "size-4 fill-primary text-primary" : "size-4"} aria-hidden /> {favourite ? "Saved" : "Save game"}
            </Button>
          </div>;
        })}
        {(offlineOnly || (!isLoading && !catalogueFailed)) && practice.length + modes.length + duels.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-border p-8 text-center sm:p-10">
            <p className="font-display text-2xl text-foreground">
              {filtersActive ? "No matching games" : "No games are available right now"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {filter === "saved" ? "Save a game or offline practice from the arcade to find it here next time." : filtersActive ? "Try another category or clear your search." : "The arcade catalogue is empty. Please check back later."}
            </p>
            {filtersActive && (
              <Button type="button" variant="outline" className="mt-4" onClick={clearFilters}>
                Show all games
              </Button>
            )}
          </div>
        )}
      </div>


    </div>
  );
}

function Badge({
  tone,
  children,
}: {
  tone: "primary" | "gold" | "muted";
  children: React.ReactNode;
}) {
  const cls =
    tone === "gold"
      ? "border-gold/50 bg-gold/90 text-gold-foreground"
      : tone === "primary"
        ? "border-primary/50 bg-primary/90 text-primary-foreground"
        : "border-border bg-background/80 text-muted-foreground";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.55rem] font-black uppercase tracking-[0.16em] backdrop-blur ${cls}`}
    >
      {children}
    </span>
  );
}
