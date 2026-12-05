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

/** Preserve the selected room setup through email or OAuth sign-in. */
export function roomReturnPath(sport: unknown, difficulty: unknown, code?: string): string {
  const launch = parseRoomLaunch({ sport, difficulty });
  const query = new URLSearchParams();
  if (launch.sport) query.set("sport", launch.sport);
  if (launch.difficulty) query.set("difficulty", String(launch.difficulty));
  const invite = code?.trim().toUpperCase().slice(0, 9);
  if (invite) query.set("code", invite);
  return "/arcade/rooms" + (query.size ? "?" + query.toString() : "");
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
