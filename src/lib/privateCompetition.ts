/** Match the existing authenticated-only database lookup contracts; do not widen RLS. */
export function competitionAccess(authLoading: boolean, userId: string | null | undefined): "checking" | "guest" | "member" {
  return authLoading ? "checking" : userId ? "member" : "guest";
}

export function rankingReturnPath(sport?: string, page = 1): string {
  const query = new URLSearchParams();
  if (sport && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(sport) && sport.length <= 80) query.set("sport", sport);
  if (Number.isInteger(page) && page > 1 && page <= 100) query.set("page", String(page));
  return "/leaderboard" + (query.size ? "?" + query.toString() : "");
}
export function monthlyReturnPath(event?: string, division?: string): string {
  const query = new URLSearchParams();
  if (event && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event) && event.length <= 80) query.set("event", event);
  if (division === "open" || division === "pro") query.set("division", division);
  return "/competitions" + (query.size ? "?" + query.toString() : "");
}
