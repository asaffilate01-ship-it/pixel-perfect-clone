/** Source-only Fanzeno Connect result projection. No network, credentials or rewards.
 * The future server adapter MUST load grants, sessions and final receipts from trusted
 * storage, verify current consent and tenant membership, and use a transactional outbox.
 * Never expose this function as an authorisation endpoint or accept these records from clients. */
export type PartnerGrant = { tenantId: string; integrationId: string; enabled: boolean; resultEvents: boolean; revokedAt: string | null };
export type PartnerSession = { tenantId: string; integrationId: string; sessionId: string; playerRef: string; consented: boolean; revokedAt: string | null };
export type FinalMatch = { tenantId: string; integrationId: string; sessionId: string; receiptId: string; matchRef: string; game: "daily9" | "quiz-ludo" | "snakes" | "connect-four" | "tic-tac-toe"; outcome: "win" | "loss" | "draw"; status: "final" | "pending" | "disputed"; finalizedAt: string };
export type PartnerResultEvent = { version: 1; type: "game.result.finalized"; id: string; tenantId: string; integrationId: string; occurredAt: string; data: { playerRef: string; matchRef: string; game: FinalMatch["game"]; outcome: FinalMatch["outcome"] } };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId = (v: unknown): v is string => typeof v === "string" && v.length === 36 && uuid.test(v);
const validDate = (v: unknown): v is string => typeof v === "string" && v.length === 24 && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
export function projectPartnerResult(flag: string | undefined, grant: PartnerGrant | null, session: PartnerSession | null, match: FinalMatch | null): PartnerResultEvent | null {
  if (flag !== "enabled" || !grant || !session || !match || grant.enabled !== true || grant.resultEvents !== true || grant.revokedAt !== null || session.consented !== true || session.revokedAt !== null || match.status !== "final") return null;
  if (![grant.tenantId, grant.integrationId, session.sessionId, session.playerRef, match.receiptId, match.matchRef].every(validId)) return null;
  if (grant.tenantId !== session.tenantId || grant.tenantId !== match.tenantId || grant.integrationId !== session.integrationId || grant.integrationId !== match.integrationId || session.sessionId !== match.sessionId) return null;
  if (!["daily9", "quiz-ludo", "snakes", "connect-four", "tic-tac-toe"].includes(match.game) || !["win", "loss", "draw"].includes(match.outcome) || !validDate(match.finalizedAt)) return null;
  // Stable ID scoped to this integration. A database uniqueness constraint and signed delivery are still required.
  return { version: 1, type: "game.result.finalized", id: `${grant.integrationId}:${match.receiptId}`, tenantId: grant.tenantId, integrationId: grant.integrationId, occurredAt: match.finalizedAt, data: { playerRef: session.playerRef, matchRef: match.matchRef, game: match.game, outcome: match.outcome } };
}
