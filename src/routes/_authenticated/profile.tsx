import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { Bell, Brain, Flame, Radio, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { modeName } from "@/lib/arcadeQuiz";
import { useEntitlements } from "@/lib/entitlements";
import { Avatar, AvatarPicker } from "@/components/game/AvatarPicker";
import { PhotoAvatarStudio } from "@/components/game/PhotoAvatarStudio";
import { TrainingForm } from "@/components/game/TrainingForm";
import { ArcadeProgress } from "@/components/game/ArcadeProgress";
import { CURRENT_RATING_SEASON } from "@/lib/competitiveHub";
import {ConnectResultPanel} from "@/components/game/ConnectResultPanel";

import {
  DEFAULT_AVATAR_SETTINGS,
  parseAvatarSettings,
  type AvatarSettings,
} from "@/lib/avatarSettings";

const AvatarCustomiser = lazy(() =>
  import("@/components/game/AvatarCustomiser").then((m) => ({ default: m.AvatarCustomiser })),
);

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — Fanzeno" },
      {
        name: "description",
        content:
          "Your Fanzeno ratings, streaks and per-sport form across every grid you've played.",
      },
      { property: "og:title", content: "Your profile — Fanzeno" },
      { property: "og:description", content: "Your Fanzeno ratings, streaks and per-sport form." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfilePage,
});

async function fetchMyStats(userId: string) {
  const [{ data: ratings }, { data: clues }, { data: profile }, { data: abilities }] =
    await Promise.all([
      supabase
        .from("player_ratings")
        .select("rating, played, best_score, streak, sports!inner(name)")
        .eq("season", CURRENT_RATING_SEASON)
        .eq("user_id", userId)
        .order("rating", { ascending: false })
        .throwOnError(),
      supabase.from("clue_attempts").select("solved, score").eq("user_id", userId).throwOnError(),
      supabase
        .from("profiles")
        .select("avatar_preset, avatar_settings, avatar_url")
        .eq("id", userId)
        .maybeSingle()
        .throwOnError(),
      supabase
        .from("player_abilities")
        .select("ability_theta, attempts, category_key, sports!inner(name)")
        .eq("user_id", userId)
        .order("attempts", { ascending: false })
        .throwOnError(),
    ]);
  return {
    ratings: ratings ?? [],
    clues: clues ?? [],
    avatar: profile?.avatar_preset ?? "captain",
    avatarUrl: profile?.avatar_url ?? null,
    avatarSettings: parseAvatarSettings(profile?.avatar_settings),
    abilities: abilities ?? [],
  };
}

function ProfilePage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="mx-auto max-w-xl px-4 py-12">Loading your account…</p>;
  return <ProfileDashboard key={user.id} />;
}

function ProfileDashboard() {
  const { user, displayName } = useAuth();
  const { pro } = useEntitlements();
  const [avatar, setAvatar] = useState("captain");
  const [avatarSettings, setAvatarSettings] = useState<AvatarSettings>(DEFAULT_AVATAR_SETTINGS);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["my-stats", user?.id],
    queryFn: () => fetchMyStats(user!.id),
    enabled: !!user,
  });

  const ratings = data?.ratings ?? [];
  const played = ratings.reduce((sum, r) => sum + r.played, 0);
  const bestStreak = ratings.reduce((max, r) => Math.max(max, r.streak), 0);
  const cluePoints = (data?.clues ?? []).reduce((sum, c) => sum + c.score, 0);
  useEffect(() => {
    if (data?.avatar) setAvatar(data.avatar);
    if (data?.avatarSettings) setAvatarSettings(data.avatarSettings);
  }, [data?.avatar, data?.avatarSettings]);
  const saveAvatar = async (id: string) => {
    setAvatar(id);
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_preset: id })
      .eq("id", user!.id);
    if (error) toast.error(error.message);
    else toast.success("Avatar updated");
  };
  const saveCustomAvatar = async () => {
    setSavingAvatar(true);
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_settings: { ...avatarSettings, preset: avatar } })
      .eq("id", user!.id);
    setSavingAvatar(false);
    if (error) toast.error(error.message);
    else toast.success("Custom avatar saved");
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10">
      <header className="overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-surface-strong via-surface to-background px-5 py-6 shadow-xl sm:p-8">
        <p className="eyebrow">Player dashboard</p>
        <div className="mt-6 flex items-center gap-4">
          {data?.avatarUrl ? (
            <img
              src={data.avatarUrl}
              alt="Your generated avatar"
              className="size-16 shrink-0 rounded-[1.3rem] bg-transparent object-contain shadow-xl"
            />
          ) : (
            <Avatar id={avatar} size={64} />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-4xl sm:text-5xl">{displayName ?? "Fanzeno player"}</h1>
            <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
          </div>
        </div>
        <nav aria-label="Player actions" className="mt-5 flex flex-wrap gap-2">
          <Link className="play-lane" to="/arcade/rooms">
            <Radio />
            Find a room
          </Link>
          <Link className="play-lane" to="/notifications">
            <Bell />
            Inbox &amp; reminders
          </Link>
          <Link className="play-lane" to="/answer-reviews">
            <Brain />
            Answer reviews
          </Link>
        </nav>
      </header>
      {isError && (
        <p className="mt-5 text-sm" role="alert">
          Your stats could not refresh.{" "}
          <button className="min-h-11 text-primary underline" onClick={() => void refetch()}>
            Retry stats
          </button>
        </p>
      )}
      <div className="panel mt-7 grid grid-cols-3 divide-x divide-border/70">
        <Stat value={data ? String(played) : "—"} label="Season grids played" />
        <Stat value={data ? String(bestStreak) : "—"} label="Best current sport streak" />
        <Stat value={data ? String(cluePoints) : "—"} label="Clue points" />
      </div>

      {user && <ArcadeProgress key={user.id} userId={user.id} />}
      {user && <TrainingForm userId={user.id} />}
      {user && (
        <div className="grid items-start gap-x-5 lg:grid-cols-[3fr_2fr]">
          <RecentGrids userId={user.id} />
          <MyRooms userId={user.id} />
        </div>
      )}

      {user && <ClueHistory userId={user.id} />}
      {user && <div className="mt-6"><ConnectResultPanel key={user.id} userId={user.id}/></div>}

      {(data?.abilities.length ?? 0) > 0 && (
        <>
          <h2 className="mt-9 text-2xl">Quiz form</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Calibrated from your server-checked arcade answers. Positive means you beat the field on
            that subject.
          </p>
          <div className="panel mt-4 divide-y divide-border/70">
            {data!.abilities.map((a, i) => (
              <div key={i} className="flex items-center gap-3 px-5 py-3">
                <span className="grid size-9 place-items-center rounded-xl bg-gold/12">
                  <Brain className="size-4 text-gold" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold">
                    {(a.sports as unknown as { name: string }).name}
                  </p>
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    {a.category_key === "all" ? "All categories" : a.category_key} · {a.attempts}{" "}
                    answered
                  </p>
                </div>
                <span
                  className={`font-display text-2xl ${Number(a.ability_theta) >= 0 ? "text-primary" : "text-muted-foreground"}`}
                >
                  {Number(a.ability_theta) >= 0 ? "+" : ""}
                  {Number(a.ability_theta).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="mt-9 text-2xl">Season One sport ratings</h2>
      <div className="panel mt-4 divide-y divide-border/70">
        {data && ratings.length === 0 && (
          <div className="p-8 text-center">
            <Flame className="mx-auto size-7 text-gold" />
            <p className="mt-3 text-sm text-muted-foreground">
              No rated games yet — finish a daily grid to start a rating.
            </p>
          </div>
        )}
        {ratings.map((r) => (
          <div
            key={(r.sports as unknown as { name: string }).name}
            className="flex items-center gap-3 px-5 py-4"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-primary/12">
              <Trophy className="size-4 text-primary" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold">
                {(r.sports as unknown as { name: string }).name}
              </p>
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {r.played} played · best {r.best_score}/9 · streak {r.streak}
              </p>
            </div>
            <span className="font-display text-2xl text-primary">{r.rating}</span>
          </div>
        ))}
      </div>
      {data && (
        <section className="panel mt-6 p-4">
          <button
            type="button"
            className="min-h-11 w-full text-left font-bold"
            aria-expanded={editingAvatar}
            onClick={() => setEditingAvatar(!editingAvatar)}
          >
            {editingAvatar ? "Close avatar studio" : "Customise your avatar"}
          </button>
          {editingAvatar && (
            <>
              {" "}
              <AvatarPicker
                value={avatar}
                pro={pro}
                label="Arcade avatar"
                onChange={(id) => void saveAvatar(id)}
              />
              <Suspense fallback={<p role="status">Loading avatar studio…</p>}>
                <AvatarCustomiser
                  value={avatarSettings}
                  preset={avatar}
                  onChange={setAvatarSettings}
                  onSave={() => void saveCustomAvatar()}
                  saving={savingAvatar}
                />
              </Suspense>
              {user && <PhotoAvatarStudio pro={pro} userId={user.id} settings={avatarSettings} />}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function MyRooms({ userId }: { userId: string }) {
  const [past, setPast] = useState(false);
  const rooms = useInfiniteQuery({
    queryKey: ["my-rooms", userId, past],
    initialPageParam: null as { last_seen_at: string; room_id: string } | null,
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from("arcade_room_players")
        .select(
          "room_id, last_seen_at, points, correct_answers, seat, arcade_rooms!inner(code, mode_slug, status, active_seat)",
        )
        .eq("user_id", userId)
        .in("arcade_rooms.status", past ? ["complete", "finished"] : ["lobby", "active"]);
      if (!past) query = query.neq("status", "disconnected");
      if (pageParam)
        query = query.or(
          `last_seen_at.lt.${pageParam.last_seen_at},and(last_seen_at.eq.${pageParam.last_seen_at},room_id.lt.${pageParam.room_id})`,
        );
      const { data } = await query
        .order("last_seen_at", { ascending: false })
        .order("room_id", { ascending: false })
        .limit(9)
        .throwOnError();
      const items = data.slice(0, 8);
      return { items, next: data.length > 8 ? items[7] : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  const seats = rooms.data?.pages.flatMap((page) => page.items);
  return (
    <section className="panel mt-6 p-5">
      <h2 className="text-2xl">Your rooms</h2>
      <div role="group" aria-label="Room history" className="mt-3 flex flex-wrap gap-2">
        {[false, true].map((value) => (
          <button
            type="button"
            key={String(value)}
            aria-pressed={past === value}
            onClick={() => setPast(value)}
            className="min-h-11 rounded-xl border px-3 text-sm font-semibold aria-pressed:border-primary/50 aria-pressed:bg-primary/15 aria-pressed:text-primary"
          >
            {value ? "Past games" : "Open rooms"}
          </button>
        ))}
      </div>
      {rooms.isPending && (
        <p role="status" className="mt-2 text-sm">
          Looking for your seats…
        </p>
      )}
      {rooms.isError && !rooms.isFetchNextPageError && (
        <button className="min-h-11 text-primary underline" onClick={() => void rooms.refetch()}>
          Couldn’t load your rooms. Retry
        </button>
      )}
      {seats?.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {past
            ? "Your completed multiplayer games appear here."
            : "Join or host a room and you can return to it here."}
        </p>
      )}
      {seats?.map(({ room_id, seat, points, correct_answers, arcade_rooms: room }) =>
        past ? (
          <Link key={room_id} to="/arcade/rooms/$id" params={{ id: room_id }} className="mt-3 block min-h-11 border-t border-border py-3">
            <strong>
              {modeName(room.mode_slug)} · {room.code}
            </strong>
            <p className="text-sm text-muted-foreground">
              {correct_answers} correct · {points} points
            </p>
            <span className="text-sm text-primary">View match results →</span>
          </Link>
        ) : (
          <Link
            key={room_id}
            to="/arcade/rooms/$id"
            params={{ id: room_id }}
            className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border pt-2"
          >
            <span className="font-bold">
              {modeName(room.mode_slug)} · {room.code}
            </span>
            <span className="text-sm text-primary">
              {room.status === "lobby"
                ? "Return to lobby"
                : room.active_seat === seat
                  ? "Your turn →"
                  : "Rejoin game →"}
            </span>
          </Link>
        ),
      )}
      {rooms.isFetchNextPageError && <p role="alert">Couldn’t load older rooms.</p>}
      {rooms.hasNextPage && (
        <button
          className="min-h-11 text-primary underline"
          disabled={rooms.isFetching}
          onClick={() => void rooms.fetchNextPage({ cancelRefetch: false })}
        >
          {rooms.isFetchingNextPage
            ? "Loading…"
            : rooms.isFetchNextPageError
              ? "Retry older rooms"
              : "Load more rooms"}
        </button>
      )}
    </section>
  );
}

function ClueHistory({ userId }: { userId: string }) {
  const rounds = useInfiniteQuery({
    queryKey: ["clue-history", userId],
    initialPageParam: null as { updated_at: string; id: string } | null,
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from("clue_attempts")
        .select("id,updated_at,clues_revealed,solved,score")
        .eq("user_id", userId);
      if (pageParam)
        query = query.or(
          `updated_at.lt.${pageParam.updated_at},and(updated_at.eq.${pageParam.updated_at},id.lt.${pageParam.id})`,
        );
      const { data } = await query
        .order("updated_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(7)
        .throwOnError();
      const items = data.slice(0, 6);
      return { items, next: data.length > 6 ? items[5] : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  return (
    <section className="panel mt-5 p-5">
      <h2 className="text-2xl">Your Clue Ladder rounds</h2>
      {rounds.isPending && <p role="status">Loading rounds…</p>}
      {rounds.isError && !rounds.isFetchNextPageError && (
        <button className="min-h-11 text-primary underline" onClick={() => void rounds.refetch()}>
          Couldn’t load rounds. Retry
        </button>
      )}
      {rounds.data?.pages[0]?.items.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Your rounds appear here after your first saved guess or reveal.
        </p>
      )}
      <ul className="divide-y divide-border">
        {rounds.data?.pages
          .flatMap((page) => page.items)
          .map((round) => (
            <li key={round.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <strong>{round.solved ? "Solved" : "In progress"}</strong>
                <p className="text-sm text-muted-foreground">
                  <time dateTime={round.updated_at}>
                    {new Date(round.updated_at).toLocaleDateString()}
                  </time>{" "}
                  · {round.clues_revealed} {round.clues_revealed === 1 ? "clue" : "clues"} revealed
                </p>
              </div>
              {round.solved && <strong className="text-gold">{round.score} points</strong>}
            </li>
          ))}
      </ul>
      {rounds.isFetchNextPageError && <p role="alert">Couldn’t load older rounds.</p>}
      {rounds.hasNextPage && (
        <button
          className="min-h-11 text-primary underline"
          disabled={rounds.isFetching}
          onClick={() => void rounds.fetchNextPage({ cancelRefetch: false })}
        >
          {rounds.isFetchingNextPage
            ? "Loading…"
            : rounds.isFetchNextPageError
              ? "Retry older rounds"
              : "Load older rounds"}
        </button>
      )}
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-4 py-5 text-center">
      <p className="font-display text-3xl">{value}</p>
      <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function RecentGrids({ userId }: { userId: string }) {
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const query = useQuery({
    queryKey: ["recent-grids", userId, filter],
    queryFn: async () => {
      const { data } = await supabase
        .from("games")
        .select("id, grid_id, mode, status, score, points, grids!inner(sports!inner(slug, name))")
        .eq("player_one", userId)
        .in("mode", ["daily", "endless"])
        .in("status", filter === "all" ? ["active", "completed"] : [filter])
        .order("started_at", { ascending: false })
        .limit(6)
        .throwOnError();
      return data;
    },
  });
  return (
    <section className="panel mt-6 p-5" aria-labelledby="recent-grid-heading">
      <h2 id="recent-grid-heading" className="text-2xl">
        Your recent grids
      </h2>
      <div role="group" aria-label="Filter saved grids" className="mt-3 flex flex-wrap gap-1">
        {(["all", "active", "completed"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold aria-pressed:border-primary/50 aria-pressed:bg-primary/15 aria-pressed:text-primary"
          >
            {{ all: "Recent", active: "In progress", completed: "Completed" }[value]}
          </button>
        ))}
      </div>
      {query.isPending ? (
        <p role="status">Loading saved grids…</p>
      ) : query.isError ? (
        <button
          type="button"
          className="min-h-11 text-primary underline"
          onClick={() => void query.refetch()}
        >
          Couldn’t load your grids. Retry
        </button>
      ) : query.data.length ? (
        <ul className="mt-2 divide-y divide-border">
          {query.data.map((game) => (
            <li key={game.id}>
              <Link
                to="/play/$sport"
                params={{ sport: game.grids.sports.slug }}
                search={{ grid: game.grid_id, mode: game.mode === "endless" ? "endless" : "daily" }}
                className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3"
              >
                <span>
                  <strong>
                    {game.grids.sports.name} · {game.mode === "daily" ? "Daily 9" : "Endless"}
                  </strong>
                  <small className="block text-muted-foreground">
                    {game.score}/9 correct · {game.points} pts
                  </small>
                </span>
                <span className="text-primary">
                  {game.status === "completed" ? "View result" : "Resume grid"} →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          {filter === "active"
            ? "You have no grids in progress."
            : filter === "completed"
              ? "You haven’t finished a saved grid yet."
              : "Your daily and endless grids appear here after your first saved answer."}{" "}
          <Link className="inline-flex min-h-11 items-center text-primary underline" to="/arcade">
            Explore the arcade
          </Link>
        </p>
      )}
    </section>
  );
}
