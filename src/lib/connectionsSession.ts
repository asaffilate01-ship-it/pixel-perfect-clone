import { resolveConnection, type ConnectionGroup } from "./boardPlaySafety.ts";
import { gridIdOrUndefined } from "./gridSessionSafety.ts";
import { LOCAL_SAVE_TTL_MS, LOCAL_SAVE_MAX_BYTES } from "./localTacticalSeries.ts";

/** Rotating, unambiguous editorial Connections boards. */
export const CONNECTION_PUZZLES = [
  [
    { label: "Men's FIFA World Cup winners", items: ["Lionel Messi", "Kylian Mbappé", "Andrés Iniesta", "Ronaldo Nazário"] },
    { label: "Formula 1 world champions", items: ["Lewis Hamilton", "Sebastian Vettel", "Fernando Alonso", "Max Verstappen"] },
    { label: "Wimbledon singles champions", items: ["Roger Federer", "Rafael Nadal", "Novak Djokovic", "Andy Murray"] },
    { label: "Men's Cricket World Cup winners", items: ["Ben Stokes", "Ricky Ponting", "MS Dhoni", "Wasim Akram"] },
  ],
  [
    { label: "Argentina's 2022 World Cup squad", items: ["Emiliano Martínez", "Julián Álvarez", "Ángel Di María", "Enzo Fernández"] },
    { label: "NBA Finals MVP winners", items: ["Michael Jordan", "LeBron James", "Stephen Curry", "Giannis Antetokounmpo"] },
    { label: "Stanley Cup-winning captains", items: ["Sidney Crosby", "Jonathan Toews", "Alex Ovechkin", "Steven Stamkos"] },
    { label: "World snooker champions", items: ["Ronnie O'Sullivan", "Neil Robertson", "Judd Trump", "Mark Selby"] },
  ],
  [
    { label: "Germany's 2014 World Cup squad", items: ["Manuel Neuer", "Toni Kroos", "Miroslav Klose", "Thomas Müller"] },
    { label: "England's 2019 Cricket World Cup squad", items: ["Eoin Morgan", "Ben Stokes", "Joe Root", "Jos Buttler"] },
    { label: "Historic Formula 1 world champions", items: ["Alain Prost", "Ayrton Senna", "Michael Schumacher", "Kimi Räikkönen"] },
    { label: "Olympic men's 100m champions", items: ["Usain Bolt", "Justin Gatlin", "Maurice Greene", "Donovan Bailey"] },
  ],
] as const;


/** Versioned bundled puzzles: never interpret an old snapshot against a changed set. */
export type ConnectionsSnapshot = {
  version: 1;
  id: string;
  puzzle: number;
  guesses: string[][];
  selected: string[];
};
export type ConnectionsSession = {
  snapshot: ConnectionsSnapshot;
  solved: string[];
  misses: number;
  finished: boolean;
  feedback: ReturnType<typeof resolveConnection>;
};
export type ConnectionsStamp = { id: string; step: number; selected: string };
export const connectionsStamp = (session: ConnectionsSession): ConnectionsStamp => ({
  id: session.snapshot.id, step: session.snapshot.guesses.length,
  selected: JSON.stringify(session.snapshot.selected),
});

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const isId = (id: unknown): id is string => typeof id === "string" && gridIdOrUndefined(id) === id;
export function connectionsGroups(puzzle: number): readonly ConnectionGroup[] {
  return Number.isInteger(puzzle) ? CONNECTION_PUZZLES[puzzle] ?? [] : [];
}
export function connectionsTiles(puzzle: number): string[] {
  const hash = (word: string) => {
    let h = (3 + puzzle) * 7919;
    for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % 100003;
    return h;
  };
  return connectionsGroups(puzzle).flatMap(g => [...g.items]).sort((a,b) => hash(a)-hash(b));
}
export function createConnectionsSession(id: string, puzzle: number): ConnectionsSession | null {
  const groups = connectionsGroups(puzzle);
  if (!isId(id) || groups.length !== 4 ||
      new Set(groups.map(g => g.label)).size !== 4 ||
      groups.some(g => g.items.length !== 4) ||
      new Set(groups.flatMap(g => [...g.items])).size !== 16) return null;
  return { snapshot:{version:1,id,puzzle,guesses:[],selected:[]}, solved:[], misses:0, finished:false, feedback:null };
}
function available(session: ConnectionsSession): Set<string> {
  return new Set(connectionsGroups(session.snapshot.puzzle).filter(g=>!session.solved.includes(g.label)).flatMap(g=>[...g.items]));
}
function validSelection(session: ConnectionsSession, selection: unknown): selection is string[] {
  if (!Array.isArray(selection) || selection.length > 4 || new Set(selection).size !== selection.length) return false;
  const allowed = available(session);
  return selection.every(v => typeof v === "string" && allowed.has(v));
}
export function toggleConnection(session: ConnectionsSession, item: string): ConnectionsSession {
  if (session.finished || !available(session).has(item)) return session;
  const selected = session.snapshot.selected;
  if (!selected.includes(item) && selected.length === 4) return session;
  return {...session, snapshot:{...session.snapshot,selected:selected.includes(item)?selected.filter(x=>x!==item):[...selected,item]}};
}
export function clearConnectionsSelection(session: ConnectionsSession): ConnectionsSession {
  return session.finished || !session.snapshot.selected.length ? session : {...session,snapshot:{...session.snapshot,selected:[]}};
}
export function submitConnections(session: ConnectionsSession, stamp: ConnectionsStamp): ConnectionsSession {
  if (session.finished || stamp.id !== session.snapshot.id || stamp.step !== session.snapshot.guesses.length ||
      stamp.selected !== JSON.stringify(session.snapshot.selected)) return session;
  const selection = session.snapshot.selected;
  const feedback = resolveConnection(connectionsGroups(session.snapshot.puzzle),selection,session.solved);
  if (!feedback) return session;
  const solved = feedback.kind === "correct" ? [...session.solved,feedback.label] : session.solved;
  const misses = session.misses + Number(feedback.kind !== "correct");
  return {snapshot:{...session.snapshot,guesses:[...session.snapshot.guesses,[...selection]],selected:[]},
    solved,misses,feedback,finished:solved.length===4 || misses>=4};
}
export function replayConnections(raw: unknown): ConnectionsSession | null {
  if (!record(raw) || !exact(raw,["version","id","puzzle","guesses","selected"]) || raw["version"]!==1 ||
      !isId(raw["id"]) || typeof raw["puzzle"]!=="number" || !Array.isArray(raw["guesses"]) ||
      raw["guesses"].length>7) return null;
  const initial = createConnectionsSession(raw["id"],raw["puzzle"]);
  if (!initial) return null;
  let session: ConnectionsSession = initial;
  for (const guess of raw["guesses"]) {
    if (session.finished || !validSelection(session,guess) || guess.length!==4) return null;
    const prepared = {...session,snapshot:{...session.snapshot,selected:[...guess]}};
    const next = submitConnections(prepared,connectionsStamp(prepared));
    if (next===prepared) return null;
    session=next;
  }
  if (!validSelection(session,raw["selected"]) || (session.finished&&raw["selected"].length)) return null;
  return {...session,snapshot:{...session.snapshot,selected:[...raw["selected"]]}};
}
export function connectionsSaveKey(accountId: string | undefined) {
  return "fanzeno:connections:v1:"+(accountId?"account:"+encodeURIComponent(accountId):"guest");
}
export function encodeConnectionsSave(snapshot: ConnectionsSnapshot, now: number) {
  return JSON.stringify({savedAt:now,snapshot});
}
export function decodeConnectionsSave(raw: string | null, now: number): {session:ConnectionsSession;savedAt:number}|null {
  if (!raw || raw.length>LOCAL_SAVE_MAX_BYTES || !Number.isSafeInteger(now) || now<0) return null;
  try {
    const data:unknown=JSON.parse(raw);
    if (!record(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||
        !Number.isSafeInteger(data["savedAt"])||data["savedAt"]<0||data["savedAt"]>now+300000||
        now-data["savedAt"]>=LOCAL_SAVE_TTL_MS) return null;
    const session=replayConnections(data["snapshot"]);
    return session?{session,savedAt:data["savedAt"]}:null;
  } catch { return null; }
}
