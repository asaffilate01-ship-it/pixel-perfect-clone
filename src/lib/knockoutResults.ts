import { planKnockout } from "./competitionPlan.ts";

export type KnockoutReceipt = { fixtureId: string; roomId: string; home: string; away: string; winner: string };
export type KnockoutMatch = { id: string; home: string | null; away: string | null; winner: string | null; status: "bye" | "waiting" | "ready" | "settled"; roomId: string | null };
export type KnockoutProjection = { rounds: KnockoutMatch[][]; settled: number; total: number; champion: string | null };
const roomPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function memberId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && value === value.trim();
}
function receipt(value: unknown): value is KnockoutReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  return Object.keys(r).length === 5 && ["fixtureId", "roomId", "home", "away", "winner"].every(k => Object.hasOwn(r, k)) &&
    typeof r["fixtureId"] === "string" && /^k[1-4]-m[1-8]$/.test(r["fixtureId"]) &&
    typeof r["roomId"] === "string" && r["roomId"].length === 36 && roomPattern.test(r["roomId"]) &&
    memberId(r["home"]) && memberId(r["away"]) && memberId(r["winner"]) && r["home"] !== r["away"] && (r["winner"] === r["home"] || r["winner"] === r["away"]);
}

/** Projection only, not authorisation or persistence. The caller must use a locked,
 * consented season roster and receipts authenticated against final server-owned
 * match outcomes, with globally unique room-to-fixture linkage in one transaction.
 * A draw, withdrawal or dispute requires a separate reviewed resolution policy. */
export function projectKnockout(roster: readonly string[], raw: unknown): KnockoutProjection | null {
  if (!Array.isArray(roster) || roster.length < 2 || roster.length > 16 || !Array.from(roster).every(memberId) || !Array.isArray(raw) || raw.length > roster.length - 1) return null;
  const plan = planKnockout(roster);
  if (!plan) return null;
  const receipts = new Map<string, KnockoutReceipt>(), rooms = new Set<string>();
  for (const item of raw) {
    if (!receipt(item) || receipts.has(item.fixtureId) || rooms.has(item.roomId)) return null;
    receipts.set(item.fixtureId, item); rooms.add(item.roomId);
  }
  const rounds: KnockoutMatch[][] = [];
  let settled = 0;
  for (let round = 1; round <= plan.rounds; round++) {
    const matches: KnockoutMatch[] = [];
    for (let index = 0; index < plan.size / 2 ** round; index++) {
      const id = `k${round}-m${index + 1}`;
      const first = round === 1 ? plan.firstRound[index]! : null;
      const previous = rounds[round - 2];
      const home = first ? first.home : previous?.[index * 2]?.winner ?? null;
      const away = first ? first.away : previous?.[index * 2 + 1]?.winner ?? null;
      const r = receipts.get(id);
      const bye = first?.bye ?? null;
      let winner: string | null = null, status: KnockoutMatch["status"], roomId: string | null = null;
      if (bye !== null) {
        if (r) return null;
        winner = bye; status = "bye";
      } else if (home === null || away === null) {
        if (r) return null;
        status = "waiting";
      } else if (r) {
        if (r.home !== home || r.away !== away) return null;
        winner = r.winner; roomId = r.roomId; status = "settled";
        receipts.delete(id); settled++;
      } else status = "ready";
      matches.push({ id, home, away, winner, status, roomId });
    }
    rounds.push(matches);
  }
  if (receipts.size !== 0) return null;
  return { rounds, settled, total: roster.length - 1, champion: settled === roster.length - 1 ? rounds.at(-1)?.[0]?.winner ?? null : null };
}

/** Read-only view of persisted season fixtures. Unlike receipt projection, room
 * IDs are not needed (nonparticipants must never see them). A ready pairing
 * must have exactly one persisted fixture, even if no room has been opened yet.
 * It does not authenticate a server response or award results. */
export type SeasonKnockoutFixture = {
  id: string; round: number; home: string; away: string; outcome: "home" | "away" | null;
};
export type SeasonKnockoutMatch = Omit<KnockoutMatch, "roomId"> & { fixtureId: string | null };
export function projectSeasonKnockout(roster: readonly string[], fixtures: readonly SeasonKnockoutFixture[]) {
  if (!Array.isArray(roster) || !Array.from(roster).every(memberId) || !Array.isArray(fixtures)) return null;
  const plan = planKnockout(roster);
  if (!plan || fixtures.length > roster.length - 1) return null;
  const byPair = new Map<string, SeasonKnockoutFixture>(), ids = new Set<string>();
  const key = (round: number, home: string, away: string) => JSON.stringify([round, home, away]);
  for (const f of fixtures) {
    if (!f || !memberId(f.id) || !Number.isInteger(f.round) || f.round < 1 || f.round > plan.rounds ||
        !memberId(f.home) || !memberId(f.away) || ![null, "home", "away"].includes(f.outcome) ||
        ids.has(f.id) || byPair.has(key(f.round, f.home, f.away))) return null;
    ids.add(f.id); byPair.set(key(f.round, f.home, f.away), f);
  }
  const rounds: SeasonKnockoutMatch[][] = [];
  let settled = 0;
  for (let round = 1; round <= plan.rounds; round++) {
    const matches: SeasonKnockoutMatch[] = [];
    for (let i = 0; i < plan.size / 2 ** round; i++) {
      const first = round === 1 ? plan.firstRound[i]! : null;
      const previous = rounds[round - 2];
      const home = first ? first.home : previous?.[2 * i]?.winner ?? null;
      const away = first ? first.away : previous?.[2 * i + 1]?.winner ?? null;
      let winner: string | null = first?.bye ?? null, fixtureId: string | null = null;
      let status: SeasonKnockoutMatch["status"] = winner ? "bye" : "waiting";
      if (home !== null && away !== null) {
        const pair = key(round, home, away);
        const f = byPair.get(pair);
        if (!f) return null;
        fixtureId = f.id; byPair.delete(pair);
        winner = f.outcome === "home" ? home : f.outcome === "away" ? away : null;
        status = winner !== null ? "settled" : "ready";
        if (winner !== null) settled++;
      }
      matches.push({ id: `k${round}-m${i + 1}`, home, away, winner, status, fixtureId });
    }
    rounds.push(matches);
  }
  if (byPair.size) return null;
  return { rounds, settled, total: roster.length - 1, champion: settled === roster.length - 1 ? rounds.at(-1)?.[0]?.winner ?? null : null };
}
