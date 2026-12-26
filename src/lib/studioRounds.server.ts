import { review } from "./studioReview.server.ts";
import { liveData, formats } from "./liveData.server.ts";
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
const display = (kind: string, key: string) =>
  kind === "Gold delegation" ? key.replace(/ \d{4} · /, " · ") : key;
// Reserve only the three keys, never the players' histories. The room snapshot
// keeps this queue private and carries it across retries and reconnections.
export function reserve(r: Duel, history: Duel[] = []) {
  const previous = new Map<string, number>();
  for (const match of history)
    for (const id of match.played ?? []) {
      previous.set(id, Math.max(previous.get(id) ?? 0, match.finished || 1));
    }
  const packs = liveData
    .map((_, i) => i)
    .filter(
      (i) =>
        acceptsPack(r.game, i >= archiveStart) &&
        (r.pack == null || r.pack === i),
    );
  // Do this once per pack rather than once for every candidate pair.
  const blocked = new Map<number, Set<number>>();
  if (r.game === "clash") {
    for (const id of packs) {
      const [, kind, rows] = liveData[id]!;
      const first = new Map<string, number>(),
        duplicates = new Set<number>();
      rows.forEach(([key], i) => {
        const label = display(kind, key);
        const index = first.get(label);
        if (index !== undefined) {
          duplicates.add(index);
          duplicates.add(i);
        } else first.set(label, i);
      });
      if (duplicates.size) blocked.set(id, duplicates);
    }
  }
  const taken = new Set(r.played);
  const selected: string[] = [];
  for (let turn = taken.size; turn < 3; turn++) {
    let oldest = Infinity,
      candidates: string[] = [];
    // One candidate per pack gives a mixed draw without favouring larger archives.
    for (const id of packs) {
      const rows = liveData[id]![2],
        excluded = blocked.get(id);
      let best = Infinity,
        options: string[] = [];
      const consider = (key: string) => {
        if (taken.has(key)) return;
        const score = previous.get(key) ?? 0;
        if (score < best) {
          best = score;
          options = [];
        }
        if (score === best) options.push(key);
      };
      for (let i = 0; i < rows.length; i++) {
        if (r.game !== "clash") consider(id + "/" + rows[i]![0]);
        else
          for (let j = i + 1; j < rows.length; j++) {
            if (
              rows[i]![2] !== rows[j]![2] &&
              !excluded?.has(i) &&
              !excluded?.has(j)
            )
              consider(id + "/pair:" + i + ":" + j);
          }
      }
      if (!options.length) continue;
      if (best < oldest) {
        candidates = [];
        oldest = best;
      }
      if (best === oldest) candidates.push(pick(options));
    }
    if (!candidates.length) throw Error("Choose a compatible competition");
    const key = pick(candidates);
    selected.push(key);
    taken.add(key);
  }
  return selected;
}
export function drawStudio(r: Duel): Question {
  const identity = (r.upcoming ??= reserve(r)).shift();
  if (!identity) throw Error("No remaining question");
  const split = identity.indexOf("/");
  const id = Number(identity.slice(0, split)),
    token = identity.slice(split + 1);
  const [title, kind, original] = liveData[id]!;
  // Snapshots without an edition retain the entire legacy bank, including
  // choices and comparison explanations for questions still in the queue.
  const current = r.studioEdition === 1;
  const correction = current && review.corrections[id];
  const rows = correction ? original.slice() : original;
  if (correction) {
    const [i, key, oldName, name] = correction;
    const source = original[i];
    if (!source || source[0] !== key || source[1] !== oldName)
      throw Error("Stale delegation review");
    rows[i] = [key, name, source[2]];
  }
  const pair = token.split(":");
  const row =
    r.game === "clash"
      ? rows[Number(pair[1])]
      : rows.find(([k]) => k === token);
  if (!row) throw Error("Question unavailable");
  (r.played ??= []).push(identity);
  const [key, name, stat] = row;
  const format = id >= archiveStart ? formats[kind] : undefined;
  let label = title + " · " + key + " · " + (format?.[0] ?? kind),
    answer = name,
    detail = name;
  let alternatives = Array.from(
    new Set(rows.map((item) => item[1]).filter((n) => n !== name)),
  );
  if (r.game === "rewind") {
    const matches = rows.filter((item) => item[1] === name);
    answer = key;
    detail = name + " · " + key;
    label =
      title +
      " · " +
      name +
      " · Which edition? (" +
      kind +
      (matches.length > 1
        ? " · result " +
          (matches.indexOf(row) + 1) +
          " of " +
          matches.length +
          " for this name in the pack"
        : "") +
      ")";
    alternatives = rows
      .filter((item) => item[1] !== name)
      .map((item) => item[0]);
  }
  const explain = ([k, n, v]: [string, string, number]) =>
    k +
    " · " +
    n +
    (!format ||
    ["Gold delegation", "90-minute score", "Final score"].includes(kind)
      ? ""
      : " (" + v + format[2] + ")");
  if (format) detail = explain(row);
  if (r.game === "clash" && format) {
    const other = rows[Number(pair[2])]!;
    const show = (s: string) => display(kind, s);
    label = title + " · " + format[1];
    const win = stat < other[2] === format[3];
    answer = show(win ? key : other[0]);
    alternatives = [show(win ? other[0] : key)];
    detail = explain(row) + " / " + explain(other);
  }
  if (current && r.game === "clash" && kind === "Gold delegation" && id < 362)
    label += " " + review.era;
  if (current && (id === 12 || id === 17)) label += " " + review.association;
  const periodName =
    current &&
    r.game === "recall" &&
    answer === "Germany" &&
    review.periodNames[identity];
  r.privateResult = { answer, detail, ...(periodName ? { periodName } : {}) };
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
