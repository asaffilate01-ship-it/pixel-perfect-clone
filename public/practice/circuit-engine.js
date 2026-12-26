import { competitions } from "./honours.js";
export const levels = ["Easy", "Medium", "Hard", "Expert"];
export const multipliers = [1, 2, 3, 5];
export const games = ["Final Call", "Rare Honour", "Oche Rush"];
export const beds = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];
export const targets = [
  [2, 4, 6, 8, 10, 12, 16, 18, 20, 24, 32, 36, 40],
  [41, 44, 48, 52, 54, 56, 60, 62, 64, 68, 72, 76, 80],
  [81, 85, 90, 92, 96, 98, 100, 104, 110, 112, 116, 120, 124],
  [
    130, 132, 135, 138, 140, 141, 144, 150, 153, 156, 158, 160, 161, 164, 167,
    170,
  ],
];
export function value(hit) {
  return hit === 50 || hit === 25 ? hit : (hit % 100) * Math.floor(hit / 100);
}
export const hits = [
  50,
  25,
  ...[1, 2, 3].flatMap((m) => beds.map((b) => m * 100 + b)),
];
export function visit(target, throws) {
  let left = target;
  for (const [i, hit] of throws.entries()) {
    if (i >= 3) throw Error("Three darts per visit");
    if (!hits.includes(hit)) throw Error("Invalid dart");
    left -= value(hit);
    if (!left && (hit === 50 || Math.floor(hit / 100) === 2))
      return { left, status: "Checkout", used: i + 1 };
    if (left <= 1) return { left: target, status: "Bust" };
  }
  return { left, status: throws.length === 3 ? "Out of darts" : "" };
}
export function route(target, max = 3) {
  for (let n = 1; n <= max; n++) {
    const found = find(target, n);
    if (found) return found;
  }
}
function find(t, n) {
  if (n === 1)
    return t === 50
      ? [50]
      : t > 0 && t <= 40 && t % 2 === 0
        ? [200 + t / 2]
        : null;
  for (const hit of hits.slice().sort((a, b) => value(b) - value(a))) {
    const left = t - value(hit);
    if (left < 2 || left > 60 * (n - 2) + 50) continue;
    const rest = find(left, n - 1);
    if (rest) return [hit, ...rest];
  }
}
export function label(h) {
  return h === 50
    ? "Bull"
    : h === 25
      ? "Outer bull"
      : ["", "S", "D", "T"][Math.floor(h / 100)] + (h % 100);
}
export function draw({ seed, game, level, category, players }) {
  let x = seed >>> 0;
  function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((x / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const count =
    game === 1
      ? 3
      : game === 0 && category >= 0
        ? Math.min(5, Math.floor(competitions[category].years.length / players))
        : 5;
  if (game === 2)
    return shuffle(targets[level])
      .slice(0, count)
      .flatMap((target) => Array(players).fill({ target }));
  const bank = competitions.filter((c) => category < 0 || category === c.id);
  const pool = shuffle(bank);
  const byCup = new Map(pool.map((c) => [c, shuffle(c.years)]));
  return Array.from({ length: count }, (_, i) => {
    const c = pool[i % pool.length];
    const years = byCup.get(c);
    return Array.from({ length: players }, (_, p) => {
      if (game === 1) return { c };
      const year =
        years[(Math.floor(i / pool.length) * players + p) % years.length];
      const name = Object.keys(c.wins).find((n) => c.wins[n].includes(year));
      const options = shuffle([
        name,
        ...shuffle(Object.keys(c.wins).filter((n) => n !== name)).slice(
          0,
          [1, 2, 3, 0][level],
        ),
      ]);
      return { c, year, name, options };
    });
  }).flat();
}
const aliases = {
  "Serena Williams": ["serena"],
  "Venus Williams": ["venus"],
  "Los Angeles Rams": ["la rams"],
  "Los Angeles Sparks": ["la sparks"],
  "St. Louis Rams": ["st louis rams"],
  "Ashleigh Barty": ["ash barty"],
  "Manchester United": ["man utd", "manchester utd", "man united", "mufc"],
  "Manchester City": ["man city", "mcfc"],
  "Blackburn Rovers": ["blackburn"],
  "Leicester City": ["leicester"],
  "Paris Saint-Germain": ["psg"],
  "Bayern Munich": ["bayern", "bayern münchen"],
  "AC Milan": ["milan"],
  "Inter Milan": ["inter", "internazionale"],
  Barcelona: ["barca", "fc barcelona"],
  Porto: ["fc porto"],
  "Los Angeles Lakers": ["la lakers"],
  "Oklahoma City Thunder": ["okc thunder", "okc"],
  "Golden State Warriors": ["golden state"],
  "Los Angeles Dodgers": ["la dodgers"],
  "Los Angeles Kings": ["la kings"],
  "Anaheim Angels": ["los angeles angels"],
  "Florida Marlins": ["miami marlins"],
  "Chicago White Sox": ["white sox"],
  "Boston Red Sox": ["red sox"],
  "Detroit Red Wings": ["red wings"],
  "Vegas Golden Knights": ["golden knights"],
  USA: ["united states", "united states of america", "us"],
  "Soviet Union": ["ussr"],
  "Ivory Coast": ["côte d'ivoire"],
  Netherlands: ["holland"],
  "South Africa": ["rsa"],
  "West Indies": ["windies"],
  "Michael van Gerwen": ["mvg", "van gerwen"],
  "Raymond van Barneveld": ["van barneveld"],
  "Zhao Xintong": ["zhao"],
};
export const normal = (s) =>
  s
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function match(c, s) {
  const key = normal(s);
  if (!key) return;
  const matches = Object.keys(c.wins).filter((n) => {
    const short =
      c.id >= 2 &&
      c.id < 12 &&
      ![
        "Zhao Xintong",
        "Chicago White Sox",
        "Boston Red Sox",
        "Vegas Golden Knights",
        "Detroit Red Wings",
      ].includes(n)
        ? [n.split(" ").at(-1)]
        : [];
    return [n, ...short, ...(aliases[n] || [])].some((a) => normal(a) === key);
  });
  if (matches.length === 1) return matches[0];
}
export function grade(q, game, answer) {
  if (game === 2) {
    const v = visit(q.target, answer);
    return v.status === "Checkout" ? 100 : 0;
  }
  const name = match(q.c, answer);
  if (game === 0) return name === q.name ? 100 : 0;
  if (!name) return 0;
  const titles = q.c.wins[name].length;
  const best = Math.min(
    ...Object.values(q.c.wins).map((years) => years.length),
  );
  return titles === best ? 100 : Math.max(20, 100 - 20 * (titles - best));
}
export function decode(hash) {
  const a = hash.replace(/^#v1\./, "").split(".");
  if (
    !hash.startsWith("#v1.") ||
    a.length !== 5 ||
    !a.every((v) => /^-?\d{1,10}$/.test(v))
  )
    return;
  const [game, level, category, seed, goal] = a.map(Number);
  if (
    !games[game] ||
    !levels[level] ||
    category < -1 ||
    category >= competitions.length ||
    (game !== 0 && category !== -1) ||
    seed < 0 ||
    seed > 4294967295 ||
    goal < 0 ||
    goal > (game === 1 ? 300 : 500)
  )
    return;
  return { game, level, category, seed, goal, players: 1 };
}

// Challenge links must still reproduce the exact seeded draw on any device.
export function freshDraw(config, recent, nextSeed) {
  let best = null,
    lowest = Infinity;
  const ranks = new Map(recent.map((id, i) => [id, i + 1]));
  for (let n = 0; n < 96; n++) {
    const seed = nextSeed();
    const deck = draw({ ...config, seed });
    const keys = [
      ...new Set(
        deck.map((q) =>
          q.target ? "target/" + q.target : q.c.id + "/" + (q.year ?? "rare"),
        ),
      ),
    ];
    const penalty = keys.reduce(
      (s, k) => s + (ranks.has(k) ? recent.length + 1 + ranks.get(k) : 0),
      0,
    );
    if (penalty < lowest) {
      best = { seed, deck, keys };
      lowest = penalty;
    }
    if (!penalty) break;
  }
  return best;
}
