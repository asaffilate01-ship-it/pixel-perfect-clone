import { z } from "zod";
import { inboxSearch } from "@/lib/inboxSettings";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, BellOff, Check, Dices, Flame, Radio, Sparkles, Trophy } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { DailyReminder } from "@/components/game/DailyReminder";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  useNotificationPrefs,
  useNotifications,
  type Notification,
  type NotificationPrefs,
} from "@/lib/notifications";

export const Route = createFileRoute("/_authenticated/notifications")({
  validateSearch: inboxSearch,
  head: () => ({
    meta: [
      { title: "Notifications — Fanzeno" },
      {
        name: "description",
        content:
          "Your turn alerts, room invitations, daily challenge reminders and notification settings.",
      },
      { property: "og:title", content: "Notifications — Fanzeno" },
      { property: "og:description", content: "Turn alerts, room invitations and reminders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

const ICONS: Record<Notification["kind"], LucideIcon> = {
  result: Trophy,
  turn: Dices,
  room: Radio,
  daily: Sparkles,
  streak: Flame,
  tournament: Trophy,
  achievement: Trophy,
  system: Bell,
};

const TOGGLES: { key: keyof NotificationPrefs; label: string; sub: string; icon: LucideIcon }[] = [
  {
    key: "match_results",
    label: "Match results",
    sub: "Add a scorecard to your inbox when your multiplayer match finishes",
    icon: Trophy,
  },
  {
    key: "match_turns",
    label: "Match turns",
    sub: "When it is your move in an online room",
    icon: Dices,
  },
  {
    key: "room_invites",
    label: "Room invitations",
    sub: "When a friend seats you in a private room",
    icon: Radio,
  },
];

function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function NotificationsPage() {
  const { filter = "all" } = Route.useSearch();
  const {
    items,
    unread,
    loading,
    markRead,
    markAllRead,
    isError,
    reload,
    marking,
    hasMore,
    loadingMore,
    moreError,
    loadMore,
  } = useNotifications(filter);
  const { prefs, update, loaded, canSetMatchResults, isError: prefsError, retry } = useNotificationPrefs();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Inbox</p>
          <h1 className="mt-1 text-4xl">Notifications</h1>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!unread || marking}
          onClick={() => void markAllRead()}
        >
          <Check className="size-4" /> Mark all read
        </Button>
      </div>

      <div role="group" aria-label="Filter notifications" className="mt-5 flex flex-wrap gap-2">
        {(
          [
            ["all", "All alerts"],
            ["unread", "Unread"],
            ["turn", "Turns"],
            ["result", "Match results"],
            ["room", "Room invitations"],
            ["reviews", "Answer reviews"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            asChild
            variant={filter === value ? "default" : "outline"}
            className="min-h-11"
          >
            <Link
              to="/notifications"
              search={value === "all" ? {} : { filter: value }}
              resetScroll={false}
              aria-current={filter === value ? "page" : undefined}
              activeOptions={{ exact: true, includeSearch: true }}
            >
              {label}
            </Link>
          </Button>
        ))}
      </div>
      <section className="mt-4 space-y-2" aria-live="polite">
        {loading && <div className="panel h-20 animate-pulse" aria-hidden />}
        {isError && (
          <div role="alert" className="panel p-4">
            Inbox unavailable.{" "}
            <Button variant="outline" onClick={() => void reload()}>
              Retry inbox
            </Button>
          </div>
        )}
        {!isError && !loading && items.length === 0 && filter === "all" && (
          <div className="panel flex items-center gap-4 p-6">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/12">
              <BellOff className="size-5 text-primary" />
            </span>
            <div>
              <p className="font-display text-2xl">Nothing yet</p>
              <p className="text-sm text-muted-foreground">
                Turn alerts and room invitations land here the moment they happen.{" "}
                <Link to="/arcade/rooms" className="text-primary hover:underline">
                  Host a room
                </Link>{" "}
                to try it.
              </p>
            </div>
          </div>
        )}
        {!isError && !loading && !items.length && filter !== "all" && (
          <p className="panel p-4" role="status">
            {filter === "unread"
              ? "You’re all caught up."
              : filter === "room"
                ? "No room invitations yet."
                : filter === "reviews"
                  ? "No answer review decisions yet."
                  : filter === "result"
                    ? "No match results yet."
                    : "No turn alerts yet."}
          </p>
        )}
        {items.map((n) => {
          const Icon = ICONS[n.kind] ?? Bell;
          const unreadRow = !n.read_at;
          const inner = (
            <>
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-xl ${unreadRow ? "bg-primary/15 text-primary" : "bg-surface text-muted-foreground"}`}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span
                    className={`font-display text-xl ${unreadRow ? "" : "text-muted-foreground"}`}
                  >
                    {n.title}
                  </span>
                  {unreadRow && (
                    <span className="size-2 rounded-full bg-primary" aria-label="unread" />
                  )}
                </span>
                <span className="block text-xs text-muted-foreground">{n.body}</span>
              </span>
              <span className="shrink-0 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {timeAgo(n.created_at)}
              </span>
            </>
          );
          const cls = `panel flex w-full items-center gap-3 p-4 text-left transition-colors hover:border-primary/60 ${unreadRow ? "border-primary/40" : ""}`;
          if (
            n.kind === "system" &&
            n.route === "/answer-reviews" &&
            z.string().uuid().safeParse(n.report_id).success &&
            n.report_id
          ) {
            return (
              <Link
                key={n.id}
                to="/answer-reviews"
                search={{ report: n.report_id }}
                className={cls}
                onClick={() => void markRead(n.id)}
              >
                {inner}
              </Link>
            );
          }
          return n.route ? (
            <Link key={n.id} to={n.route} className={cls} onClick={() => void markRead(n.id)}>
              {inner}
            </Link>
          ) : (
            <button key={n.id} type="button" className={cls} onClick={() => void markRead(n.id)}>
              {inner}
            </button>
          );
        })}
        {moreError && <p role="alert">Older alerts could not be loaded.</p>}
        {(hasMore || moreError) && (
          <Button
            variant="outline"
            className="min-h-11 w-full"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore
              ? "Loading older alerts…"
              : moreError
                ? "Retry older alerts"
                : "Load older alerts"}
          </Button>
        )}
      </section>

      {filter === "reviews" && (
        <Link to="/answer-reviews" className="mt-2 inline-flex min-h-11 items-center text-primary underline">
          View your submitted answer reviews
        </Link>
      )}
      <DailyReminder />
      <section className="mt-10">
        <p className="eyebrow">Settings</p>
        <h2 className="mt-1 text-3xl">Room alerts</h2>
        {prefsError && (
          <button className="min-h-11 text-primary underline" onClick={() => void retry()}>
            Couldn’t load preferences. Retry
          </button>
        )}
        <div className={`panel mt-4 divide-y divide-border/70 ${loaded ? "" : "opacity-60"}`}>
          {TOGGLES.map((t) => {
            if (t.key === "match_results" && !canSetMatchResults) return null;
            const Icon = t.icon;
            return (
              <label key={t.key} className="flex cursor-pointer items-center gap-3 p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface">
                  <Icon className="size-4 text-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{t.label}</span>
                  <span className="block text-xs text-muted-foreground">{t.sub}</span>
                </span>
                <Switch
                  disabled={!loaded}
                  checked={Boolean(prefs[t.key])}
                  onCheckedChange={(v) => void update({ [t.key]: v })}
                  aria-label={t.label}
                />
              </label>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Turn and room alerts appear in your Fanzeno inbox.
        </p>
      </section>
    </div>
  );
}
