import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { Bell, Brain, Flame, Radio, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { modeName } from "@/lib/arcadeQuiz";
import { useEntitlements } from "@/lib/entitlements";
import { Avatar, AvatarPicker } from "@/components/game/AvatarPicker";
import { PhotoAvatarStudio } from "@/components/game/PhotoAvatarStudio";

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
  const { data: ratings } = await supabase
    .from("player_ratings")
    .select("rating, played, best_score, streak, sports!inner(name)")
    .eq("user_id", userId)
    .order("rating", { ascending: false })
    .throwOnError();
  const { data: clues } = await supabase
    .from("clue_attempts")
    .select("solved, score")
    .eq("user_id", userId)
    .throwOnError();
  const { data: profile } = await supabase
    .from("profiles")
    .select("avatar_preset, avatar_settings, avatar_url")
    .eq("id", userId)
    .maybeSingle()
    .throwOnError();
  const { data: abilities } = await supabase
    .from("player_abilities")
    .select("ability_theta, attempts, category_key, sports!inner(name)")
    .eq("user_id", userId)
    .order("attempts", { ascending: false })
    .throwOnError();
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
        <Link className="play-lane" to="/answer-reviews"><Brain />Answer reviews</Link>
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
        <Stat value={data ? String(played) : "—"} label="Grids played" />
        <Stat value={data ? String(bestStreak) : "—"} label="Longest current streak" />
        <Stat value={data ? String(cluePoints) : "—"} label="Clue points" />
      </div>

      {user && <div className="grid items-start gap-x-5 lg:grid-cols-[3fr_2fr]"><RecentGrids userId={user.id} /><MyRooms userId={user.id} /></div>}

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

      <h2 className="mt-9 text-2xl">Sport ratings</h2>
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
  const rooms = useQuery({
    queryKey: ["my-open-rooms", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("arcade_room_players")
        .select("room_id, seat, arcade_rooms!inner(code, mode_slug, status, active_seat)")
        .eq("user_id", userId)
        .neq("status", "disconnected")
        .in("arcade_rooms.status", ["lobby", "active"])
        .order("last_seen_at", { ascending: false })
        .limit(8)
        .throwOnError();
      return data;
    },
  });
  return (
    <section className="panel mt-6 p-5">
      <h2 className="text-2xl">Your rooms</h2>
      {rooms.isPending && (
        <p role="status" className="mt-2 text-sm">
          Looking for your seats…
        </p>
      )}
      {rooms.isError && (
        <button className="min-h-11 text-primary underline" onClick={() => void rooms.refetch()}>
          Couldn’t load your rooms. Retry
        </button>
      )}
      {rooms.data?.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Join or host a room and you can return to it here.
        </p>
      )}
      {rooms.data?.map(({ room_id, seat, arcade_rooms: room }) => (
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
      ))}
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
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
            className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold aria-pressed:border-primary/50 aria-pressed:bg-primary/15 aria-pressed:text-primary">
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
          {filter === "active" ? "You have no grids in progress." : filter === "completed" ? "You haven’t finished a saved grid yet." : "Your daily and endless grids appear here after your first saved answer."}
          {" "}<Link className="inline-flex min-h-11 items-center text-primary underline" to="/arcade">Explore the arcade</Link>
        </p>
      )}
    </section>
  );
}
