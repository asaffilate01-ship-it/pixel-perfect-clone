/** Only still-reserved seats should appear as resumable. A deliberate leave is not a network drop. */
export function canResumeRoom(roomStatus: string | null | undefined, seatStatus: string | null | undefined): boolean {
  return (roomStatus === "active" || roomStatus === "lobby") && (seatStatus === "active" || seatStatus === "ready");
}

export function resumeRoomLabel(roomStatus: string, seatStatus: string, seat: number, activeSeat: number | null): string | null {
  if (!canResumeRoom(roomStatus, seatStatus)) return null;
  if (roomStatus === "lobby") return "Return to lobby";
  return activeSeat === seat ? "Your turn" : "Resume match";
}

/** Only this bounded set of existing saved-grid modes can be resumed via the grid route. */
export function resumeGridMode(mode: string): "daily" | "endless" | null {
  return mode === "daily" || mode === "endless" ? mode : null;
}

/** Reject competing clicks before React has rendered the busy state. */
export function createActionGate() {
  let running = false;
  return {
    acquire() { if (running) return false; running = true; return true; },
    release() { running = false; },
    isBusy() { return running; },
  };
}
