/** Shared, dependency-free helpers for sport selection and player navigation. */
export const GRID_SPORTS = ["football", "cricket", "nba"] as const;
export type GridSport = (typeof GRID_SPORTS)[number];
export function isGridSport(sport: unknown): sport is GridSport {
  return typeof sport === "string" && GRID_SPORTS.some((value) => value === sport);
}

export function gridSportOrDefault(sport: unknown): GridSport {
  return isGridSport(sport) ? sport : "football";
}

export function changeSport<T extends { sport: string; competitionId: string | null; competitionName: string | null; team?: unknown; person?: unknown }>(prefs: T, sport: string) {
  return prefs.sport === sport
    ? prefs
    : { ...prefs, sport, competitionId: null, competitionName: null, team: null, person: null };
}

export function changeCompetition<T extends { competitionId: string | null; competitionName: string | null; team?: unknown; person?: unknown }>(prefs: T, competitionId: string | null, competitionName: string | null) {
  return prefs.competitionId === competitionId
    ? { ...prefs, competitionName }
    : { ...prefs, competitionId, competitionName, team: null, person: null };
}

export function parseRoomLaunch(raw: Record<string, unknown>): { sport?: string; difficulty?: number } {
  const sport = raw["sport"];
  const difficulty = raw["difficulty"];
  const level = typeof difficulty === "number" ? difficulty : typeof difficulty === "string" && /^[1-4]$/.test(difficulty) ? Number(difficulty) : 0;
  return {
    ...(typeof sport === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(sport) && sport.length <= 48 ? { sport } : {}),
    ...([1, 2, 3, 4].includes(level) ? { difficulty: level } : {}),
  };
}

export type MobileSection = "home" | "arcade" | "rooms" | "ranks" | "more";
export function mobileSection(pathname: string): MobileSection {
  const path = pathname.replace(/\/+$/, "") || "/";
  const under = (prefix: string) => path === prefix || path.startsWith(prefix + "/");
  if (under("/arcade/rooms")) return "rooms";
  if (under("/arcade") || under("/practice")) return "arcade";
  if (under("/leaderboard")) return "ranks";
  if (path === "/" || under("/play") || under("/clue") || under("/endless") || under("/modes")) return "home";
  return "more";
}
