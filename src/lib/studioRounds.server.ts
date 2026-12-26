import { liveData } from "./liveData.server.ts";
import { archiveStart } from "./studioLabels.ts";
import { acceptsPack, type Duel, type Question } from "./circuitDuel.ts";
const pick = <T>(items: T[]) =>
  items[
    Math.floor(
      (crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296) *
        items.length,
    )
  ]!;
const mix = <T>(items: T[]) => {
  const bag = [...items],
    result: T[] = [];
  while (bag.length) {
    const n = pick(bag);
    result.push(n);
    bag.splice(bag.indexOf(n), 1);
  }
  return result;
};
export function drawStudio(r: Duel): Question {
  const available = liveData
    .map((_, i) => i)
    .filter(
      (i) =>
        acceptsPack(r.game, i >= archiveStart) &&
        (r.pack == null || r.pack === i),
    );
  if (!available.length) throw Error("Choose a compatible competition");
  const id = pick(available);
  const [title, kind, rows] = liveData[id]!;
  const unused = rows.filter(([key]) => !r.played?.includes(id + "/" + key));
  const [key, name, stat] = pick(unused);
  (r.played ??= []).push(id + "/" + key);
  let label = title + " · " + key + " · " + kind,
    answer = name,
    detail = name;
  let alternatives = Array.from(
    new Set(rows.map((row) => row[1]).filter((n) => n !== name)),
  );
  if (r.game === "rewind") {
    answer = key;
    detail = name + " · " + key;
    label = title + " · " + name + " · Which edition? (" + kind + ")";
    alternatives = rows.filter((row) => row[1] !== name).map((row) => row[0]);
  }
  const gold = kind === "Gold medallist",
    qb = kind.startsWith("Starting QB");
  const unit = gold
    ? " medals at those Games"
    : qb
      ? " points for the first team listed"
      : kind === "90-minute score"
        ? " goals"
        : " runs";
  if (id >= archiveStart && kind !== "90-minute score")
    detail = name + " · " + stat + unit;
  if (r.game === "clash") {
    const other = pick(rows.filter((row) => row[2] !== stat));
    const goals = kind === "90-minute score";
    label =
      title +
      (gold
        ? " · Which event’s gold medallist won more medals at those Games, including team events?"
        : qb
          ? " · In which game did the first listed team score more points?"
          : goals
            ? " · More goals in 90 minutes?"
            : " · Higher individual score in the first innings?");
    answer = stat > other[2] ? key : other[0];
    alternatives = [stat > other[2] ? other[0] : key];
    detail =
      key +
      " · " +
      name +
      " (" +
      stat +
      unit +
      ") / " +
      other[0] +
      " · " +
      other[1] +
      " (" +
      other[2] +
      unit +
      ")";
  }
  r.privateResult = { answer, detail };
  const choices =
    r.game === "recall" ? [] : mix([answer, ...mix(alternatives).slice(0, 3)]);
  return {
    label,
    choices,
    ...(r.game === "darts"
      ? {
          target:
            pick([1, 2, 3]) * 100 +
            pick(Array.from({ length: 20 }, (_, i) => i + 1)),
        }
      : {}),
  };
}
