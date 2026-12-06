/** Season S1 is the current persisted season in the rating table. */
export const GRID_RATING_SEASON = "S1";
export const RANK_PAGE_SIZE = 25;
export const MAX_RANK_PAGE = 100;
export function parseRankPage(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_RANK_PAGE ? parsed : 1;
}
export function parsePublicSlug(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : undefined;
}
export function rankPageRange(page: number): { from: number; to: number } {
  const from = (parseRankPage(page) - 1) * RANK_PAGE_SIZE;
  return { from, to: from + RANK_PAGE_SIZE };
}
export function splitRankPage<T>(rows: readonly T[], page: number) {
  return { rows: rows.slice(0, RANK_PAGE_SIZE), hasNext: rows.length > RANK_PAGE_SIZE && parseRankPage(page) < MAX_RANK_PAGE };
}
export function rankFromHigherCount(count: number | null): number | null {
  return count !== null && Number.isSafeInteger(count) && count >= 0 ? count + 1 : null;
}

export type DivisionFilter = "all" | "open" | "pro";
export function parseDivision(value: unknown): DivisionFilter {
  return value === "open" || value === "pro" ? value : "all";
}
type CompetitionSummary = { slug: string; division: string; status: string; starts_at: string; ends_at: string };
export function competitionStatus(c: CompetitionSummary, now: number): string {
  if (c.status !== "open") return c.status;
  const start = Date.parse(c.starts_at), end = Date.parse(c.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "unavailable";
  if (now >= end) return "ended";
  return now < start ? "upcoming" : "open";
}
export function visibleCompetitions<T extends CompetitionSummary>(rows: readonly T[], division: DivisionFilter): T[] {
  return rows.filter(row => ["open", "review", "final"].includes(row.status) && (division === "all" || row.division === division));
}
export function selectCompetition<T extends CompetitionSummary>(rows: readonly T[], slug: string | undefined, now: number): T | undefined {
  if (slug) return rows.find(row => row.slug === slug);
  return rows.find(row => competitionStatus(row, now) === "open") ?? rows[0];
}
export function verifiedStanding(status: string): boolean {
  return status === "verified";
}

/** Shared-grid invitations are intentionally distinct from live arcade matchmaking. */
export function normalizeGridCode(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 32) return undefined;
  const code = value.trim().toUpperCase();
  if (/^[A-Z0-9]{4}$/.test(code)) return "FZ-" + code;
  return /^FZ-[A-Z0-9]{4}$/.test(code) ? code : undefined;
}
export function gridChallengePath(code: unknown): string | null {
  const normalized = normalizeGridCode(code);
  return normalized ? "/compete?code=" + encodeURIComponent(normalized) : null;
}
