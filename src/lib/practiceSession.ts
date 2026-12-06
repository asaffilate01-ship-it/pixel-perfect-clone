export type PracticeClock = "timed" | "untimed";
export function practiceSecondsRemaining(deadline: number, now: number): number {
  return Number.isFinite(deadline) && Number.isFinite(now) ? Math.max(0,Math.ceil((deadline-now)/1000)) : 0;
}
export function canPracticeAct(started: boolean, turn: string, complete: boolean, pending: boolean, clock: PracticeClock, deadline: number | null, now: number): boolean {
  return started && turn === "me" && !complete && !pending && (clock === "untimed" || (deadline !== null && practiceSecondsRemaining(deadline,now) > 0));
}
export function reviewDecisionNote(value: string, accept: boolean): string | null {
  const note=value.trim().slice(0,500);
  return note || (accept ? "Approved in ops console" : null);
}
