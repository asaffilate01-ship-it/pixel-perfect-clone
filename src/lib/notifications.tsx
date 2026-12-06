import { useEffect } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { optionalFieldsClient } from "@/lib/optionalDatabaseFields";
import { supportsMatchResults, type InboxFilter } from "@/lib/inboxSettings";
import { useAuth } from "@/hooks/useAuth";

export type Notification = {
  id: string;
  kind: "result" | "turn" | "room" | "daily" | "streak" | "tournament" | "achievement" | "system";
  title: string;
  body: string;
  route: string | null;
  report_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPrefs = {
  match_results: boolean;
  match_turns: boolean;
  room_invites: boolean;
  daily_challenge: boolean;
  streak_risk: boolean;
  tournaments: boolean;
  product_news: boolean;
  sound: boolean;
  quiet_hours: boolean;
  quiet_start: string;
  quiet_end: string;
  timezone: string;
};

export const DEFAULT_PREFS: NotificationPrefs = {
  match_results: false,
  match_turns: true,
  room_invites: true,
  daily_challenge: true,
  streak_risk: true,
  tournaments: true,
  product_news: false,
  sound: true,
  quiet_hours: true,
  quiet_start: "22:00",
  quiet_end: "08:00",
  timezone: "Europe/London",
};

function useUnreadCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["inbox", user?.id, "count"],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count } = await supabase
        .from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user!.id)
        .is("read_at", null)
        .throwOnError();
      return count ?? 0;
    },
  });
}

export function useInboxBell() {
  const { user } = useAuth();
  const id = user?.id;
  const client = useQueryClient();
  const count = useUnreadCount();
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`inbox:${id}:${Math.random()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_notifications", filter: `user_id=eq.${id}` },
        () => {
          void client.invalidateQueries({ queryKey: ["inbox", id] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [client, id]);
  return { unread: count.data ?? 0 };
}

const pageSize = 25;
type Cursor = Pick<Notification, "created_at" | "id">;

export function useNotifications(filter: InboxFilter) {
  const { user } = useAuth();
  const id = user?.id;
  const client = useQueryClient();
  const count = useUnreadCount();
  const key = ["inbox", id];
  const query = useInfiniteQuery({
    queryKey: [...key, "history", filter],
    enabled: !!id,
    initialPageParam: null as Cursor | null,
    refetchInterval: 60_000,
    queryFn: async ({ pageParam }) => {
      let request = supabase
        .from("user_notifications")
        .select("id, kind, title, body, route, report_id:payload->>report_id, read_at, created_at")
        .eq("user_id", id!);
      if (filter === "unread") request = request.is("read_at", null);
      if (filter === "room" || filter === "turn" || filter === "result") request = request.eq("kind", filter);
      if (filter === "reviews")
        request = request.eq("kind", "system").eq("route", "/answer-reviews");
      if (pageParam) {
        const { created_at, id: lastId } = pageParam;
        request = request.or(
          `created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${lastId})`,
        );
      }
      const { data } = await request
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(pageSize + 1)
        .throwOnError();
      const items = data.slice(0, pageSize) as Notification[];
      return { items, next: data.length > pageSize ? items[pageSize - 1] : null };
    },
    getNextPageParam: (page) => page.next ?? undefined,
  });
  const mark = useMutation({
    mutationFn: async (notificationId: string | null) => {
      let update = supabase
        .from("user_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", id!)
        .is("read_at", null);
      if (notificationId) update = update.eq("id", notificationId);
      await update.throwOnError();
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: () => toast.error("Couldn’t mark the notification as read. Try again."),
  });
  return {
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    moreError: query.isFetchNextPageError,
    loadMore: () => query.fetchNextPage({ cancelRefetch: false }),
    unread: count.data ?? 0,
    loading: query.isLoading,
    isError: query.isError && !query.isFetchNextPageError,
    reload: query.refetch,
    marking: mark.isPending,
    markRead: (notificationId: string) => mark.mutate(notificationId),
    markAllRead: () => mark.mutate(null),
  };
}

export function useNotificationPrefs() {
  const { user } = useAuth();
  const id = user?.id;
  const client = useQueryClient();
  const key = ["notification-prefs", id];
  const query = useQuery({
    queryKey: key,
    enabled: !!id,
    queryFn: async () => {
      const { data } = await optionalFieldsClient
        .from("notification_preferences")
        .select("*")
        .eq("user_id", id!)
        .maybeSingle()
        .throwOnError();
      const canSetMatchResults = await supportsMatchResults(data, () =>
        supabase.from("notification_preferences").select("match_results").limit(0),
      );
      return { prefs: { ...DEFAULT_PREFS, ...data }, canSetMatchResults };
    },
  });
  const save = useMutation({
    mutationFn: async (patch: Partial<NotificationPrefs>) => {
      const { data } = await optionalFieldsClient
        .from("notification_preferences")
        .upsert(
          { user_id: id!, ...patch, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        )
        .select("*")
        .single()
        .throwOnError();
      return data;
    },
    onSuccess: (data) => client.setQueryData(key, {
      prefs: { ...DEFAULT_PREFS, ...data },
      canSetMatchResults: Object.hasOwn(data, "match_results"),
    }),
    onError: () => toast.error("Couldn’t save your alert preference. Try again."),
  });
  return {
    prefs: query.data?.prefs ?? DEFAULT_PREFS,
    canSetMatchResults: query.data?.canSetMatchResults ?? false,
    update: save.mutate,
    loaded: !!query.data && !save.isPending,
    isError: query.isError,
    retry: query.refetch,
  };
}
