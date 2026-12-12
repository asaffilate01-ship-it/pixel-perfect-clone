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

export const ROOM_MODES = ["quiz-snakes-ladders", "quiz-ludo", "sports-mastermind"] as const;
export type RoomMode = (typeof ROOM_MODES)[number];
export type RoomLaunch = { sport?: string; difficulty?: number; mode?: RoomMode; players?: number };
export function parseRoomLaunch(raw: Record<string, unknown>): RoomLaunch {
  const sport = raw["sport"];
  const difficulty = raw["difficulty"];
  const mode = ROOM_MODES.find(item => item === raw["mode"]);
  const players = typeof raw["players"] === "number" ? raw["players"] : typeof raw["players"] === "string" && /^[2-4]$/.test(raw["players"]) ? Number(raw["players"]) : 0;
  const level = typeof difficulty === "number" ? difficulty : typeof difficulty === "string" && /^[1-4]$/.test(difficulty) ? Number(difficulty) : 0;
  return {
    ...(typeof sport === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(sport) && sport.length <= 48 ? { sport } : {}),
    ...([1, 2, 3, 4].includes(level) ? { difficulty: level } : {}),
    ...(mode ? {mode} : {}),
    ...([2,3,4].includes(players) ? {players} : {}),
  };
}

/** Preserve the selected room setup through email or OAuth sign-in. */
export function roomReturnPath(sport: unknown, difficulty: unknown, code?: string, mode?: unknown, players?: unknown): string {
  const launch = parseRoomLaunch({ sport, difficulty, mode, players });
  const query = new URLSearchParams();
  if (launch.sport) query.set("sport", launch.sport);
  if (launch.difficulty) query.set("difficulty", String(launch.difficulty));
  if (launch.mode) query.set("mode",launch.mode);
  if (launch.players) query.set("players",String(launch.players));
  const invite = code?.trim().toUpperCase().slice(0, 9);
  if (invite) query.set("code", invite);
  return "/arcade/rooms" + (query.size ? "?" + query.toString() : "");
}

/** Only public navigation anchors are recognised. Never interpret invite tokens as destinations. */
export function clubAnchor(hash: unknown): "private-clubs" | "private-connections" | undefined {
  if (hash === "private-clubs" || hash === "#private-clubs") return "private-clubs";
  if (hash === "private-connections" || hash === "#private-connections") return "private-connections";
  return undefined;
}

export type MobileSection = "home" | "arcade" | "compete" | "clubs" | "more";
export function mobileSection(pathname: string, hash: unknown = ""): MobileSection {
  const path = pathname.replace(/\/+$/, "") || "/";
  const under = (prefix: string) => path === prefix || path.startsWith(prefix + "/");
  if (path === "/compete" && clubAnchor(hash)) return "clubs";
  if (under("/arcade/rooms") || under("/compete") || under("/competitions")) return "compete";
  if (under("/arcade") || under("/practice")) return "arcade";
  if (under("/leaderboard")) return "more";
  if (path === "/" || under("/play") || under("/clue") || under("/endless") || under("/modes")) return "home";
  return "more";
}
