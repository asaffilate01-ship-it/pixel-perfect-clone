import test from "node:test";
import assert from "node:assert/strict";
import { collect, verify, observations } from "../scripts/verify-studio.mjs";
import { liveData } from "../src/lib/liveData.server.ts";
import { drawStudio, reserve } from "../src/lib/studioRounds.server.ts";
import { newDuel, step, project, rewards } from "../src/lib/circuitDuel.ts";
import { seal, open } from "../src/lib/circuitStore.server.ts";
import {
  packs,
  accepts,
  archives,
  identity,
  remaining,
  matchDeck,
  fixture,
} from "../public/practice/studio-engine.js";
process.env.FANZENO_CIRCUIT_SECRET = crypto.randomUUID();

test("Every PR 123 record is accounted for exactly once, independently of previous matches", () => {
  const { rows, summary } = verify();
  assert.equal(new Set(rows.map((r) => r.pack + "/" + r.row)).size, 9472);
  assert.equal(
    summary.verified + summary.priorMatchOnly + summary.consistencyOnly,
    9472,
  );
  assert.equal(summary.laterRowsExcluded, 2229);
  assert.ok(rows.some((r) => r.priorMatch && !r.proof));
  assert.ok(rows.some((r) => !r.priorMatch && r.proof));
  assert.equal(rows.filter((r) => r.previous).length, 2);
  assert.ok(rows.filter((r) => r.kind === "Race winner").every((r) => r.proof));
});
test("Reject stale or ambiguous evidence, reversed scores, false leaders and unsupported corrections", () => {
  for (const [pack, edit] of [
    [413, (g) => g.facts[0].reverse()],
    [413, (g) => g.facts[0].splice(3, 2, 2, 1)],
    [337, (g) => g.facts[0][4]++],
    [337, (g) => (g.facts[0][3] = "Oscar Piastri")],
    [166, (g) => (g.facts[0][3] = "Donovan McNabb")],
    [103, (g) => (g.facts[0][4] = 44)],
    [358, (g) => (g.facts = [])],
    [438, (g) => g.facts.push(g.facts[0])],
    [438, (g) => (g.sources = ["https://www.espn.com/example"])],
    [438, (g) => (g.title = "Other event")],
    [12, (g) => (g.facts.find((x) => x[0] === "1954")[1] = "Germany")],
  ]) {
    const copy = structuredClone(observations);
    edit(copy.find((g) => g.pack === pack));
    assert.throws(() => collect(copy), { name: "AssertionError" });
  }
});
for (const [id, index] of [
  [358, 14],
  [438, 3],
])
  test(
    "Saved and new rooms keep the correct edition and unchanged history and rewards in pack " +
      id,
    () => {
      const p = archives[id - 100],
        key = id + "/" + fixture(p.rows[index]);
      assert.equal(key, id + "/" + liveData[id][2][index][0]);
      assert.equal(identity(p, "sprint", index), id + ":q:" + index);
      const queue = [
        id + "/" + fixture(p.rows[0]),
        key,
        id + "/" + fixture(p.rows[1]),
      ];
      const runs = [];
      for (const legacy of [true, false]) {
        let r = {
          ...newDuel("a", "sprint", 0),
          pack: id,
          upcoming: [...queue],
        };
        if (legacy) delete r.studioEdition;
        r = step(r, "b", { op: "join" }, 1, drawStudio);
        for (let turn = 1; turn <= 3; turn++) {
          const answer = r.privateResult.answer;
          if (turn === 2) {
            assert.equal(
              answer,
              legacy ? "Serbia and Montenegro" : "Yugoslavia",
            );
            assert.ok(
              !r.q.choices.includes(
                legacy ? "Yugoslavia" : "Serbia and Montenegro",
              ),
            );
          }
          const command = { op: "answer", turn, pick: answer };
          r = step(r, "a", command, turn * 10, drawStudio);
          const saved = structuredClone(r);
          r = open(seal(r));
          assert.deepEqual(r, saved);
          assert.deepEqual(
            step(r, "a", command, turn * 10 + 1, drawStudio),
            saved,
          );
          assert.ok(!("privateResult" in project(r, "b", turn * 10)));
          r = step(
            r,
            "b",
            turn === 3
              ? { ...command, pick: r.q.choices.find((c) => c !== answer) }
              : command,
            turn * 10 + 2,
            drawStudio,
          );
        }
        assert.deepEqual(r.played, queue);
        assert.equal(r.stage, "complete");
        assert.ok(
          !reserve({ ...newDuel("a", "darts", 0), pack: id }, [r]).includes(
            key,
          ),
        );
        const stats = rewards([r, open(seal(r))], "a", 100);
        assert.equal(stats.xp, 30);
        assert.equal(stats.rank, 3);
        runs.push(stats);
        const pair = {
          ...newDuel("a", "clash", 0),
          upcoming: [id + "/pair:0:" + index],
        };
        if (legacy) delete pair.studioEdition;
        drawStudio(pair);
        assert.ok(
          pair.privateResult.detail.includes(
            legacy ? "Serbia and Montenegro" : "Yugoslavia",
          ),
        );
      }
      assert.deepEqual(...runs);
    },
  );
test("Period name is accepted only for the relevant editions, with no extra multiple-choice answer", () => {
  for (const [id, year, valid] of [
    [12, 1954, true],
    [12, 1974, true],
    [12, 1990, true],
    [17, 1972, true],
    [17, 1980, true],
    [12, 2014, false],
    [17, 1996, false],
  ]) {
    const q = { pack: packs[id], year: String(year), answer: "Germany" };
    assert.equal(accepts(q, "West Germany"), valid);
    let r = { ...newDuel("a", "recall", 0), upcoming: [id + "/" + year] };
    r = step(r, "b", { op: "join" }, 1, drawStudio);
    assert.deepEqual(r.q.choices, []);
    r = step(
      r,
      "a",
      { op: "answer", turn: 1, pick: "West Germany" },
      2,
      drawStudio,
    );
    assert.equal(r.pending[0], valid ? 100 : 0);
  }
});
test("Repeated hidden-year labels cannot compete with any third event", () => {
  const id = 202,
    p = archives[id - 100],
    rows = structuredClone(p.rows);
  rows[1] = [
    String(Number(rows[0][0]) + 4),
    rows[0][1],
    rows[0][2],
    rows[0][3] + 4,
    ...rows[1].slice(4),
  ];
  const sample = { ...p, rows };
  const expected = rows
    .slice(2)
    .reduce(
      (n, r, i) => n + rows.slice(i + 3).filter((t) => r[3] !== t[3]).length,
      0,
    );
  assert.equal(remaining([sample], "clash", new Set(), Infinity), expected);
  const bank = liveData[id][2],
    original = bank[1];
  try {
    bank[1] = [fixture(rows[1]), rows[1][4], rows[1][3]];
    const room = { ...newDuel("a", "clash", 0), pack: id };
    const used = [];
    for (let n = 0; n < Math.floor(expected / 3); n++) {
      const ids = reserve(room, [{ played: used, finished: 1 }]);
      for (const key of ids) assert.doesNotMatch(key, /pair:[01]:/);
      used.push(...ids);
    }
    assert.equal(new Set(used).size, used.length);
  } finally {
    bank[1] = original;
  }
  assert.match(matchDeck([p], "clash", 1)[0].prompt, /1972–2016/);
  assert.match(
    drawStudio({ ...newDuel("a", "clash", 0), pack: id }).label,
    /1972–2016/,
  );
});
