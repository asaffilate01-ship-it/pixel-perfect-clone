import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { modeName } from "@/lib/arcadeQuiz";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const findings: Record<string, string> = {
  missing_turn: "Incomplete turn state",
  overdue: "Turn overdue",
  waiting: "Long-open lobby",
  normal: "No queue flag",
};

export function RoomSupport() {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [code, setCode] = useState("");
  const rooms = useQuery({
    queryKey: ["staff-room-support", user?.id, code],
    queryFn: async () => {
      const { data } = await supabase
        .rpc("staff_room_support", code ? { p_code: code } : {})
        .throwOnError();
      return data;
    },
    enabled: !!user,
    refetchInterval: 60_000,
    retry: 1,
  });
  return (
    <section className="panel mt-4 p-4 sm:p-6" aria-labelledby="support-title">
      <h2 id="support-title" className="text-2xl">
        Multiplayer room support
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The queue shows incomplete turns, turns overdue by two minutes and lobbies open for 15
        minutes. It refreshes every minute.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const next = input.trim().toUpperCase();
          if (next === code) void rooms.refetch();
          else setCode(next);
        }}
      >
        <label className="grid gap-1 text-sm">
          Find a room by code
          <Input
            className="min-h-11"
            placeholder="FZ-ABCD"
            value={input}
            maxLength={32}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <Button type="submit" className="min-h-11" disabled={!input.trim()}>
          Look up room
        </Button>
        {code && (
          <Button
            type="button"
            className="min-h-11"
            variant="outline"
            onClick={() => {
              setCode("");
              setInput("");
            }}
          >
            Back to queue
          </Button>
        )}
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl">{code ? "Room lookup" : "Rooms to review"}</h3>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={rooms.isFetching}
          onClick={() => void rooms.refetch()}
        >
          Refresh
        </Button>
      </div>
      {rooms.isError ? (
        <p role="alert">Room support is unavailable. Refresh to retry.</p>
      ) : rooms.isPending ? (
        <p role="status">Loading rooms…</p>
      ) : !rooms.data.length ? (
        <p role="status" className="mt-3 text-muted-foreground">
          {code ? "No room found for that code." : "No rooms currently meet the review criteria."}
        </p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-border">
            {rooms.data.map((room) => (
              <li key={room.reference + room.started_at} className="py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-lg">
                    {modeName(room.mode_slug)} · {room.reference}
                  </h4>
                  <strong className="text-sm text-gold">{findings[room.finding]}</strong>
                </div>
                <p className="mt-1 text-sm">
                  {room.room_status} · {room.seats} seated
                  {room.room_status === "lobby"
                    ? ` · ${room.ready_seats} ready`
                    : ` · round ${room.round_no}`}
                  {room.room_status === "active" && room.active_seat !== null
                    ? ` · seat ${room.active_seat + 1} to play`
                    : ""}
                </p>
                <p className="text-sm text-muted-foreground">
                  Opened {new Date(room.started_at).toLocaleString()}
                  {room.deadline && room.room_status === "active"
                    ? ` · Turn deadline ${new Date(room.deadline).toLocaleString()}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
          {!code && rooms.data.length === 50 && (
            <p className="text-sm">
              Showing 50 flagged rooms. Use a room code to check another match.
            </p>
          )}
        </>
      )}
    </section>
  );
}
