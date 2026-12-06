import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Grid3x3, Radio, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { modeName } from "@/lib/arcadeQuiz";
import { resumeGridMode, resumeRoomLabel } from "@/lib/resumePlay";

const LIMIT = 3;

function useSavedGrids(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["resume-grids", userId],
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      const { data } = await supabase.from("games")
        .select("id,grid_id,mode,score,grids!inner(sports!inner(slug,name))")
        .eq("player_one", userId).eq("status", "active").in("mode", ["daily", "endless"])
        .order("started_at", { ascending: false }).order("id", { ascending: false })
        .limit(LIMIT).abortSignal(signal).throwOnError();
      return data.flatMap(game => {
        const mode = resumeGridMode(game.mode);
        return mode ? [{ ...game, mode }] : [];
      });
    },
  });
}

function useReservedRooms(userId: string) {
  return useQuery({
    queryKey: ["resume-rooms", userId],
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15_000,
    queryFn: async ({ signal }) => {
      const { data } = await supabase.from("arcade_room_players")
        .select("room_id,seat,status,arcade_rooms!inner(code,mode_slug,status,active_seat)")
        .eq("user_id", userId).in("status", ["active", "ready"])
        .in("arcade_rooms.status", ["active", "lobby"])
        .order("last_seen_at", { ascending: false }).order("room_id", { ascending: false })
        .limit(LIMIT).abortSignal(signal).throwOnError();
      return data.flatMap(player => {
        const room = player.arcade_rooms;
        const label = resumeRoomLabel(room.status, player.status, player.seat, room.active_seat);
        return label ? [{ id: player.room_id, code: room.code, mode: room.mode_slug, label }] : [];
      }).sort((a,b) => Number(b.label === "Your turn") - Number(a.label === "Your turn"));
    },
  });
}

/** A bounded account-scoped home/lobby surface; no new seats or saved attempts are created here. */
export function ResumePlay({ userId, roomsOnly = false }: { userId: string; roomsOnly?: boolean }) {
  const grids = useSavedGrids(userId, !roomsOnly);
  const rooms = useReservedRooms(userId);
  const hasGrid = !roomsOnly && (grids.data?.length ?? 0) > 0;
  const hasRoom = (rooms.data?.length ?? 0) > 0;
  const failed = rooms.isError || (!roomsOnly && grids.isError);
  const pending = rooms.isPending || (!roomsOnly && grids.isPending);
  if (!hasGrid && !hasRoom && !failed && !pending && !roomsOnly) return null;

  return (
    <section className="panel mt-5 p-4 sm:p-5" aria-label={roomsOnly ? "Reserved room seats" : "Continue playing"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><RotateCcw className="size-5 text-primary" aria-hidden /><h2 className="text-2xl">{roomsOnly ? "Your reserved seats" : "Continue playing"}</h2></div>
        <Link to="/profile" className="inline-flex min-h-11 items-center text-xs font-semibold text-primary underline">All game history</Link>
      </div>
      {pending && !hasGrid && !hasRoom && <p role="status" className="mt-2 text-sm text-muted-foreground">Checking your saved games…</p>}
      {failed && <p role="alert" className="mt-2 text-sm">Some saved games could not refresh. <button type="button" className="min-h-11 text-primary underline" onClick={() => { if (rooms.isError) void rooms.refetch(); if (!roomsOnly && grids.isError) void grids.refetch(); }}>Retry</button></p>}
      {!pending && !failed && !hasGrid && !hasRoom && <p className="mt-2 text-sm text-muted-foreground">No reserved seats right now. Host or join a room below.</p>}
      {(hasRoom || hasGrid) && <div className={roomsOnly ? "mt-3 grid gap-2" : "mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"}>
        {rooms.data?.map(room => (
          <Link key={room.id} to="/arcade/rooms/$id" params={{ id: room.id }} className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-background/50 p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
            <Radio className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{modeName(room.mode)}</strong><small className="block text-muted-foreground">{room.code} · {room.label}</small></span><ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
          </Link>
        ))}
        {!roomsOnly && grids.data?.map(game => (
          <Link key={game.id} to="/play/$sport" params={{ sport: game.grids.sports.slug }} search={{ grid: game.grid_id, mode: game.mode }} className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-background/50 p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
            <Grid3x3 className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{game.grids.sports.name} · {game.mode === "daily" ? "Daily 9" : "Endless"}</strong><small className="block text-muted-foreground">{game.score}/9 correct · Resume grid</small></span><ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
          </Link>
        ))}
      </div>}
    </section>
  );
}
