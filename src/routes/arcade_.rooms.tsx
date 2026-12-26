import {CircuitLive} from "@/components/arcade/CircuitLive";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Brain,
  ChevronLeft,
  Dices,
  Gem,
  Radio,
  Search,
  ShieldCheck,
  TrendingUp,
  ArrowRight,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip, Label } from "@/components/game/ArcadeSetup";
import { ResumePlay } from "@/components/game/ResumePlay";
import { createActionGate } from "@/lib/resumePlay";
import { DIFFICULTIES, fetchSports } from "@/lib/fanzeno";
import { createMatchmakingSearch } from "@/lib/matchmakingSearch";
import { arcadeRoomAction } from "@/lib/arcadeRooms.functions";
import { useAuth } from "@/hooks/useAuth";
import { useEntitlements } from "@/lib/entitlements";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { parseRoomLaunch, roomReturnPath, type RoomLaunch, type RoomMode } from "@/lib/playerJourney";

import {gameIds,type Game} from "@/lib/circuitDuel";
type Search = RoomLaunch & { code?: string; circuit?: Game; pack?:number };
const studioSearch=(value:unknown)=>gameIds.find(id=>id===value);

export const Route = createFileRoute("/arcade_/rooms")({
  validateSearch: (raw: Record<string, unknown>): Search => ({
    ...parseRoomLaunch(raw),
    ...(studioSearch(raw["circuit"])?{circuit:studioSearch(raw["circuit"])!}:{}),
    ...(/^\d{1,3}$/.test(String(raw["pack"]))?{pack:Number(raw["pack"])}:{}),
    ...(typeof raw["code"] === "string" && raw["code"] ? { code: raw["code"].toUpperCase() } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Online arcade rooms — Fanzeno" },
      {
        name: "description",
        content:
          "Host or join a private realtime room for Quiz Ludo, Snakes & Ladders or Sports Mastermind. Server-checked answers, 2–4 players.",
      },
      { property: "og:title", content: "Online arcade rooms — Fanzeno" },
      {
        property: "og:description",
        content: "Private realtime sports quiz rooms with server-checked answers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RoomsPage,
});

const MODES = [
  {
    slug: "quiz-snakes-ladders",
    name: "Snakes & Ladders",
    icon: TrendingUp,
    pro: false,
    tone: "text-primary bg-primary/12",
  },
  { slug: "quiz-ludo", name: "Quiz Ludo", icon: Dices, pro: true, tone: "text-gold bg-gold/12" },
  {
    slug: "sports-mastermind",
    name: "Sports Mastermind",
    icon: Brain,
    pro: true,
    tone: "text-gold bg-gold/12",
  },
] as const;

function RoomsPage(){
 const {circuit,pack}=Route.useSearch();
 return circuit?<CircuitLive game={circuit} initialPack={pack}/>:<StandardRooms/>;
}
function StandardRooms() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { pro, loading: membershipLoading, error: membershipError, retry: retryMembership } = useEntitlements();
  const { code: invited, sport: requestedSport, difficulty: requestedDifficulty, mode: requestedMode, players: requestedPlayers } = Route.useSearch();
  const [chosenMode, setMode] = useState<RoomMode | null>(null);
  const [chosenPlayers, setPlayers] = useState<number | null>(null);
  const mode = chosenMode ?? requestedMode ?? "quiz-snakes-ladders";
  const players = chosenPlayers ?? requestedPlayers ?? 4;
  const { prefs } = useQuizPrefs();
  const [chosenDifficulty, setDifficulty] = useState<number | null>(null);
  const difficulty = chosenDifficulty ?? requestedDifficulty ?? 2;
  const [code, setCode] = useState(invited ?? "");
  const [joinError, setJoinError] = useState("");
  useEffect(() => {
    setCode(invited ?? "");
    setJoinError("");
  }, [invited]);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [actionGate] = useState(createActionGate);
  const [searching, setSearching] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelFailed, setCancelFailed] = useState(false);
  const [chosenSport, setMatchSport] = useState<string | null>(null);
  const matchSport = chosenSport ?? requestedSport ?? prefs.sport;
  const { data: sports = [], isLoading: sportsLoading, isError: sportsError } = useQuery({
    queryKey: ["sports"],
    queryFn: fetchSports,
  });
  const availableSports = sports.filter(sport => sport.enabled);
  const selectedSportId = availableSports.find((sport) => sport.slug === matchSport)?.id ?? null;
  const searchRef = useRef<ReturnType<typeof createMatchmakingSearch> | null>(null);

  const selected = MODES.find((m) => m.slug === mode)!;
  const hostLocked = selected.pro && !pro;

  const create = async () => {
    if (!user || loading || hostLocked || searching || cancelling || cancelFailed || searchRef.current || !actionGate.acquire()) return;
    setBusy("create");
    try {
      const { room } = await arcadeRoomAction({
        data: { action: "create", mode, maxPlayers: players, difficulty },
      });
      if (!room) throw new Error("Room creation could not be confirmed. Check your reserved seats before retrying.");
      await navigate({ to: "/arcade/rooms/$id", params: { id: room.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create room");
    } finally {
      actionGate.release();
      setBusy(null);
    }
  };

  const join = async () => {
    if (loading || searching || cancelling || cancelFailed || searchRef.current || actionGate.isBusy()) return;
    const clean = code.trim().toUpperCase();
    if (!/^FZ-[A-Z0-9]{4}$/.test(clean)) {
      setJoinError("Enter the full room code, for example FZ-9K2P.");
      return;
    }
    setJoinError("");
    if (!user) {
      await navigate({ to: "/auth", search: { next: roomReturnPath(matchSport, difficulty, clean, mode, players) } });
      return;
    }
    if (!actionGate.acquire()) return;
    setBusy("join");
    try {
      const { room } = await arcadeRoomAction({ data: { action: "join", code: clean } });
      if (!room) throw new Error("Room could not be confirmed. Try the code again.");
      await navigate({ to: "/arcade/rooms/$id", params: { id: room.id } });
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : "Could not join room. Please try again.");
    } finally {
      actionGate.release();
      setBusy(null);
    }
  };

  const startRandom = () => {
    if (!user || hostLocked || busy || actionGate.isBusy() || searching || cancelling || cancelFailed || searchRef.current) return;
    if (!selectedSportId) {
      toast.error("Choose a sport before searching for an opponent");
      return;
    }
    // Take a snapshot: the pending match must not switch modes or difficulty
    // while its server ticket is being polled.
    const controller = createMatchmakingSearch({
      poll: () =>
        arcadeRoomAction({
          data: { action: "matchmake", mode, difficulty, sportId: selectedSportId },
        }),
      cancel: () => arcadeRoomAction({ data: { action: "cancel_matchmaking" } }),
      onMatch: (roomId) => {
        searchRef.current = null;
        setSearching(false);
        void navigate({ to: "/arcade/rooms/$id", params: { id: roomId } });
      },
      onError: (error) => {
        if (searchRef.current?.needsCleanup()) setCancelFailed(true);
        else searchRef.current = null;
        setSearching(false);
        toast.error(error instanceof Error ? error.message : "Matchmaking unavailable");
      },
    });
    searchRef.current = controller;
    if (controller.start()) setSearching(true);
  };

  const cancelRandom = async () => {
    const controller = searchRef.current;
    if (!controller || cancelling) return;
    setCancelling(true);
    setSearching(false);
    try {
      await controller.stop();
      if (searchRef.current === controller) searchRef.current = null;
      setCancelFailed(false);
    } catch (error) {
      setCancelFailed(true);
      toast.error(
        error instanceof Error
          ? `Could not cancel matchmaking: ${error.message}`
          : "Could not confirm cancellation; check your connection",
      );
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    return () => {
      // Leaving this screen cannot strand a ticket behind a late RPC response.
      const controller = searchRef.current;
      searchRef.current = null;
      if (controller) void controller.stop().catch(() => undefined);
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back" asChild>
          <Link to="/arcade">
            <ChevronLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <p className="eyebrow">Realtime multiplayer</p>
          <h1 className="mt-1 text-3xl">Arcade rooms</h1>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[0.58rem] font-black uppercase tracking-[0.16em] text-destructive">
          <Radio className="size-3" /> Live
        </span>
      </div>

      <Link to="/arcade/rooms" search={{circuit:"final"}} className="panel mt-5 flex items-center gap-3 p-4 hover:border-primary">
        <img src="/practice/oche.svg" alt="" className="size-16"/>
        <span className="flex-1"><strong className="block">Match Circuit · Live duels</strong><small>Nine games · Join with a Circuit code or host your own duel</small></span><ArrowRight aria-hidden/>
      </Link>
      <nav className="fz-room-tabs" aria-label="Room options">
        <a href="#join-room"><ArrowRight aria-hidden/>Join by code</a>
        <a href="#host-room"><Dices aria-hidden/>Host a game</a>
        <a href="#find-rival"><Search aria-hidden/>Find a rival</a>
      </nav>
      {!loading && !user && (
        <div className="panel mt-6 p-5">
          <p className="text-sm text-muted-foreground">
            Rooms reserve a seat for you and keep your question history, so you need to be signed
            in.
          </p>
          <Button asChild className="mt-4">
            <Link to="/auth" search={{ next: roomReturnPath(matchSport, difficulty, code, mode, players) }}>
              Sign in to play online
            </Link>
          </Button>
        </div>
      )}

      {user && !loading && <ResumePlay key={user.id} userId={user.id} roomsOnly />}
      <Link to="/compete" className="mt-5 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4"><ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden/><span className="flex-1"><strong className="block">Two-player tactical rooms</strong><small className="text-muted-foreground">For Connect Four and Tic-Tac-Toe, check private-room availability in the arena.</small></span><ArrowRight className="size-4" aria-hidden/></Link>

      <div id="join-room" className="panel mt-6 scroll-mt-20 p-5">
        <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] text-gold">
          Have an invite?
        </p>
        <h2 className="mt-1 text-2xl">Join with a room code</h2>
        <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={(event) => {
          event.preventDefault();
          if (!loading && !busy && !searching && !cancelling && !cancelFailed) void join();
        }}>
          <input
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase().trim().replace(/^FZ[ ]?([A-Z0-9]{4})$/, "FZ-$1")); setJoinError(""); }}
            aria-invalid={!!joinError}
            aria-describedby={joinError ? "room-join-error" : undefined}
            autoCapitalize="characters" spellCheck={false} maxLength={9}
            placeholder="FZ-9K2P"
            aria-label="Room code"
            className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-background/60 px-4 font-display text-xl tracking-[0.2em] outline-none placeholder:text-muted-foreground focus:border-primary"
          />
          <Button
            className="h-12 px-6 font-bold uppercase tracking-[0.14em]"
            disabled={loading || busy !== null || searching || cancelling || cancelFailed}
            type="submit"
          >
            {busy === "join" ? "Joining…" : user || loading ? "Join" : "Sign in to join"}
          </Button>
        </form>
        {joinError && <p id="room-join-error" role="alert" className="mt-2 text-sm text-destructive">{joinError}</p>}
        <p className="mt-3 text-xs text-muted-foreground">
          Free players can join a Pro host&apos;s invited private game.
        </p>
      </div>

      {requestedMode && <p role="status" className="mt-5 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">Previous game setup loaded. Creating a room starts a fresh match with a new invite code; previous opponents are not automatically added.</p>}
      <h2 id="host-room" className="mt-8 scroll-mt-20 text-3xl">Set up a match</h2>
      <p className="my-3 text-sm text-muted-foreground">Choose a game for a private room or random match. Friends join on their own devices.</p>
      <div className="space-y-2">
        {MODES.map((m) => {
          const Icon = m.icon;
          const on = m.slug === mode;
          return (
            <button
              key={m.slug}
              type="button"
              onClick={() => setMode(m.slug)}
              disabled={busy !== null || searching || cancelling || cancelFailed}
              aria-pressed={on}
              className={`panel flex w-full items-center gap-3 p-3 text-left transition-colors ${on ? "border-primary" : "hover:border-primary/50"}`}
            >
              <span className={`grid size-11 place-items-center rounded-xl ${m.tone}`}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-display text-xl">{m.name}</span>
                  {m.pro && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[0.5rem] font-black uppercase tracking-[0.16em] text-gold">
                      <Gem className="size-2.5" /> Pro host
                    </span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground">
                  2–4 players · own subjects · live spectator view
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <Label>Room size</Label>
      <div className="flex flex-wrap gap-2">
        {[2, 3, 4].map((n) => (
          <Chip key={n} on={players === n} disabled={busy !== null || searching || cancelling || cancelFailed} onClick={() => setPlayers(n)}>
            {n} players
          </Chip>
        ))}
      </div>
      <Label>Difficulty</Label>
      <div className="flex flex-wrap gap-2">
        {DIFFICULTIES.map((d) => (
          <Chip key={d.level} on={difficulty === d.level} disabled={busy !== null || searching || cancelling || cancelFailed} onClick={() => setDifficulty(d.level)}>
            {d.label}
          </Chip>
        ))}
      </div>

      <p className="mt-2 text-sm text-muted-foreground" role="status">{DIFFICULTIES.find(d=>d.level===difficulty)?.description}</p>
      <div id="find-rival" className="mt-5 scroll-mt-20 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <p className="font-semibold">{selected.name} · {DIFFICULTIES.find(d=>d.level===difficulty)?.label}</p>
        <p className="text-sm text-muted-foreground">Private room for {players} players · {selected.pro?"Pro host":"Free host"}</p>
        <a href="#host-room" className="inline-flex min-h-11 items-center text-sm font-bold text-primary">Change setup</a>
      </div>
      <Label>Your sport for random matchmaking</Label>
      <select
        aria-label="Sport for random matchmaking"
        value={matchSport}
        onChange={(event) => setMatchSport(event.target.value)}
        disabled={sportsLoading || sportsError || busy !== null || searching || cancelling || cancelFailed || availableSports.length === 0}
        className="h-12 w-full rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground disabled:opacity-60"
      >
        {!selectedSportId && <option value={matchSport} disabled>{sportsLoading ? "Loading sports…" : "Select an available sport"}</option>}
        {availableSports.map((sport) => (
          <option key={sport.id} value={sport.slug}>{sport.name}</option>
        ))}
      </select>
      {sportsError && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          Sports could not be loaded. Refresh the page to try matchmaking.
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Choose your own sport for ranked answers. Some sports and difficulty levels have limited verified questions.
      </p>

      <p className="mt-6 flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        Questions, turns and answers are controlled by the server. Reconnecting players return to
        their reserved seat.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button
          size="lg"
          variant="secondary"
          disabled={!user || searching || cancelling || cancelFailed || hostLocked || busy !== null || !selectedSportId}
          onClick={startRandom}
          className="font-bold uppercase tracking-[0.12em]"
        >
          <Search className="size-4" /> Find random rival
        </Button>
        {searching || cancelFailed ? (
          <Button
            size="lg"
            variant="outline"
            onClick={() => void cancelRandom()}
            disabled={cancelling}
            className="border-primary/30 text-foreground"
          >
            <Radio className="size-4 motion-safe:animate-pulse" /> {cancelling ? "Stopping…" : cancelFailed ? "Retry cancellation" : "Cancel search"} <X className="ml-auto size-4" />
          </Button>
        ) : (
          <div className="grid place-items-center rounded-xl border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
            Or invite chosen players with a room code
          </div>
        )}
      </div>

      {user && selected.pro && membershipError && <p role="alert" className="mt-4 text-sm">Membership could not be checked. <button type="button" className="min-h-11 text-primary underline" onClick={retryMembership}>Retry membership</button></p>}
      {!loading && !user ? (
        <Button asChild size="lg" className="mt-6 w-full font-bold uppercase tracking-[0.14em]">
          <Link to="/auth" search={{ next: roomReturnPath(matchSport, difficulty, code, mode, players) }}>
            Sign in to host a room <ArrowRight className="size-4" />
          </Link>
        </Button>
      ) : hostLocked ? (
        <Button
          asChild
          size="lg"
          className="mt-6 w-full font-bold uppercase tracking-[0.14em]"
          variant="outline"
        >
          <Link to="/upgrade">
            <Gem className="size-4 text-gold" /> {membershipLoading ? "Checking membership…" : membershipError ? "Verify your membership" : `Existing Pro membership required to host ${selected.name}`}
          </Link>
        </Button>
      ) : (
        <Button
          size="lg"
          className="mt-6 w-full font-bold uppercase tracking-[0.14em]"
          disabled={!user || busy !== null || searching || cancelling || cancelFailed}
          onClick={() => void create()}
        >
          {busy === "create" ? "Creating…" : "Create private room"}{" "}
          <ArrowRight className="size-4" />
        </Button>
      )}
    </div>
  );
}
