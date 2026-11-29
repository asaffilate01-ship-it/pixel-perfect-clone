import { useEffect, useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const phrases = ["Hello!", "Good luck!", "One moment", "Nice play!", "Good game!"];
type Seat = { user_id: string; display_name: string };

export function RoomQuickChat({
  roomId,
  userId,
  players,
}: {
  roomId: string;
  userId: string;
  players: Seat[];
}) {
  const client = useQueryClient();
  const instance = useId();
  const key = ["room-chat", roomId, userId];
  const messages = useQuery({
    queryKey: key,
    retry: 1,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data } = await supabase
        .from("arcade_room_messages")
        .select("id, user_id, phrase, created_at")
        .eq("room_id", roomId)
        .order("created_at", { ascending: false })
        .limit(12)
        .throwOnError();
      return data.reverse();
    },
  });
  useEffect(() => {
    const channel = supabase
      .channel(`chat:${roomId}:${instance}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "arcade_room_messages",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void client.invalidateQueries({ queryKey: ["room-chat", roomId, userId] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [client, roomId, userId, instance]);
  const send = useMutation({
    mutationFn: async (phrase: string) => {
      const { error } = await supabase.rpc("send_arcade_quick_chat", {
        p_room_id: roomId,
        p_phrase: phrase,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  return (
    <details className="panel mt-4 p-3">
      <summary className="min-h-11 cursor-pointer content-center font-bold">
        <MessageCircle className="mr-2 inline size-4 text-primary" />
        Room chat
      </summary>
      <div className="mt-2 space-y-2 border-t border-border pt-3">
        {messages.isLoading && <p role="status">Loading messages…</p>}
        {messages.isError && (
          <p role="alert">
            Room chat is unavailable.{" "}
            <button
              className="min-h-11 text-primary underline"
              onClick={() => void messages.refetch()}
            >
              Retry chat
            </button>
          </p>
        )}
        {messages.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Say hello to your room.</p>
        )}
        <ol
          aria-label="Recent messages"
          aria-live="polite"
          aria-relevant="additions"
          className="space-y-1 text-sm"
        >
          {messages.data?.map((m) => (
            <li key={m.id}>
              <strong>
                {m.user_id === userId
                  ? "You"
                  : (players.find((p) => p.user_id === m.user_id)?.display_name ?? "Player")}
              </strong>{" "}
              · {m.phrase}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2" aria-label="Quick messages">
          {phrases.map((phrase) => (
            <button
              type="button"
              key={phrase}
              disabled={messages.isError || !messages.data || send.isPending}
              className="min-h-11 rounded-xl border border-border bg-surface-strong px-3 text-sm hover:border-primary disabled:opacity-50"
              onClick={() => send.mutate(phrase)}
            >
              {phrase}
            </button>
          ))}
        </div>
        {send.isError && (
          <p role="alert" className="text-sm text-gold">
            {send.error.message}
          </p>
        )}
      </div>
    </details>
  );
}
