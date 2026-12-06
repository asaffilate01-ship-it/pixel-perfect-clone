/** Public standings and invitation helpers. These are presentation rules, never score writers. */
export const CURRENT_RATING_SEASON = "S1";
export const RATING_PAGE_SIZE = 25;
export const MONTHLY_PAGE_SIZE = 50;

export function publicSlug(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : undefined;
}

export function competitionState(c: { status: string; starts_at: string; ends_at: string }, now: number): string {
  if (c.status !== "open") return c.status;
  const start = Date.parse(c.starts_at), end = Date.parse(c.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(now) || end <= start) return "unavailable";
  if (now < start) return "upcoming";
  if (now >= end) return "ended";
  return "open";
}

export function selectCompetition<T extends { slug: string; status: string; starts_at: string; ends_at: string }>(rows: readonly T[], requested: string | undefined, now: number): T | undefined {
  if (requested) return rows.find(c => c.slug === requested);
  return rows.find(c => competitionState(c, now) === "open")
    ?? [...rows].filter(c => competitionState(c, now) === "upcoming")
      .sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0]
    ?? rows[0];
}

/** Competition-style ranking: tied rows share a position, and the next position skips them. Input is already server-ordered. */
export function sharedRanks<T>(rows: readonly T[], equal: (a: T, b: T) => boolean) {
  let rank = 0;
  return rows.map((row,i) => {
    if (i === 0 || !equal(row, rows[i-1]!)) rank = i+1;
    return { row, rank };
  });
}

type MonthlyRank = { integrity_status: string; verified_points: number; verified_wins: number; tie_break_ms: number };
export function monthlyRanks<T extends MonthlyRank>(rows: readonly T[]) {
  return sharedRanks(rows.filter(r => r.integrity_status === "verified"), (a,b) =>
    a.verified_points === b.verified_points && a.verified_wins === b.verified_wins && a.tie_break_ms === b.tie_break_ms);
}

export function safeRulesUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function gridChallengeCode(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(code) || /^FZ-[A-Z0-9]{4}$/.test(code) ? code : undefined;
}

export function gridChallengePath(code: string, sport?: string): string {
  const query = new URLSearchParams();
  const normalized = gridChallengeCode(code);
  if (normalized) query.set("code", normalized);
  if (sport && ["football","cricket","nba"].includes(sport)) query.set("sport",sport);
  return "/compete" + (query.size ? "?" + query.toString() : "");
}

/** Keep the exact published grid, including guest-to-account continuation. No guest moves are imported. */
export function gridSignInPath(sport: string, gridId: string, mode: "daily" | "endless"): string {
  const query = new URLSearchParams({ grid: gridId, mode });
  return "/play/" + encodeURIComponent(sport) + "?" + query.toString();
}

/** Browse 25 rows at a time. A sentinel row controls the next-page affordance. */
export const MAX_RATING_PAGE = 100;
export function parseRankPage(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_RATING_PAGE ? parsed : 1;
}
export function ratingPageRange(page: number) {
  const from = (parseRankPage(page) - 1) * RATING_PAGE_SIZE;
  return { from, to: from + RATING_PAGE_SIZE };
}
export function splitRatingPage<T>(rows: readonly T[], page: number) {
  return { rows: rows.slice(0, RATING_PAGE_SIZE), hasNext: rows.length > RATING_PAGE_SIZE && parseRankPage(page) < MAX_RATING_PAGE };
}
export function rankFromHigherCount(count: number | null): number | null {
  return count !== null && Number.isSafeInteger(count) && count >= 0 && count < Number.MAX_SAFE_INTEGER ? count + 1 : null;
}
/** First group's rank comes from a server count so a rating tie can cross pages. */
export function pagedRatingRanks<T extends { rating: number }>(rows: readonly T[], page: number, firstRank: number) {
  const { from } = ratingPageRange(page);
  let rank = firstRank;
  return rows.map((row,i) => {
    if (i > 0 && row.rating !== rows[i-1]!.rating) rank = from + i + 1;
    return { row, rank };
  });
}
export type DivisionFilter = "all" | "open" | "pro";
export function parseDivision(value: unknown): DivisionFilter {
  return value === "open" || value === "pro" ? value : "all";
}
export function filterCompetitionDivision<T extends { status: string; division: string }>(rows: readonly T[], division: DivisionFilter): T[] {
  return rows.filter(row => ["open","review","final"].includes(row.status) && (division === "all" || row.division === division));
}
