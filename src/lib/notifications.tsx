import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type Notification = {
  id: string;
  kind: "turn" | "room" | "daily" | "streak" | "tournament" | "achievement" | "system";
  title: string;
  body: string;
  route: string | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPrefs = {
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

export function useNotifications() {
  const { user } = useAuth();
  const id = user?.id;
  const client = useQueryClient();
  const key = ["inbox", id];
  const query = useQuery({
    queryKey: key,
    enabled: !!id,
    refetchInterval: 60_000,
    queryFn: async () => {
      const [recent, unread] = await Promise.all([
        supabase
          .from("user_notifications")
          .select("id, kind, title, body, route, read_at, created_at")
          .eq("user_id", id!)
          .order("created_at", { ascending: false })
          .limit(60)
          .throwOnError(),
        supabase
          .from("user_notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", id!)
          .is("read_at", null)
          .throwOnError(),
      ]);
      return { items: recent.data as Notification[], unread: unread.count ?? 0 };
    },
  });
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
    items: query.data?.items ?? [],
    unread: query.data?.unread ?? 0,
    loading: query.isLoading,
    isError: query.isError,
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
      const { data } = await supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", id!)
        .maybeSingle()
        .throwOnError();
      return { ...DEFAULT_PREFS, ...data };
    },
  });
  const save = useMutation({
    mutationFn: async (patch: Partial<NotificationPrefs>) => {
      const { data } = await supabase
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
    onSuccess: (data) => client.setQueryData(key, data),
    onError: () => toast.error("Couldn’t save your alert preference. Try again."),
  });
  return {
    prefs: query.data ?? DEFAULT_PREFS,
    update: save.mutate,
    loaded: !!query.data && !save.isPending,
    isError: query.isError,
    retry: query.refetch,
  };
}
