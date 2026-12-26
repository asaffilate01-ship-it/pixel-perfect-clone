import { competitions } from "./honours.js";
import { match } from "./circuit-engine.js";
import { seasons } from "./seasons.js";

export const packs = [
  ...competitions.map(({ sport, title, wins }) => [
    sport,
    title,
    "Champion",
    Object.fromEntries(
      Object.entries(wins).flatMap(([name, years]) =>
        years.map((year) => [year, name]),
      ),
    ),
  ]),
  ...seasons,
].map(([sport, title, kind, results], id) => {
  const years = Object.keys(results);
  const names = [...new Set(Object.values(results))];
  const wins = Object.fromEntries(
    names.map((n) => [n, years.filter((y) => results[y] === n)]),
  );
  const tags =
    {
      0: "EPL England",
      1: "UEFA UCL",
      3: "NHL",
      4: "MLB",
      8: "darts",
      11: "NFL",
      12: "FIFA WC soccer",
      13: "FIFA WC soccer",
      17: "UEFA Euros",
      19: "AFCON",
    }[id] || "";
  const extra =
    sport === "Football"
      ? "soccer"
      : sport === "Motor racing"
        ? "motorsport"
        : sport === "Athletics"
          ? "track and field"
          : sport === "Australian rules"
            ? "aussie rules"
            : /Ranji|Sheffield|County/.test(title)
              ? "first class"
              : /Big Bash|IPL|PSL|CPL/.test(title)
                ? "T20"
                : /T20 World Cup/.test(title)
                  ? "T20I"
                  : /ODI|Champions Trophy/.test(title)
                    ? "one day"
                    : "";
  return {
    id,
    sport,
    title,
    kind,
    years,
    wins,
    names,
    results,
    search: indexTerms(
      [sport, title, tags, extra, ...years, ...names].join(" "),
    ),
  };
});

function indexTerms(value) {
  return [
    ...new Set(
      value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean),
    ),
  ];
}
export function matchesPack(pack, query) {
  const terms = indexTerms(query);
  return terms.every((t) =>
    pack.search.some(
      (word) =>
        word === t ||
        (t.length >= 3 &&
          !/^(nba|nhl|nfl|mlb|cfl|ipl|psl|mls|cpl|pga|wnba|ncaa|icc|fifa|uefa|afc)$/.test(
            t,
          ) &&
          word.startsWith(t)),
    ),
  );
}
export function clean(s) {
  return s
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
export function shuffled(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function makeDeck(
  pool,
  mode,
  level,
  random = Math.random,
  seen = new Set(),
) {
  // Take one edition from each pack before repeating a competition.
  const queues = shuffled(pool, random).map((pack) =>
    shuffled(pack.years, random)
      .filter((year) => !seen.has(identity(pack, mode, year)))
      .map((year) => ({ pack, year })),
  );
  const deck = [];
  while (deck.length < 10 && queues.some((q) => q.length)) {
    for (const queue of queues) {
      if (!queue.length || deck.length === 10) continue;
      const { pack, year } = queue.pop();
      const name = pack.results[year];
      const reverse = mode === "rewind";
      const answer = reverse ? year : name;
      const others = reverse
        ? pack.years.filter((y) => pack.results[y] !== name)
        : pack.names.filter((n) => n !== name);
      const choices = shuffled(
        [answer, ...shuffled(others, random).slice(0, level + 1)],
        random,
      );
      const prompt = reverse
        ? "In which of these editions was " +
          name +
          " the " +
          pack.kind.toLowerCase() +
          (pack.wins[name].length > 1
            ? " (result " +
              (pack.wins[name].indexOf(year) + 1) +
              " of " +
              pack.wins[name].length +
              " for this name in the pack)"
            : "") +
          "?"
        : pack.kind === "Host city"
          ? "Which city hosted the " + year + " edition?"
          : pack.kind === "Holder after series"
            ? "Who held the Ashes after the series ending in " + year + "?"
            : "Who won the " + year + " edition?";
      deck.push({
        pack,
        year,
        name,
        answer,
        choices,
        prompt: [12, 17].includes(pack.id)
          ? prompt + " " + studioReview.association
          : prompt,
        id: identity(pack, mode, year),
      });
    }
  }
  return deck;
}
const aliases = {
  jeongeunlee: "Jeongeun Lee6",
  louisianastate: "LSU",
  usa: "United States",
  us: "United States",
  unitedstatesofamerica: "United States",
  uconn: "UConn",
  connecticut: "UConn",
  wolves: "Wolverhampton Wanderers",
  csk: "Chennai Super Kings",
  kkr: "Kolkata Knight Riders",
  mi: "Mumbai Indians",
  lafc: "Los Angeles FC",
  nycfc: "New York City FC",
  czechrepublic: "Czechia",
  rio: "Rio de Janeiro",
  nz: "New Zealand",
  spurs: "Tottenham Hotspur",
  bvb: "Borussia Dortmund",
  psv: "PSV Eindhoven",
  atletico: "Atlético Madrid",
};
export function accepts(q, input) {
  if (q.pack.rows) return input === q.answer;
  if (q.answer === q.year) return input === q.answer;
  const key = clean(input);
  if (!key) return false;
  const period = studioReview.periodNames[q.pack.id + "/" + q.year];
  if (q.answer === "Germany" && period && clean(period) === key) return true;
  if (match(q.pack, input) === q.answer || aliases[key] === q.answer)
    return true;
  if (
    [
      "Golf",
      "Tennis",
      "Boxing",
      "Squash",
      "Motor racing",
      "Athletics",
    ].includes(q.pack.sport) &&
    q.pack.kind !== "Host city"
  ) {
    const matches = q.pack.names.filter(
      (n) => clean(n.split(" ").at(-1)) === key,
    );
    return matches.length === 1 && matches[0] === q.answer;
  }
  return false;
}

import { records } from "./records.js";
import { players } from "./players.js";
import { checked } from "./checked.js";
import { world } from "./world.js";
// Prompt, comparison, stat units, lower wins, optional date convention.
export const formats = {
  "90-minute score": [
    "What was the score after 90 minutes in this order?",
    "Which match had more goals in 90 minutes?",
    " goals",
    false,
  ],
  "First innings top scorer": [
    "Who top-scored in the first innings for the first team listed?",
    "Which first innings had the higher individual batting score?",
    " runs",
    false,
  ],
  "Starting QB for the first team": [
    "Who started at quarterback for the first team listed?",
    "Which first-listed team scored more points?",
    " team points",
    false,
  ],
  "Gold medallist": [
    "Who won gold?",
    "Which event’s gold medallist won more medals at those Games, including team events?",
    " medals at those Games",
    false,
  ],
  "Race winner": [
    "Who won this Grand Prix?",
    "Which race winner started further back on the grid?",
    " on the grid",
    false,
  ],
  "Opening goalscorer": [
    "Who scored the opening goal?",
    "Which match had the earlier opening goal?",
    "′ opening goal",
    true,
  ],
  "Final score": [
    "What was the final score in this order, including any overtime?",
    "Which game had the higher combined score?",
    " combined",
    false,
  ],
  "Gold delegation": [
    "Which delegation won gold?",
    "Which Olympic event took place earlier?",
    " edition",
    true,
  ],
};
export const displayFixture = (kind, key) =>
  kind === "Gold delegation" ? key.replace(/ \d{4} · /, " · ") : key;

export const fixture = (r) =>
  r[1].endsWith(" Grand Prix")
    ? r[1] + " · " + r[2] + " · " + r[0]
    : r[0].length === 4
      ? r[2] + " " + r[0] + " · " + r[1]
      : r[1] + " v " + r[2] + " · " + r[0];
export const sourceArchives = [...records, ...players, ...world].map(
  ([sport, title, rows, format, secondSource], i) => ({
    secondSource,
    sourcePair: checked[i + packs.length],
    id: i + packs.length,
    sport,
    title,
    rows,
    years: rows.map((r) => r[0].slice(0, 4)),
    search: indexTerms(
      [
        sport,
        title,
        format || "",
        format === "Race winner"
          ? "motorsport formula one formula 1"
          : format === "Gold delegation"
            ? "olympics gold team"
            : sport === "Football"
              ? "soccer"
              : sport === "Cricket"
                ? "batting runs"
                : sport === "American football"
                  ? "quarterback QB"
                  : "gold medals",
        ...rows.flatMap((r) => [r[0].slice(0, 4), r[1], r[2], r[4]]),
      ].join(" "),
    ),
    kind:
      format ||
      (title.startsWith("Olympics")
        ? "Gold medallist"
        : sport === "American football"
          ? "Starting QB for the first team"
          : sport === "Football"
            ? "90-minute score"
            : "First innings top scorer"),
  }),
);
// Keep imported rows and legacy live identities immutable. New games use
// the delegation at the event, not a later name from the source tables.
export const studioReview = {
  corrections: {
    358: [
      14,
      "Sydney 2000 · Men's Volleyball",
      "Serbia and Montenegro",
      "Yugoslavia",
    ],
    438: [
      3,
      "Atlanta 1996 · Women's Small-Bore Rifle, Three Positions, 50 metres",
      "Serbia and Montenegro",
      "Yugoslavia",
    ],
  },
  periodNames: {
    "12/1954": "West Germany",
    "12/1974": "West Germany",
    "12/1990": "West Germany",
    "17/1972": "West Germany",
    "17/1980": "West Germany",
  },
  association: "Germany includes West Germany.",
  era: "Use the 1972–2016 Games.",
};
export const archives = sourceArchives.map((p) => {
  const correction = studioReview.corrections[p.id];
  if (!correction) return p;
  const [index, key, oldName, name] = correction;
  const rows = p.rows.slice();
  const row = rows[index];
  if (!row || fixture(row) !== key || row[4] !== oldName || row[5] !== "SCG")
    throw Error("Stale delegation review");
  rows[index] = [...row.slice(0, 4), name, "YUG"];
  return {
    ...p,
    rows,
    search: [
      ...p.search.filter((t) => !["serbia", "montenegro"].includes(t)),
      ...indexTerms(name),
    ],
  };
});

// All forward modes share exposure history. Pair order never changes identity.
export function identity(pack, mode, key, other) {
  if (mode === "clash")
    return pack.id + ":c:" + Math.min(key, other) + "-" + Math.max(key, other);
  return pack.id + ":" + (mode === "rewind" ? "r:" : "q:") + key;
}
// If two events collapse to the same label, neither is safe against a
// third event either. Leave the rows and all existing history keys in place.
function uniqueLabels(labels) {
  const seen = new Set(),
    repeated = new Set();
  for (const label of labels) {
    if (seen.has(label)) repeated.add(label);
    seen.add(label);
  }
  return labels.map((label) => !repeated.has(label));
}
function options(pack, mode, seen, limit = Infinity) {
  const out = [];
  if (mode === "clash") {
    const eligible = uniqueLabels(
      pack.rows.map((r) => displayFixture(pack.kind, fixture(r))),
    );
    for (let i = 0; i < pack.rows.length; i++) {
      for (let j = i + 1; j < pack.rows.length; j++) {
        if (pack.rows[i][3] === pack.rows[j][3] || !eligible[i] || !eligible[j])
          continue;
        const id = identity(pack, mode, i, j);
        if (!seen.has(id)) out.push({ i, j, id });
        if (out.length >= limit) return out;
      }
    }
  } else {
    for (let i = 0; i < pack.years.length; i++) {
      const id = identity(pack, mode, pack.rows ? i : pack.years[i]);
      if (!seen.has(id)) out.push({ i, id });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
export function remaining(pool, mode, seen, max = 10) {
  let n = 0;
  for (const pack of pool) {
    n += options(pack, mode, seen, max - n).length;
    if (n >= max) break;
  }
  return n;
}
export function resetDraw(pool, mode, seen) {
  for (const pack of pool)
    for (const item of options(pack, mode, new Set())) seen.delete(item.id);
}
export function matchDeck(
  pool,
  mode,
  level,
  random = Math.random,
  seen = new Set(),
) {
  const deck = [];
  const queues = shuffled(pool, random).map((pack) => ({
    pack,
    items: null,
    used: new Set(),
  }));
  while (deck.length < 10) {
    const start = deck.length;
    for (const queue of queues) {
      const { pack, used } = queue;
      queue.items ??= shuffled(options(pack, mode, seen), random);
      if (!queue.items.length) continue;
      // Prefer comparisons with two new fixtures whenever possible.
      const index =
        mode === "clash"
          ? queue.items.findIndex((p) => !used.has(p.i) && !used.has(p.j))
          : -1;
      const { i, j, id } = queue.items.splice(index, 1)[0];
      used.add(i);
      used.add(j);
      const row = pack.rows[i],
        kind = pack.kind;
      const [prompt, compare, unit, lower] = formats[kind];
      const label = (r) => displayFixture(kind, fixture(r));
      const detail = (r) =>
        fixture(r) +
        " · " +
        r[4] +
        (["90-minute score", "Final score", "Gold delegation"].includes(kind)
          ? ""
          : " (" + r[3] + unit + ")");
      if (mode === "clash") {
        const rival = pack.rows[j];
        const winner = row[3] < rival[3] === lower ? row : rival;
        deck.push({
          id,
          pack,
          prompt:
            kind === "Gold delegation" && pack.id < 362
              ? compare + " " + studioReview.era
              : compare,
          choices: shuffled([label(row), label(rival)], random),
          answer: label(winner),
          name: detail(row) + " / " + detail(rival),
          year: "Comparison",
        });
      } else {
        const answer = row[4];
        const alternatives = [...new Set(pack.rows.map((r) => r[4]))].filter(
          (v) => v !== answer,
        );
        deck.push({
          id,
          pack,
          prompt: fixture(row) + " · " + prompt,
          choices: shuffled(
            [answer, ...shuffled(alternatives, random).slice(0, level + 1)],
            random,
          ),
          answer,
          name: detail(row),
          year: kind,
        });
      }
      if (deck.length === 10) break;
    }
    if (deck.length === start) break;
  }
  return deck;
}
export function studioDeck(
  pool,
  mode,
  level,
  random = Math.random,
  seen = new Set(),
) {
  const a = makeDeck(
    pool.filter((p) => !p.rows),
    mode,
    level,
    random,
    seen,
  );
  const b = matchDeck(
    pool.filter((p) => p.rows),
    mode,
    level,
    random,
    seen,
  );
  const first = a.slice(0, Math.max(5, 10 - b.length));
  return shuffled([...first, ...b.slice(0, 10 - first.length)], random);
}
