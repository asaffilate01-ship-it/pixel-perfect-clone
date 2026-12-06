import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Sport = {
  id: string;
  slug: string;
  name: string;
  accent: string;
  enabled: boolean;
  sort_order: number;
};

export type GridPuzzle = {
  id: string;
  difficulty: number;
  scheduled_for: string | null;
  sport: { id: string; slug: string; name: string; accent: string };
  rows: string[];
  cols: string[];
};

export type CellState = {
  guess?: string | undefined;
  athlete?: string | undefined;
  status: "empty" | "correct" | "wrong";
};

export const emptyBoard = (): CellState[] =>
  Array.from({ length: 9 }, () => ({ status: "empty" as const }));

export async function fetchSports(): Promise<Sport[]> {
  const { data, error } = await supabase
    .from("sports")
    .select("id, slug, name, accent, enabled, sort_order")
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export type Competition = {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  region: string | null;
  competition_type: string;
  sport_id: string;
  /** Hierarchy (v0.8): e.g. "Domestic leagues", "Grand Slams", "Weight classes". */
  category_key: string | null;
  category_label: string | null;
  /** Format / level within the category, e.g. "Test", "T20", "First class". */
  level_key: string | null;
  country_code: string | null;
};

export async function fetchCompetitions(): Promise<Competition[]> {
  const { data, error } = await supabase
    .from("competitions")
    .select(
      "id, slug, name, short_name, region, competition_type, sport_id, category_key, category_label, level_key, country_code",
    )
    .eq("active", true)
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export type CompetitionGroup = { key: string; label: string; items: Competition[] };

/** Country / region chips for a sport — derived from the catalogue so new sports need no code. */
export function countriesForSport(list: Competition[]): string[] {
  const seen = new Set<string>();
  for (const c of list) {
    if (c.country_code) seen.add(c.region ?? c.country_code);
  }
  return [...seen];
}

/** Groups a sport's competitions by hierarchy category, optionally narrowed to one country/region. */
export function groupCompetitions(list: Competition[], country = "all"): CompetitionGroup[] {
  const map = new Map<string, CompetitionGroup>();
  for (const c of list) {
    if (country !== "all" && c.region !== country && c.country_code !== country) continue;
    const key = c.category_key ?? c.competition_type;
    const label = c.category_label ?? c.competition_type;
    const g = map.get(key) ?? { key, label, items: [] };
    g.items.push(c);
    map.set(key, g);
  }
  return [...map.values()];
}

/** Banner analytics — guests log anonymously, signed-in players attach their profile. */
export async function recordAdEvent(args: {
  placement: string;
  adUnitId: string;
  eventType: "impression" | "click";
  profileId?: string | null | undefined;
}): Promise<void> {
  const { error } = await supabase.from("ad_events").insert({
    placement: args.placement,
    ad_unit_id: args.adUnitId,
    event_type: args.eventType,
    profile_id: args.profileId ?? null,
    network: "house",
  });
  if (error) console.warn("[ad]", error.message);
}

export type GridScope = { competitionId?: string | null | undefined };

/**
 * Latest published grid for a sport. When a competition scope is given, a grid tagged
 * with that competition is preferred; if none exists we fall back to the whole-sport
 * grid and flag it with `scopeFallback` so the UI can say so.
 */
export async function fetchDailyGrid(
  slug: string,
  scope: GridScope = {},
): Promise<(GridPuzzle & { scopeFallback: boolean }) | null> {
  const base = () =>
    supabase
      .from("grids")
      .select(
        "id, difficulty, scheduled_for, row_criteria, column_criteria, competition_ids, sports!inner(id, slug, name, accent)",
      )
      .eq("sports.slug", slug)
      .not("published_at", "is", null)
      .lte("scheduled_for", new Date().toISOString().slice(0, 10))
      .order("scheduled_for", { ascending: false })
      .limit(1);

  let data: Awaited<ReturnType<typeof base>>["data"] extends (infer R)[] | null ? R | null : never =
    null;
  let scopeFallback = false;

  if (scope.competitionId) {
    const scoped = await base().contains("competition_ids", [scope.competitionId]).maybeSingle();
    if (scoped.error) throw scoped.error;
    data = scoped.data;
  }
  if (!data) {
    const any = await base().maybeSingle();
    if (any.error) throw any.error;
    data = any.data;
    scopeFallback = !!scope.competitionId && !!data;
  }
  if (!data) return null;

  const ids = [...data.row_criteria, ...data.column_criteria];
  const { data: criteria, error: cErr } = await supabase
    .from("criteria")
    .select("id, label")
    .in("id", ids);
  if (cErr) throw cErr;
  const byId = new Map((criteria ?? []).map((c) => [c.id, c.label]));
  const sport = data.sports as unknown as GridPuzzle["sport"];

  return {
    id: data.id,
    difficulty: data.difficulty,
    scheduled_for: data.scheduled_for,
    sport,
    rows: data.row_criteria.map((id: string) => byId.get(id) ?? "—"),
    cols: data.column_criteria.map((id: string) => byId.get(id) ?? "—"),
    scopeFallback,
  };
}

export type AthleteOption = {
  id: string;
  name: string;
  aliases: string[];
  countryCode: string | null;
  verified: boolean;
  score: number;
};

/**
 * Fuzzy, typo-tolerant athlete search (accents, nicknames and transliterations).
 * Only verified athletes are returned, so a picked option is always a real answer key entry.
 */
export async function searchAthletes(
  query: string,
  sportId?: string | null,
): Promise<AthleteOption[]> {
  if (query.trim().length < 2) return [];
  const { data, error } = await supabase.rpc("search_athletes", {
    p_query: query.trim(),
    ...(sportId ? { p_sport_id: sportId } : {}),
    p_limit: 6,
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    aliases: r.aliases ?? [],
    countryCode: r.country_code,
    verified: r.verified,
    score: r.score,
  }));
}

export type CriterionIcon = "trophy" | "flag" | "people" | "stats" | "hand" | "shield";

/** Picks a meaningful glyph for a criterion label (team, country, trophy, manager, stat). */
export function criterionIcon(label: string): CriterionIcon {
  const x = label.toLowerCase();
  if (/champion|cup|trophy|winner|title|medal|ashes|series/.test(x)) return "trophy";
  if (
    /represent|international|national|caps|\b(france|england|spain|pakistan|india|australia|brazil|argentina|usa)\b/.test(
      x,
    )
  )
    return "flag";
  if (/managed|captain|coach/.test(x)) return "people";
  if (/appearance|runs|goals|points|wickets|assists|rebounds|\d+\+|\bavg\b|average/.test(x))
    return "stats";
  if (/left-handed|left handed|left-arm/.test(x)) return "hand";
  return "shield";
}

export type MoveResult = {
  accepted: boolean;
  athlete_name: string | null;
  score?: number | undefined;
  points?: number | undefined;
  move_points?: number | undefined;
};

export type PlayMode = "daily" | "endless" | "pass" | "cpu";
export type PersistedMode = "daily" | "endless";

/** Difficulty ladder shared by Endless, Pass & Play and CPU battles (mirrors `scoring_rules`). */
export const DIFFICULTIES = [
  {
    level: 1,
    label: "Easy",
    multiplier: 1,
    range: "0–25%",
    description: "Well-known facts and names",
  },
  {
    level: 2,
    label: "Medium",
    multiplier: 2,
    range: "25–50%",
    description: "Regular fan knowledge",
  },
  { level: 3, label: "Hard", multiplier: 3, range: "50–75%", description: "Deep sport knowledge" },
  {
    level: 4,
    label: "Expert",
    multiplier: 5,
    range: "75–100%",
    description: "Specialist and historic facts",
  },
] as const;
export type DifficultyLevel = (typeof DIFFICULTIES)[number]["level"];
export const difficultyMeta = (level: number) =>
  DIFFICULTIES.find((d) => d.level === level) ?? DIFFICULTIES[1];
export const BASE_POINTS = 100;

/** Signed-in play persists the attempt; guest play is validated but not stored. */
export async function submitGuess(args: {
  gridId: string;
  cell: number;
  guess: string;
  signedIn: boolean;
  mode?: PersistedMode | undefined;
}): Promise<MoveResult> {
  if (args.signedIn) {
    const { data, error } = await supabase.rpc("fz_play_move", {
      p_grid: args.gridId,
      p_cell: args.cell,
      p_guess: args.guess,
      p_mode: args.mode ?? "daily",
    });
    if (error) throw error;
    const res = data as unknown as MoveResult;
    return {
      accepted: !!res.accepted,
      athlete_name: res.athlete_name ?? null,
      score: res.score,
      points: res.points,
      move_points: res.move_points,
    };
  }
  return checkGuess(args);
}

/** Stateless validation against the answer key (used for guests and local battles). */
export async function checkGuess(args: {
  gridId: string;
  cell: number;
  guess: string;
}): Promise<MoveResult> {
  const { data, error } = await supabase.rpc("fz_check_answer", {
    p_grid: args.gridId,
    p_cell: args.cell,
    p_guess: args.guess,
  });
  if (error) throw error;
  const row = (data ?? [])[0];
  return { accepted: !!row?.accepted, athlete_name: row?.athlete_name ?? null };
}

/** A specific published grid (used for Endless and shared rooms). */
export async function fetchGridById(id: string): Promise<GridPuzzle | null> {
  const { data, error } = await supabase
    .from("grids")
    .select(
      "id, difficulty, scheduled_for, row_criteria, column_criteria, sports!inner(id, slug, name, accent)",
    )
    .eq("id", id)
    .not("published_at", "is", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const ids = [...data.row_criteria, ...data.column_criteria];
  const { data: criteria, error: cErr } = await supabase
    .from("criteria")
    .select("id, label")
    .in("id", ids);
  if (cErr) throw cErr;
  const byId = new Map((criteria ?? []).map((c) => [c.id, c.label]));
  return {
    id: data.id,
    difficulty: data.difficulty,
    scheduled_for: data.scheduled_for,
    sport: data.sports as unknown as GridPuzzle["sport"],
    rows: data.row_criteria.map((x: string) => byId.get(x) ?? "—"),
    cols: data.column_criteria.map((x: string) => byId.get(x) ?? "—"),
  };
}

/** Asks the server for a fresh, never-repeated grid built only from verified facts. */
export async function generateEndlessGrid(args: {
  sportId: string;
  competitionId?: string | null | undefined;
  difficulty: number;
}): Promise<string> {
  const { data, error } = await supabase.rpc("generate_endless_grid", {
    p_sport_id: args.sportId,
    ...(args.competitionId ? { p_competition_id: args.competitionId } : {}),
    p_difficulty: args.difficulty,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchReveal(gridId: string): Promise<Record<number, string[]>> {
  const { data, error } = await supabase.rpc("fz_reveal", { p_grid: gridId });
  if (error) throw error;
  const out: Record<number, string[]> = {};
  for (const row of data ?? []) out[row.cell_index] = row.answers ?? [];
  return out;
}

export async function createRoom(gridId: string) {
  const { data, error } = await supabase.rpc("fz_create_room", { p_grid: gridId });
  if (error) throw error;
  return data as unknown as { id: string; code: string };
}

export async function findRoom(code: string) {
  // Exact-code lookup through a server-side helper; the rooms table itself is only
  // readable by hosts, participants and public rooms.
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{
    data: { id: string; code: string; grid_id: string; sport_slug: string }[] | null;
    error: { message: string } | null;
  }>;
  const { data, error } = await rpc("fz_find_room", { p_code: code.toUpperCase() });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return { id: row.id, code: row.code, gridId: row.grid_id, sportSlug: row.sport_slug };
}

export type LeaderRow = {
  userId: string;
  sportId: string;
  name: string;
  rating: number;
  played: number;
  bestScore: number;
  streak: number;
  sport: string;
};

export async function fetchLeaderboardPage(sportId: string | undefined, page: number, signal?: AbortSignal) {
  const { GRID_RATING_SEASON, rankPageRange, splitRankPage } = await import("@/lib/competitiveView");
  const { from, to } = rankPageRange(page);
  let query = supabase.from("player_ratings")
    .select("user_id, rating, played, best_score, streak, sport_id, sports!inner(name)")
    .eq("season", GRID_RATING_SEASON)
    .order("rating", { ascending: false })
    .order("user_id", { ascending: true })
    .order("sport_id", { ascending: true })
    .range(from, to);
  if (sportId) query = query.eq("sport_id", sportId);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  const { rows, hasNext } = splitRankPage(data ?? [], page);
  const names = new Map<string, string>();
  let namesUnavailable = false;
  if (rows.length) {
    let profiles = supabase.from("profiles").select("id, display_name").in("id", [...new Set(rows.map(row => row.user_id))]);
    if (signal) profiles = profiles.abortSignal(signal);
    const result = await profiles;
    namesUnavailable = !!result.error;
    for (const person of result.data ?? []) names.set(person.id, person.display_name ?? "Anonymous fan");
  }
  return {
    rows: rows.map((row): LeaderRow => ({
      userId: row.user_id,
      sportId: row.sport_id,
      name: names.get(row.user_id) ?? "Anonymous fan",
      rating: row.rating,
      played: row.played,
      bestScore: row.best_score,
      streak: row.streak,
      sport: (row.sports as unknown as { name: string }).name,
    })),
    hasNext,
    namesUnavailable,
  };
}

/** Keep the existing first-page helper available for older callers. */
export async function fetchLeaderboard(sportId?: string): Promise<LeaderRow[]> {
  return (await fetchLeaderboardPage(sportId, 1)).rows;
}

export async function fetchPersonalRatings(userId: string, sportId?: string, signal?: AbortSignal) {
  const { GRID_RATING_SEASON, rankFromHigherCount } = await import("@/lib/competitiveView");
  let query = supabase.from("player_ratings")
    .select("sport_id,rating,played,best_score,streak,sports!inner(name)")
    .eq("season", GRID_RATING_SEASON).eq("user_id", userId)
    .order("rating", { ascending: false }).order("sport_id", { ascending: true });
  if (sportId) query = query.eq("sport_id", sportId);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  let rank: number | null = null;
  if (sportId && rows[0]) {
    let higher = supabase.from("player_ratings").select("user_id", { head: true, count: "exact" })
      .eq("season", GRID_RATING_SEASON).eq("sport_id", sportId).gt("rating", rows[0].rating);
    if (signal) higher = higher.abortSignal(signal);
    const result = await higher;
    if (result.error) throw result.error;
    rank = rankFromHigherCount(result.count);
  }
  return { rows, rank };
}

export async function fetchMyGame(gridId: string, userId: string, mode: PersistedMode = "daily") {
  const { data: game } = await supabase
    .from("games")
    .select("id, score, status, points")
    .eq("grid_id", gridId)
    .eq("player_one", userId)
    .eq("mode", mode)
    .maybeSingle()
    .throwOnError();
  if (!game) return null;
  const { data: moves } = await supabase
    .from("game_moves")
    .select("cell_index, guess, accepted, athlete_id")
    .eq("game_id", game.id)
    .order("id")
    .throwOnError();
  return { ...game, moves: moves ?? [] };
}

/* ---------- v0.10 question scope hierarchy ---------- */

export type ScopeEntity = {
  id: string;
  kind: string;
  name: string;
  countryCode: string | null;
};

type ScopeKind = Database["public"]["Enums"]["scope_entity_kind"];
const TEAM_KINDS: ScopeKind[] = [
  "team",
  "constructor",
  "manufacturer",
  "stable",
  "nation",
  "discipline",
  "country",
  "venue",
];
const PERSON_KINDS: ScopeKind[] = [
  "person",
  "player",
  "driver",
  "rider",
  "boxer",
  "fighter",
  "horse",
  "jockey",
];

/** Verified team-like or person-like scope entities for a sport (RLS hides unverified rows). */
export async function fetchScopeEntities(
  sportId: string,
  kind: "team" | "person",
): Promise<ScopeEntity[]> {
  const { data, error } = await supabase
    .from("scope_entities")
    .select("id, kind, name, country_code")
    .eq("sport_id", sportId)
    .in("kind", kind === "team" ? TEAM_KINDS : PERSON_KINDS)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    countryCode: r.country_code,
  }));
}

/** Sport-aware wording for the two scope pickers (F1 → drivers, horse racing → horses…). */
export function entityLabels(sportSlug: string): { team: string; person: string } {
  if (["f1", "nascar", "indycar"].includes(sportSlug))
    return { team: "Team or constructor", person: "Driver" };
  if (["motogp", "superbikes"].includes(sportSlug))
    return { team: "Team or manufacturer", person: "Rider" };
  if (sportSlug === "horse-racing")
    return { team: "Stable, trainer or nation", person: "Horse or jockey" };
  if (sportSlug === "boxing-pro") return { team: "Governing body or nation", person: "Boxer" };
  if (sportSlug === "ufc") return { team: "Division or nation", person: "Fighter" };
  if (["golf", "tennis", "snooker", "darts"].includes(sportSlug))
    return { team: "Tour, nation or event", person: "Player" };
  if (sportSlug === "cricket") return { team: "Team, county or franchise", person: "Player" };
  return { team: "Team, club or nation", person: "Player" };
}
