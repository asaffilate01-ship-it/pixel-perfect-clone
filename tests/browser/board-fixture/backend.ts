// Test-only deterministic responses. This module must never be imported by src/.
export const accountId = "00000000-0000-4000-8000-000000000001";
export const sportId = "00000000-0000-4000-8000-000000000002";
export const params = new URLSearchParams(location.search);
export const signedIn = params.get("account") !== "guest";
export const initialPro = params.get("membership") !== "free";
export const state = { unavailable: false, requests: 0, submissions: 0, holdAnswer: false };
export function useAuth() {
  return { user: signedIn ? { id: accountId } : null, loading: false };
}
export function useQuizPrefs() { return { prefs: { sport: "football" } }; }

const sports = [{id: sportId, slug: "football", name: "Football", accent: "#16a34a", enabled: true, sort_order: 1}];
const criteria = [{ sport_id: sportId, label: "Won a fixture football tournament" }];
const response = (data: unknown) => ({ data, error: null });
export const supabase = {
  from(table: string) {
    if (table !== "sports" && table !== "criteria") throw Error("Unexpected fixture table: " + table);
    const result = response(table === "sports" ? sports : criteria);
    const builder = {
      select: () => builder, eq: () => builder, order: () => Promise.resolve(result),
      limit: () => Promise.resolve(result),
    };
    return builder;
  },
  rpc(name: string) {
    if (name !== "my_entitlement_status") throw Error("Unexpected fixture RPC: " + name);
    return { abortSignal: async () => response({ pro_active: initialPro, ad_free: initialPro }) };
  },
};

type FairQuestion = { id: string; prompt: string; options: string[] };
export type { FairQuestion };
export async function nextFairQuestion({data}: { data: {sportId: string; modeSlug: string; difficulty: number; roomId: string | null} }) {
  if (data.sportId !== sportId || data.roomId !== null || ![1,2,3,4].includes(data.difficulty) ||
      !["territory","sports-501","draft-xi","bingo","category-tower","stat-cards"].includes(data.modeSlug)) {
    throw Error("Unexpected question scope: " + JSON.stringify(data));
  }
  state.requests++;
  return state.unavailable ? {question: null, unavailable: "Fixture question unavailable"} :
    {question: {id: crypto.randomUUID(), prompt: "Synthetic game question", options: ["Fixture correct", "Fixture wrong"]}};
}
let finish: (() => void) | undefined;
export function releaseAnswer() { finish?.(); finish = undefined; }
export async function submitArcadeAnswer({data}: {data: {answer: string; passed: boolean; roomId: string | null; usedClue: boolean}}) {
  if (data.roomId !== null) throw Error("Unexpected room");
  state.submissions++;
  if (state.holdAnswer) await new Promise<void>(resolve => { finish = resolve; });
  return {correct: !data.passed && data.answer === "Fixture correct", answer: "Fixture correct", usedClue: data.usedClue};
}
export async function revealFairClue() { return {clue:"Fixture clue"}; }
export async function challengeArcadeAnswer() { throw Error("Unexpected challenge"); }
export async function recoverMyRoomAnswer() { throw Error("Unexpected room recovery"); }
export async function observeActiveRoomQuestion() { throw Error("Unexpected room observation"); }
export function ConnectionsArena() { throw Error("Connections is outside this fixture"); }
