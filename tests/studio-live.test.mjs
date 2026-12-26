import test from "node:test";
import assert from "node:assert/strict";
import { step, project, newDuel, rewards } from "../src/lib/circuitDuel.ts";
import { drawStudio } from "../src/lib/studioRounds.server.ts";
import { seal, open } from "../src/lib/circuitStore.server.ts";
import {
  packs,
  archives,
  fixture,
  studioDeck,
  matchDeck,
} from "../public/practice/studio-engine.js";
import { liveData } from "../src/lib/liveData.server.ts";
import { packLabels } from "../src/lib/studioLabels.ts";

process.env.FANZENO_CIRCUIT_SECRET = crypto.randomUUID();
test("Offline and live sources agree, match questions always have a unique answer", () => {
  const all = [...packs, ...archives];
  assert.equal(all.length, 202);
  assert.equal(liveData.length, all.length);
  assert.equal(
    archives.reduce((n, p) => n + p.rows.length, 0),
    2837,
  );
  for (const p of all) {
    const [title, kind, rows] = liveData[p.id];
    assert.equal(title, packLabels[p.id]);
    assert.equal(title, p.sport + " · " + p.title);
    assert.equal(kind, p.kind);
    assert.deepEqual(
      rows,
      p.rows
        ? p.rows.map((r) => [fixture(r), r[4], r[3]])
        : p.years.map((y) => [y, p.results[y], 0]),
    );
    assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
    if (!p.rows) continue;
    for (const [date, home, away, stat, result] of p.rows) {
      assert.ok(Date.parse(date) < Date.UTC(2026, 0, 1));
      assert.notEqual(home, away);
      assert.ok(stat >= 0 && result.length > 0);
      if (p.sport === "Football")
        assert.equal(
          stat,
          result
            .split("–")
            .map(Number)
            .reduce((a, b) => a + b),
        );
    }
    for (const mode of ["spotlight", "clash"])
      for (const level of [0, 1, 2, 3])
        for (const q of matchDeck([p], mode, level)) {
          assert.ok(q.choices.length >= 2);
          assert.equal(new Set(q.choices).size, q.choices.length);
          assert.ok(q.choices.includes(q.answer));
        }
  }
});
for (const game of [
  "darts",
  "sprint",
  "recall",
  "rewind",
  "spotlight",
  "clash",
])
  test(
    game +
      " · two accounts, every pack, reconnect, expiry, scoring and duplicate protection",
    () => {
      const options =
        game === "darts" || game === "sprint"
          ? [...packs, ...archives]
          : game === "spotlight" || game === "clash"
            ? archives
            : packs;
      for (const p of options) {
        const room = { ...newDuel("host", game, 0), pack: p.id };
        let r = step(room, "guest", { op: "join" }, 1, drawStudio);
        assert.throws(() => project(r, "stranger", 10));
        assert.equal(
          step(r, "host", { op: "read" }, 190000, drawStudio).stage,
          "expired",
        );
        for (let turn = 1; turn <= 3; turn++) {
          const view = project(r, "guest", turn * 10);
          assert.ok(view.question.label.startsWith(packLabels[p.id]));
          assert.ok(
            !("privateResult" in view) &&
              !("played" in view) &&
              !("answer" in view.question),
          );
          if (game === "recall") assert.deepEqual(r.q.choices, []);
          const answer = r.privateResult.answer;
          const cmd = {
            op: "answer",
            turn,
            pick: game === "darts" ? { answer, darts: [r.q.target] } : answer,
          };
          if (game === "darts")
            assert.throws(() =>
              step(
                r,
                "host",
                { ...cmd, pick: [r.q.target] },
                turn * 10,
                drawStudio,
              ),
            );
          r = step(r, "host", cmd, turn * 10, drawStudio);
          assert.equal(project(r, "guest", turn * 10).theirs, (turn - 1) * 100);
          assert.deepEqual(step(r, "host", cmd, turn * 10 + 1, drawStudio), r);
          r = open(seal(r));
          r = step(r, "guest", cmd, turn * 10 + 2, drawStudio);
        }
        assert.equal(r.stage, "complete");
        assert.equal(new Set(r.played).size, 3);
        for (const u of ["host", "guest"]) {
          assert.equal(project(r, u, 100).mine, 300);
          assert.equal(rewards([r, r], u, 100).xp, 30);
        }
      }
    },
  );

test("mixed practice includes historical and player facts with unique options", () => {
  for (const mode of ["darts", "sprint"]) {
    const deck = studioDeck([...packs, ...archives], mode, 2);
    assert.equal(deck.length, 10);
    assert.equal(deck.filter((q) => q.pack.rows).length, 5);
    for (const q of deck) {
      assert.equal(q.choices.filter((c) => c === q.answer).length, 1);
      assert.ok(q.choices.every((c) => c.length <= 100));
    }
  }
});

test("Reviewed league scores and totals survive data refreshes without moving existing IDs", () => {
  for (const [id, home, away, total, result] of [
    [133, "Stockport County", "Doncaster Rovers", 6, "4–2"],
    [134, "Walsall FC", "Oldham Athletic", 3, "1–2"],
  ]) {
    const row = archives.find(p => p.id === id).rows.find(r => r[0] === "2025-12-29");
    assert.deepEqual(row, ["2025-12-29", home, away, total, result]);
    assert.ok(liveData[id][2].some(([key, score, n]) =>
      key === fixture(row) && score === result && n === total));
  }
  const spanish = archives.find(p => p.id === 153);
  assert.deepEqual(spanish.rows.find(r => r[0] === "2019-06-09"),
    ["2019-06-09", "CD Numancia", "UD Las Palmas", 2, "1–1"]);
  assert.match(packLabels[149], /Premier League · 2019\/20/);
});
