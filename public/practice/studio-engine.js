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
    search: clean([sport, title, tags, extra].join(" ")),
  };
});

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
export function makeDeck(pool, mode, level, random = Math.random) {
  // Take one edition from each pack before repeating a competition.
  const queues = shuffled(pool, random).map((pack) =>
    shuffled(pack.years, random).map((year) => ({ pack, year })),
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
          "?"
        : pack.kind === "Host city"
          ? "Which city hosted the " + year + " edition?"
          : pack.kind === "Holder after series"
            ? "Who held the Ashes after the series ending in " + year + "?"
            : "Who won the " + year + " edition?";
      deck.push({ pack, year, name, answer, choices, prompt });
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
  if (q.answer === q.year) return input === q.answer;
  const key = clean(input);
  if (!key) return false;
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
