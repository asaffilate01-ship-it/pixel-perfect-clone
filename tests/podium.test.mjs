import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cups,
  draw,
  score,
  ceiling,
  validRun,
} from "../public/practice/podium-engine.js";

test("champions cover each edition once", () => {
  const totals = [22, 9, 13, 9, 10, 17, 13, 18];
  cups.forEach(([sport, title, period, wins, others], i) => {
    const years = Object.values(wins).flat();
    assert.equal(years.length, totals[i], sport + " " + title);
    assert.equal(new Set(years).size, years.length);
    assert.equal(Math.min(...years) + "–" + Math.max(...years), period);
    assert.ok(others.every((n) => !wins[n]));
  });
});
test("daily draws are deterministic, distinct and solvable", () => {
  for (let seed = 20000; seed < 21000; seed++) {
    const rounds = draw(seed);
    assert.deepEqual(rounds, draw(seed));
    assert.equal(new Set(rounds.map((c) => c.sport + c.title)).size, 3);
    for (const c of rounds) {
      assert.equal(new Set(c.options).size, 8);
      const winners = c.options.filter((n) => c.wins[n]);
      assert.ok(winners.length >= 4 && winners.length <= 5);
      assert.ok(ceiling(c) >= 40 && ceiling(c) <= 120);
    }
  }
});
test("only the starred pick doubles and misses give nothing", () => {
  const c = {
    wins: { A: [1], B: [2, 3], C: [4, 5, 6] },
    options: ["A", "B", "C", "D"],
  };
  const entry = { picks: ["A", "B", "C"], star: "B", locked: true };
  assert.equal(score(c, entry), 80);
  assert.equal(score(c, { picks: ["A", "B", "D"], star: "D" }), 50);
  assert.equal(ceiling(c), 90);
  assert.ok(validRun([c], [entry]));
  for (const patch of [
    { picks: ["A", "A", "B"] },
    { star: null },
    { star: "D" },
    { picks: ["A", "B", "<script>"] },
    { picks: ["B"] },
  ]) {
    assert.ok(!validRun([c], [{ ...entry, ...patch }]));
  }
  assert.ok(!validRun([c, c], [{ ...entry, locked: false }, entry]));
});
