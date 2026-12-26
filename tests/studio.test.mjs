import test from "node:test";
import assert from "node:assert/strict";
import { packs, accepts, makeDeck } from "../public/practice/studio-engine.js";

test("each pack supports every format with a single correct answer", () => {
  assert.ok(packs.length >= 100);
  assert.equal(new Set(packs.map((p) => p.sport + p.title)).size, packs.length);
  for (const p of packs) {
    assert.ok(p.names.length >= 2 && p.years.length >= 3, p.title);
    for (const year of p.years) {
      assert.match(year, /^\d{4}$/);
      assert.ok(p.results[year].trim());
    }
    for (const mode of ["darts", "sprint", "recall", "rewind"]) {
      for (const level of [0, 1, 2, 3]) {
        const deck = makeDeck([p], mode, level);
        assert.equal(
          new Set(deck.map((q) => q.year)).size,
          Math.min(10, p.years.length),
        );
        for (const q of deck) {
          assert.ok(q.choices.length >= 2 && q.choices.length <= level + 2);
          assert.deepEqual(
            q.choices.filter((a) => accepts(q, a)),
            [q.answer],
          );
          if (mode === "rewind")
            assert.deepEqual(
              q.choices.filter((y) => p.results[y] === q.name),
              [q.year],
            );
          assert.equal(accepts(q, ""), false);
        }
      }
    }
  }
});
test("titles and hosts remain distinct and postponed editions retain their official year", () => {
  assert.equal(
    packs.find((p) => p.title === "Summer Olympics").results[2020],
    "Tokyo",
  );
  assert.equal(
    packs.find((p) => p.title.includes("Ashes")).kind,
    "Holder after series",
  );
  assert.equal(
    packs.find((p) => p.title.includes("Sheffield")).results[2024],
    "Western Australia",
  );
  assert.equal(
    packs.find((p) => p.title.includes("Copa del Rey")).results[2020],
    "Real Sociedad",
  );
  assert.equal(
    new Set(makeDeck(packs, "sprint", 1).map((q) => q.pack)).size,
    10,
  );
});
test("typed names accept accents and club aliases without arbitrary partial answers", () => {
  const pack = packs.find((p) => p.title.includes("La Liga"));
  const q = { pack, answer: "Atlético Madrid" };
  assert.ok(accepts(q, "atletico madrid"));
  assert.ok(!accepts(q, "Madrid"));
  assert.ok(!accepts(q, "Real Madrid"));
  assert.ok(
    accepts({ pack: packs[0], answer: "Manchester United" }, "man utd"),
  );
});
