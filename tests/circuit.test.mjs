import test from "node:test";
import assert from "node:assert/strict";
import { competitions } from "../public/practice/honours.js";
import {
  draw,
  match,
  grade,
  decode,
  targets,
  route,
  visit,
  hits,
  value,
  levels,
  multipliers,
} from "../public/practice/circuit-engine.js";
import { readFileSync } from "node:fs";

test("20 distinct competitions cover 425 decisions with one winner per year and no cancelled events", () => {
  assert.equal(new Set(competitions.map((c) => c.title + c.sport)).size, 20);
  assert.equal(competitions.flatMap((c) => c.years).length, 425);
  for (const c of competitions) {
    assert.equal(new Set(c.years).size, c.years.length);
    for (const [n, years] of Object.entries(c.wins)) {
      assert.equal(match(c, n), n);
      assert.ok(years.length);
      for (const year of years)
        assert.equal(grade({ c, year, name: n }, 0, n), 100);
    }
    assert.ok(c.source.startsWith("https://"));
    if (c.edition) continue;
    for (let y = c.years[0]; y <= c.years.at(-1); y++)
      assert.equal(
        c.years.includes(y),
        !(
          (c.sport === "Ice hockey" && y === 2005) ||
          (c.sport === "Tennis" && y === 2020)
        ),
        c.title + " " + y,
      );
  }
});
test("aliases distinguish people and teams, retain accents and reject partial guesses", () => {
  assert.equal(match(competitions[0], "Man Utd"), "Manchester United");
  assert.equal(match(competitions[0], "United"), undefined);
  assert.equal(match(competitions[10], "Williams"), undefined);
  assert.equal(match(competitions[10], "Krejcikova"), "Barbora Krejčíková");
  assert.equal(match(competitions[11], "Rams"), undefined);
  assert.equal(match(competitions[4], "Sox"), undefined);
  assert.equal(grade({ c: competitions[0] }, 1, "Leicester"), 100);
  assert.equal(grade({ c: competitions[0] }, 1, "Manchester United"), 20);
  assert.equal(grade({ c: competitions[0] }, 1, ""), 0);
});
test("all levels use the site labels and multipliers, and every answer is available exactly once", () => {
  const src = readFileSync("src/lib/fanzeno.ts", "utf8")
    .split("export const DIFFICULTIES =")[1]
    .split("as const")[0];
  assert.deepEqual(
    [...src.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]),
    levels,
  );
  assert.deepEqual(
    [...src.matchAll(/multiplier: (\d+)/g)].map((m) => Number(m[1])),
    multipliers,
  );
  for (const c of competitions)
    for (const level of [0, 1, 2, 3])
      for (const players of [1, 2]) {
        const conf = { seed: 1245, game: 0, players, level, category: c.id };
        const deck = draw(conf);
        assert.equal(new Set(deck.map((q) => q.year)).size, deck.length);
        for (const q of deck) {
          assert.equal(q.options.length, [2, 3, 4, 1][level]);
          assert.equal(
            q.options.filter((n) => q.c.wins[n].includes(q.year)).length,
            1,
          );
        }
      }
});
test("cross-device challenge repeats only the same settings and rejects invalid input", () => {
  for (const game of [0, 1, 2]) {
    const conf = decode("#v1." + game + ".2.-1.4090.200");
    assert.deepEqual(draw(conf), draw({ ...conf, goal: 0 }));
  }
  for (const h of [
    "#v1.3.1.-1.1.1",
    "#v1.1.4.-1.1.1",
    "#v1.2.1.0.1.1",
    "#v1.0.1.-1.1.501",
    "#v1.0.1.-1.1.<img>",
  ])
    assert.equal(decode(h), undefined);
});
test("every target has a legal double-out route, including 170, bull and bust boundaries", () => {
  assert.equal(new Set(hits).size, 62);
  for (const t of targets.flat()) {
    const path = route(t);
    assert.ok(path?.length <= 3, String(t));
    assert.equal(visit(t, path).status, "Checkout");
    assert.equal(
      path.reduce((s, h) => s + value(h), 0),
      t,
    );
  }
  assert.equal(visit(50, [50]).status, "Checkout");
  assert.equal(visit(25, [25]).status, "Bust");
  assert.equal(visit(40, [120, 120]).status, "Bust");
  assert.equal(visit(40, [119, 120]).status, "Bust");
  assert.equal(visit(170, [320, 320, 50]).status, "Checkout");
  assert.equal(visit(170, [120, 120, 120]).status, "Out of darts");
  assert.equal(route(169), undefined);
});

test("fresh circuit games avoid earlier rounds and keep challenge seeds portable", async () => {
  const { freshDraw, draw } = await import(
    "../public/practice/circuit-engine.js"
  );
  for (const game of [0, 1, 2]) {
    const conf = { game, level: 1, category: -1, players: 1 };
    let seed = 0;
    const first = freshDraw(conf, [], () => ++seed);
    seed = 0;
    const second = freshDraw(conf, first.keys, () => ++seed);
    assert.ok(second.keys.every((k) => !first.keys.includes(k)));
    assert.deepEqual(
      second.deck,
      draw({ ...conf, seed: second.seed, goal: 200 }),
    );
  }
});
