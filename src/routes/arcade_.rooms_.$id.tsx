import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, ChevronLeft, Clock, Share2, Eye, Lock, Play, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useEntitlements } from "@/lib/entitlements";
import { fetchCompetitions, fetchSports, groupCompetitions } from "@/lib/fanzeno";
import { SportPicker } from "@/components/game/SportPicker";
import { FairnessNote } from "@/components/game/ArcadeSetup";
import { fetchRoom, fetchRoomPlayers, modeName } from "@/lib/arcadeQuiz";
import { arcadeRoomAction, type ArcadeRoomInput } from "@/lib/arcadeRooms.functions";
import { Avatar, AvatarPicker } from "@/components/game/AvatarPicker";
import { RoomQuickChat } from "@/components/game/RoomQuickChat";
import { ConnectionBanner, PresenceDot } from "@/components/game/RoomPresence";
import { useArcadePresence } from "@/hooks/useArcadePresence";
import { canEditRoomSeat, isArcadeRoomComplete, isRoomSeatReady } from "@/lib/roomLifecycle";
import { canResumeRoom, createActionGate } from "@/lib/resumePlay";
import { parseRoomLaunch } from "@/lib/playerJourney";

export const Route = createFileRoute("/arcade_/rooms_/$id")({
  head: () => ({
    meta: [
      { title: "Private arcade room — Fanzeno" },
      {
        name: "description",
        content:
          "Waiting room for a private Fanzeno arcade match. Pick your subject, mark ready, and the host starts.",
      },
      { property: "og:title", content: "Private arcade room — Fanzeno" },
      { property: "og:description", content: "Private realtime sports quiz room." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RoomLobby,
});

function RoomLobby() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  return <RoomLobbySession key={`${id}:${user?.id ?? "guest"}`} />;
}

function RoomLobbySession() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, loading } = useAuth();
  const { pro } = useEntitlements();
  const {
    data: room,
    isLoading: roomLoading,
    isError: roomError,
    refetch: retryRoom,
  } = useQuery({
    queryKey: ["arcade-room", id, user?.id],
    queryFn: () => fetchRoom(id),
    enabled: !!user,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return isArcadeRoomComplete(status) || status === "cancelled" ? false : 8_000;
    },
  });
  const completed = isArcadeRoomComplete(room?.status);
  const liveRoom = room?.status === "lobby" || room?.status === "active";
  const {
    data: players = [],
    isPending: playersPending,
    isError: playersError,
    refetch: retryPlayers,
  } = useQuery({
    queryKey: ["arcade-room-players", id, user?.id, completed],
    queryFn: () => fetchRoomPlayers(id),
    enabled: !!user && (liveRoom || completed),
    refetchInterval: liveRoom ? 8_000 : false,
  });
  const { data: sports = [] } = useQuery({ queryKey: ["sports"], queryFn: fetchSports, enabled: room?.status === "lobby" });
  const { data: competitions = [] } = useQuery({
    queryKey: ["competitions"],
    queryFn: fetchCompetitions,
    enabled: room?.status === "lobby",
  });
  const [busy, setBusy] = useState(false);
  const [actionGate] = useState(createActionGate);
  const me = players.find((p) => p.user_id === user?.id);
  const reserved = !playersPending && !playersError && canResumeRoom(room?.status, me?.status);
  const presence = useArcadePresence(user && reserved ? id : undefined, user?.id);
  const isHost = room?.host_id === user?.id;
  const max = room?.settings?.max_players ?? 4;

  const launch = (mode: string) => {
    if (mode === "sports-mastermind")
      void navigate({ to: "/arcade/mastermind", search: { room: id }, replace: true });
    else
      void navigate({
        to: "/arcade/quiz-race",
        search: { game: mode === "quiz-ludo" ? "ludo" : "snakes", room: id },
        replace: true,
      });
  };

  useEffect(() => {
    if (!user || !liveRoom) return;
    const refresh = () => {
      void qc.invalidateQueries({ queryKey: ["arcade-room-players", id] });
      void qc.invalidateQueries({ queryKey: ["arcade-room", id] });
    };
    const channel = supabase
      .channel(`arcade-room-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "arcade_room_players", filter: `room_id=eq.${id}` },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "arcade_rooms", filter: `id=eq.${id}` },
        () => {
          refresh();
          // Re-fetch room and membership before launching; a realtime event is not proof of a seat.
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user, liveRoom]);

  useEffect(() => {
    if (room?.status === "active" && reserved) launch(room.mode_slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.status, room?.mode_slug, reserved]);

  const act = async (data: ArcadeRoomInput): Promise<boolean> => {
    if (!user || !reserved || !actionGate.acquire()) return false;
    setBusy(true);
    try {
      await arcadeRoomAction({ data });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["arcade-room-players", id] }),
        qc.invalidateQueries({ queryKey: ["arcade-room", id] }),
        qc.invalidateQueries({ queryKey: ["resume-rooms", user.id] }),
      ]);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Room update failed");
      return false;
    } finally {
      actionGate.release();
      setBusy(false);
    }
  };

  const shareInvite = async () => {
    if (!room) return;
    const url = new URL("/arcade/rooms", window.location.origin);
    url.searchParams.set("code", room.code);
    if (navigator.share) {
      try {
        await navigator.share({title: "Fanzeno room", text: `Join my ${modeName(room.mode_slug)} game · ${room.code}`, url: url.href});
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      toast.success(`Invite link copied · ${room.code}`);
    } catch {
      toast(`Share room code ${room.code}`);
    }
  };

  if (!loading && !user) {
    return (
      <Shell title="Private room">
        <div className="panel mt-6 p-5">
          <p className="text-sm text-muted-foreground">Sign in to take your seat in this room.</p>
          <Button asChild className="mt-4">
            <Link to="/auth" search={{ next: `/arcade/rooms/${id}` }}>
              Sign in
            </Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (loading || (user && roomLoading && !room)) {
    return (
      <Shell title="Private room">
        <div role="status" className="panel mt-6 p-5 text-sm text-muted-foreground">
          Loading room…
        </div>
      </Shell>
    );
  }

  if (user && roomError && !room) {
    return (
      <Shell title="Connection issue">
        <div role="alert" className="panel mt-6 p-5">
          <p className="text-sm">Couldn&apos;t load this room. Your seat has not been changed.</p>
          <Button variant="outline" className="mt-4" onClick={() => void retryRoom()}>
            Retry loading room
          </Button>
        </div>
      </Shell>
    );
  }

  if (user && !room) {
    return (
      <Shell title="Room unavailable">
        <div className="panel mt-6 p-5">
          <p className="text-sm text-muted-foreground">
            This room no longer exists or isn&apos;t available to your account.
          </p>
          <Button asChild className="mt-4"><Link to="/arcade/rooms">Browse rooms</Link></Button>
        </div>
      </Shell>
    );
  }

  if (room && (completed || room.status === "cancelled")) {
    return (
      <Shell title={completed ? "Match results" : "Room cancelled"}>
        <section className="panel mt-6 p-5">
          <h2 className="text-2xl">{modeName(room.mode_slug)}</h2>
          <p className="text-sm text-muted-foreground">Room {room.code}</p>
          {completed && (
            playersError ? (
              <div className="mt-4" role="alert">
                <p>Couldn’t load the final scores.</p>
                <Button variant="outline" className="mt-2" onClick={() => void retryPlayers()}>Retry scores</Button>
              </div>
            ) : playersPending ? (
              <p role="status" className="mt-4">Loading final scores…</p>
            ) : players.length ? (
              <ul aria-label="Final scores by player" className="mt-4 divide-y divide-border">
                {players.map(player => (
                  <li key={player.user_id} className="flex items-center gap-3 py-3">
                    <Avatar id={player.avatar_id} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold">{player.display_name}{player.user_id === user?.id && " (you)"}</p>
                      <p className="text-sm text-muted-foreground">{player.correct_answers} correct</p>
                    </div>
                    <strong className="shrink-0 text-primary">{player.points} pts</strong>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4">No final scores are available for this room.</p>
          )}
        </section>
        <div className="mt-4 flex flex-wrap gap-3">
          {completed && me && !playersError && <Button asChild><Link to="/arcade/rooms" search={parseRoomLaunch({mode:room.mode_slug,difficulty:room.difficulty,players:room.settings?.max_players})}>Play again with same setup</Link></Button>}
          <Button variant={completed && me ? "outline" : "default"} asChild><Link to="/arcade/rooms">Browse rooms</Link></Button>
          <Button variant="outline" asChild><Link to="/profile">Player profile</Link></Button>
        </div>
      </Shell>
    );
  }

  if (liveRoom && (playersPending || playersError || !reserved)) {
    return <Shell title="Private room"><section className="panel mt-6 p-5">
      {playersPending ? <p role="status">Checking your reserved seat…</p> : playersError ? <div role="alert"><p>Could not verify your seat. No room action was taken.</p><Button className="mt-3" onClick={() => void retryPlayers()}>Retry seat check</Button></div> : <><p>This account has no active reserved seat in this room.</p>{room?.status === "lobby" && <Button asChild className="mt-3"><Link to="/arcade/rooms" search={{ code: room.code }}>Join with room code</Link></Button>}</>}
      <Link to="/arcade/rooms" className="mt-3 inline-flex min-h-11 items-center text-primary underline">Back to rooms</Link>
    </section></Shell>;
  }
  if (room?.status === "active" && reserved) return <Shell title="Resuming match"><p role="status" className="panel mt-6 p-5">Opening your reserved match…</p></Shell>;

  const myCategories = me?.sport_id
    ? groupCompetitions(competitions.filter((c) => c.sport_id === me.sport_id))
    : [];

  return (
    <Shell title={room ? modeName(room.mode_slug) : "Private room"}>
      <ConnectionBanner status={presence.myStatus} />
      {user && me && me.status !== "disconnected" && room?.status === "lobby" && <RoomQuickChat key={id} roomId={id} userId={user.id} players={players} />}
      {playersError && (
        <div role="alert" className="panel mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">Player seats could not be refreshed. Recheck before starting.</p>
          <Button variant="outline" size="sm" onClick={() => void retryPlayers()}>
            Retry player list
          </Button>
        </div>
      )}
      <div className="panel mt-6 flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[0.58rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Room code
          </p>
          <p className="font-display text-4xl tracking-[0.18em]">{room?.code ?? "……"}</p>
        </div>
        <Button variant="outline" onClick={() => void shareInvite()} disabled={!room}>
          <Share2 className="size-4" /> Invite
        </Button>
      </div>

      <div className="mt-4 flex items-center justify-between text-[0.62rem] font-black uppercase tracking-[0.16em]">
        <span className="text-primary">● Waiting for players</span>
        <span className="text-muted-foreground">
          {players.length}/{max}
        </span>
      </div>

      <div className="mt-3 space-y-2">
        {Array.from({ length: max }, (_, seat) => {
          const p = players.find((x) => x.seat === seat);
          if (!p) {
            return (
              <div
                key={seat}
                className="flex items-center gap-3 rounded-2xl border border-dashed border-border p-3 opacity-70"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-surface">
                  <UserPlus className="size-4 text-muted-foreground" />
                </span>
                <div>
                  <p className="text-sm font-bold">Open seat {seat + 1}</p>
                  <p className="text-xs text-muted-foreground">Waiting for an invited player…</p>
                </div>
              </div>
            );
          }
          const ready = isRoomSeatReady(p.status, p.sport_id);
          const sportName = sports.find((s) => s.id === p.sport_id)?.name ?? "All sports";
          return (
            <div
              key={seat}
              className={`panel flex items-center gap-3 p-3 ${ready ? "border-primary/60" : ""}`}
            >
              <Avatar id={p.avatar_id} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <PresenceDot status={presence.byUser.get(p.user_id)} />
                  <span className="truncate">{p.display_name}</span>
                  {p.user_id === room?.host_id && (
                    <span className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[0.5rem] font-black uppercase tracking-[0.16em] text-gold">
                      Host
                    </span>
                  )}
                  {p.user_id === user?.id && (
                    <span className="text-[0.55rem] uppercase tracking-[0.14em] text-muted-foreground">
                      you
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {sportName} ·{" "}
                  {p.category_key
                    ? myCategoryLabel(competitions, p.sport_id, p.category_key)
                    : "All categories"}
                </p>
              </div>
              <span
                className={`grid size-8 place-items-center rounded-full ${ready ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}
              >
                {ready ? <Check className="size-4" /> : <Clock className="size-4" />}
              </span>
            </div>
          );
        })}
      </div>

      {me && (
        <fieldset disabled={!canEditRoomSeat(me.status, me.sport_id, room?.status, busy)} className="panel mt-4 p-4 disabled:opacity-75">
          <p className="text-[0.58rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Your seat
          </p>
          <AvatarPicker
            value={me.avatar_id}
            pro={pro}
            onChange={(avatarId) => void act({ action: "settings", roomId: id, avatarId })}
          />
          <p className="mt-3 text-[0.58rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Your subject
          </p>
          <div className="mt-2">
            <SportPicker
              sports={sports}
              value={sports.find((s) => s.id === me.sport_id)?.slug ?? ""}
              onChange={(slug) => {
                const picked = sports.find((s) => s.slug === slug);
                if (picked)
                  void act({
                    action: "settings",
                    roomId: id,
                    sportId: picked.id,
                    categoryKey: null,
                  });
              }}
              compact
            />
          </div>
          {myCategories.length > 0 && (
            <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => void act({ action: "settings", roomId: id, categoryKey: null })}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.58rem] font-bold uppercase tracking-[0.1em] ${
                  !me.category_key
                    ? "border-gold bg-gold/15 text-foreground"
                    : "border-border text-muted-foreground"
                }`}
              >
                All categories
              </button>
              {myCategories.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => void act({ action: "settings", roomId: id, categoryKey: g.key })}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.58rem] font-bold uppercase tracking-[0.1em] ${
                    me.category_key === g.key
                      ? "border-gold bg-gold/15 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          {isRoomSeatReady(me.status, me.sport_id) ? (
            <p className="mt-3 text-xs text-gold">You&apos;re ready. Unmark ready before changing your sport or avatar.</p>
          ) : !me.sport_id ? (
            <p className="mt-3 text-xs text-gold">Choose your sport to finish setting up your seat.</p>
          ) : null}
          <FairnessNote />
        </fieldset>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
        <Eye className="mt-0.5 size-4 shrink-0 text-gold" />
        Players see the live question and scoreboard, but only the active player&apos;s
        device can submit an answer.
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button
          variant={isRoomSeatReady(me?.status, me?.sport_id) ? "default" : "outline"}
          className="flex-1 font-bold uppercase tracking-[0.14em]"
          disabled={!me || busy || playersError || room?.status !== "lobby" || !me?.sport_id}
          onClick={() => void act({ action: "ready", roomId: id, ready: me?.status !== "ready" })}
        >
          <Check className="size-4" /> {isRoomSeatReady(me?.status, me?.sport_id) ? "Ready · change" : !me?.sport_id ? "Choose your sport first" : "Mark me ready"}
        </Button>
        {isHost && (
          <Button
            className="flex-1 font-bold uppercase tracking-[0.14em]"
            disabled={busy || playersError || room?.status !== "lobby" || players.length < 2 || players.some((p) => !isRoomSeatReady(p.status, p.sport_id))}
            onClick={() => void act({ action: "start", roomId: id })}
          >
            <Play className="size-4" /> Start match
          </Button>
        )}
      </div>
      <Button
        variant="ghost"
        className="mt-2 w-full text-muted-foreground"
        disabled={busy || !reserved}
        onClick={async () => {
          if (await act({ action: "leave", roomId: id })) {
            void navigate({ to: "/arcade/rooms" });
          }
        }}
      >
        Leave room
      </Button>
    </Shell>
  );
}

function myCategoryLabel(
  competitions: Array<{
    sport_id: string;
    category_key: string | null;
    category_label: string | null;
  }>,
  sportId: string | null,
  key: string,
) {
  return (
    competitions.find((c) => c.sport_id === sportId && c.category_key === key)?.category_label ??
    key
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back" asChild>
          <Link to="/arcade/rooms">
            <ChevronLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <p className="eyebrow">Private arcade room</p>
          <h1 className="mt-1 text-3xl">{title}</h1>
        </div>
        <Lock className="size-5 text-primary" />
      </div>
      {children}
    </div>
  );
}
