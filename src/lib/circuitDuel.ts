import { bank } from "./circuitBank.ts";
export const gameIds = [
  "final",
  "rare",
  "oche",
  "sprint",
  "recall",
  "rewind",
  "darts",
  "spotlight",
  "clash",
] as const;
export type Game = (typeof gameIds)[number];
export const studioGame = (g: Game) => !["final", "rare", "oche"].includes(g);
export const archiveGame = (g: Game) => g === "spotlight" || g === "clash";
export const acceptsPack = (game: Game, archive: boolean) =>
  studioGame(game) &&
  (game === "sprint" || game === "darts" || archiveGame(game) === archive);
export type Pick =
  | string
  | number[]
  | { answer: string; darts: number[] }
  | null;
export const titles = {
  final: "Final Call",
  rare: "Rare Honour",
  oche: "Oche Rush",
  sprint: "Flash Round",
  recall: "Name Drop",
  rewind: "Rewind",
  darts: "Quiz Darts",
  spotlight: "Spotlight",
  clash: "Stat Clash",
};
export type Question = { label: string; choices: string[]; target?: number };
type Round = { label: string; solution: string; points: number[] };
export type Duel = {
  id: string;
  code: string;
  host: string;
  guest: string;
  game: Game;
  stage: "waiting" | "playing" | "complete" | "expired";
  deadline: number;
  version: number;
  history: Round[];
  quizDarts?: boolean;
  studioEdition?: 1;
  pack?: number;
  played?: string[];
  upcoming?: string[];
  privateResult?: { answer: string; detail: string; periodName?: string };
  q: Question | null;
  pending: (number | null)[];
  attempts: number[];
  finished: number;
};
export type Summary = {
  xp: number;
  rank: number;
  today: number;
  wins: number;
  count: number;
  earned: number;
  gain: number;
};
export type View = {
  code: string;
  game: Game;
  stage: Duel["stage"];
  seconds: number;
  round: number;
  question: Question | null;
  locked: boolean;
  rivalLocked: boolean;
  mine: number;
  theirs: number;
  history: { label: string; solution: string; mine: number; theirs: number }[];
};
export type Reply = {
  match: View | null;
  summary: Summary | null;
  resume: string;
};
const targets = [
  60, 62, 64, 68, 72, 76, 80, 81, 85, 90, 92, 96, 98, 100, 104, 110, 112, 116,
  120, 124,
];
const random = (n: number) =>
  Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296) * n);
function shuffled<T>(list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
type Draw = (r: Duel) => Question;
function question(r: Duel, draw?: Draw): Question {
  if (studioGame(r.game)) {
    if (!draw) throw Error("Studio bank unavailable");
    return draw(r);
  }
  const used = (s: string) => r.history.some((h) => h.label.startsWith(s));
  if (r.game === "oche") {
    const target = shuffled(targets).find(
      (t) =>
        !r.history.some(
          (h) =>
            h.label === "Check out " + t ||
            h.solution.endsWith(" · Checkout " + t),
        ),
    )!;
    // Active rooms created before Quiz Darts keep their original scoring.
    if (r.quizDarts) return { ...question({ ...r, game: "final" }), target };
    return { label: "Check out " + target, target, choices: [] };
  }
  const c = shuffled(bank).find(
    (item) => !used(item.sport + " · " + item.title + " · "),
  )!;
  const label = c.sport + " · " + c.title + " · ";
  if (r.game === "rare")
    return { label: label + c.period, choices: Object.keys(c.wins).sort() };
  const names = Object.keys(c.wins);
  const years = Object.values(c.wins).flat();
  const year = years[random(years.length)]!;
  const correct = names.find((n) => c.wins[n]!.includes(year))!;
  return {
    label: label + year,
    choices: shuffled([
      correct,
      ...shuffled(names.filter((n) => n !== correct)).slice(0, 3),
    ]),
  };
}
export function dartPoints(n: number) {
  if (
    !Number.isInteger(n) ||
    !(
      n === 25 ||
      n === 50 ||
      (n >= 101 && n <= 320 && n % 100 >= 1 && n % 100 <= 20)
    )
  )
    throw Error("Invalid dart");
  return n <= 50 ? n : Math.floor(n / 100) * (n % 100);
}
export function judge(
  q: Question,
  g: Game,
  p: Pick,
): { points: number; solution: string } {
  if (g === "oche") {
    if (q.choices.length) {
      if (
        p !== null &&
        (typeof p !== "object" ||
          Array.isArray(p) ||
          typeof p.answer !== "string" ||
          !Array.isArray(p.darts) ||
          !p.darts.length)
      )
        throw Error("Choose a champion and a checkout");
      const quiz = judge(q, "final", p?.answer ?? null);
      const visit = judge({ ...q, choices: [] }, "oche", p?.darts ?? null);
      return {
        points: quiz.points ? 50 + visit.points / 2 : 0,
        solution: quiz.solution + " · Checkout " + q.target,
      };
    }
    const darts = p === null ? [] : p;
    if (!Array.isArray(darts) || darts.length > 3) throw Error("Invalid visit");
    let left = q.target!;
    let ok = false;
    for (const hit of darts) {
      if (left <= 1) throw Error("Visit already over");
      left -= dartPoints(hit);
      ok = left === 0 && (hit === 50 || Math.floor(hit / 100) === 2);
    }
    return {
      points: ok ? 100 : 0,
      solution: "Finish " + q.target + " on a double or inner bull",
    };
  }
  const c = bank.find((b) =>
    q.label.startsWith(b.sport + " · " + b.title + " · "),
  )!;
  if (p !== null && (typeof p !== "string" || !q.choices.includes(p)))
    throw Error("Invalid selection");
  const names = Object.keys(c.wins);
  if (g === "final") {
    const solution = names.find((n) =>
      c.wins[n]!.includes(Number(q.label.slice(-4))),
    )!;
    return { solution, points: solution === p ? 100 : 0 };
  }
  const min = Math.min(...names.map((n) => c.wins[n]!.length));
  return {
    solution: names.filter((n) => c.wins[n]!.length === min).join(", "),
    points: p === null ? 0 : Math.max(20, 100 - 20 * (c.wins[p]!.length - min)),
  };
}
export function newDuel(host: string, game: Game, now: number): Duel {
  return {
    id: crypto.randomUUID(),
    code: "C" + crypto.randomUUID().slice(0, 8).toUpperCase(),
    host,
    guest: "",
    game,
    stage: "waiting",
    ...(game === "oche" ? { quizDarts: true } : {}),
    ...(studioGame(game) ? { studioEdition: 1 as const } : {}),
    deadline: now + 600000,
    version: 1,
    history: [],
    q: null,
    pending: [null, null],
    attempts: [0, 0],
    finished: 0,
  };
}
export type Command = {
  op: "join" | "read" | "answer" | "cancel";
  turn?: number;
  pick?: Pick;
};
function gradeRoom(r: Duel, p: Pick) {
  if (!studioGame(r.game)) return judge(r.q!, r.game, p);
  if (!r.privateResult) throw Error("Question unavailable");
  const { answer, detail } = r.privateResult;
  if (p === null) return { points: 0, solution: detail };
  const choice =
    typeof p === "string" ? p : !Array.isArray(p) ? p.answer : null;
  if (
    typeof choice !== "string" ||
    !choice.trim() ||
    (r.game !== "recall" && !r.q!.choices.includes(choice))
  )
    throw Error("Invalid answer");
  if (r.game === "darts") {
    if (typeof p === "string" || Array.isArray(p) || p.darts.length !== 1)
      throw Error("One dart required");
    const hit = p.darts[0]!;
    dartPoints(hit);
    return {
      points: choice === answer ? (hit === r.q!.target ? 100 : 50) : 0,
      solution: detail,
    };
  }
  if (typeof p !== "string") throw Error("Invalid pick");
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const ok =
    r.game === "recall"
      ? norm(choice) === norm(answer) ||
        (r.privateResult.periodName !== undefined &&
          norm(choice) === norm(r.privateResult.periodName))
      : choice === answer;
  return { points: ok ? 100 : 0, solution: detail };
}
export function step(
  prev: Duel,
  u: string,
  cmd: Command,
  now: number,
  draw?: Draw,
): Duel {
  const r = structuredClone(prev);
  if (
    cmd.op === "join" &&
    r.stage === "waiting" &&
    u !== r.host &&
    now < r.deadline
  ) {
    r.guest = u;
    r.stage = "playing";
    r.deadline = now + 60000;
    r.q = question(r, draw);
    r.version++;
    return r;
  }
  if (!u || (u !== r.host && u !== r.guest)) throw Error("Room unavailable");
  if (r.stage === "waiting" && (now >= r.deadline || cmd.op === "cancel")) {
    r.stage = "expired";
    r.version++;
  }
  if (r.stage !== "playing") return r;
  const seat = u === r.host ? 0 : 1;
  if (now > r.deadline + 120000) {
    r.stage = "expired";
    r.version++;
    return r;
  }
  if (
    cmd.op === "answer" &&
    cmd.turn === r.history.length + 1 &&
    now < r.deadline &&
    r.pending[seat] === null
  ) {
    r.pending[seat] = gradeRoom(r, cmd.pick ?? null).points;
    if (cmd.pick != null) r.attempts[seat] = (r.attempts[seat] ?? 0) + 1;
    r.version++;
  }
  if (r.pending.every((x) => x !== null) || now >= r.deadline) {
    r.history.push({
      label: r.q!.label,
      solution: gradeRoom(r, null).solution,
      points: r.pending.map((p) => p ?? 0),
    });
    delete r.privateResult;
    r.pending = [null, null];
    if (r.history.length === 3) {
      r.stage = "complete";
      r.finished = now;
      r.q = null;
    } else {
      r.q = question(r, draw);
      r.deadline = now + 60000;
    }
    r.version = prev.version + 1;
  }
  return r;
}
const total = (r: Duel, i: number) =>
  r.history.reduce((s, h) => s + h.points[i]!, 0);
export function project(r: Duel, u: string, now: number): View {
  if (!u || (u !== r.host && u !== r.guest)) throw Error("Room unavailable");
  const i = u === r.host ? 0 : 1;
  return {
    code: r.code,
    game: r.game,
    stage: r.stage,
    seconds: Math.max(0, Math.ceil((r.deadline - now) / 1000)),
    round: Math.min(3, r.history.length + 1),
    question: r.stage === "playing" ? r.q : null,
    locked: r.pending[i] !== null,
    rivalLocked: r.pending[1 - i] !== null,
    mine: total(r, i),
    theirs: total(r, 1 - i),
    history: r.history.map((h) => ({
      label: h.label,
      solution: h.solution,
      mine: h.points[i]!,
      theirs: h.points[1 - i]!,
    })),
  };
}
// Compute account totals from settled room records. Retries never increment a counter.
export function rewards(
  rooms: Duel[],
  u: string,
  now: number,
  code = "",
): Summary {
  const out = {
    xp: 0,
    rank: 0,
    wins: 0,
    count: 0,
    today: 0,
    earned: 0,
    gain: 0,
  };
  const seen = new Set<string>(),
    days = new Map<number, number>();
  for (const r of [...rooms].sort(
    (a, b) => a.finished - b.finished || a.id.localeCompare(b.id),
  )) {
    if (
      r.stage !== "complete" ||
      (r.host !== u && r.guest !== u) ||
      r.attempts.some((t) => t !== 3)
    )
      continue;
    const i = r.host === u ? 0 : 1,
      score = total(r, i),
      other = total(r, 1 - i);
    const day = Math.floor(r.finished / 86400000),
      key = [day, r.game, i ? r.host : r.guest].join("/");
    if (!score || !other || seen.has(key) || (days.get(day) ?? 0) >= 5)
      continue;
    days.set(day, (days.get(day) ?? 0) + 1);
    seen.add(key);
    const xp = score / 10,
      gain = score > other ? 3 : score === other ? 1 : 0;
    out.xp += xp;
    out.rank += gain;
    out.wins += Number(gain === 3);
    out.count++;
    if (code === r.code) {
      out.earned = xp;
      out.gain = gain;
    }
  }
  out.today = days.get(Math.floor(now / 86400000)) ?? 0;
  return out;
}
