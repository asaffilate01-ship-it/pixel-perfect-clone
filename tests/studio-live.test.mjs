import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { step, project, newDuel, rewards } from "../src/lib/circuitDuel.ts";
import { drawStudio } from "../src/lib/studioRounds.server.ts";
import { seal, open } from "../src/lib/circuitStore.server.ts";
import {
  packs,
  archives,
  sourceArchives,
  fixture,
  studioDeck,
  matchDeck,
} from "../public/practice/studio-engine.js";
import { liveData } from "../src/lib/liveData.server.ts";
import { packLabels } from "../src/lib/studioLabels.ts";

process.env.FANZENO_CIRCUIT_SECRET = crypto.randomUUID();
test("Offline and live sources agree, match questions always have a unique answer", () => {
  const all = [...packs, ...sourceArchives];
  assert.equal(all.length, 530);
  assert.equal(liveData.length, all.length);
  assert.equal(
    archives.reduce((n, p) => n + p.rows.length, 0),
    10701,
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
      if (p.kind === "90-minute score" || p.kind === "Final score")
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
    const row = archives
      .find((p) => p.id === id)
      .rows.find((r) => r[0] === "2025-12-29");
    assert.deepEqual(row, ["2025-12-29", home, away, total, result]);
    assert.ok(
      liveData[id][2].some(
        ([key, score, n]) =>
          key === fixture(row) && score === result && n === total,
      ),
    );
  }
  const spanish = archives.find((p) => p.id === 153);
  assert.deepEqual(
    spanish.rows.find((r) => r[0] === "2019-06-09"),
    ["2019-06-09", "CD Numancia", "UD Las Palmas", 2, "1–1"],
  );
  assert.match(packLabels[149], /Premier League · 2019\/20/);
});

import { reserve } from "../src/lib/studioRounds.server.ts";
import {
  remaining,
  resetDraw,
  displayFixture,
  accepts,
} from "../public/practice/studio-engine.js";
test("Full archive and title rotations give one correct offline and server answer per record", () => {
  let total = 0;
  for (const pack of [...packs, ...archives]) {
    const seen = new Set(),
      questions = new Set();
    while (remaining([pack], "sprint", seen)) {
      const deck = studioDeck([pack], "sprint", 2, () => 0.435, seen);
      assert.ok(deck.length);
      for (const q of deck) {
        assert.ok(!seen.has(q.id));
        seen.add(q.id);
        assert.ok(!questions.has(q.prompt));
        questions.add(q.prompt);
        const key = pack.rows
          ? fixture(pack.rows[Number(q.id.split(":").at(-1))])
          : q.year;
        const expected = pack.rows
          ? pack.rows.find((r) => fixture(r) === key)[4]
          : pack.results[key];
        const game = "darts",
          room = {
            ...newDuel("a", game, 0),
            pack: pack.id,
            upcoming: [pack.id + "/" + key],
          };
        const live = drawStudio(room);
        assert.equal(q.answer, expected);
        assert.equal(room.privateResult.answer, expected);
        assert.deepEqual(
          q.choices.filter((c) => accepts(q, c)),
          [expected],
        );
        assert.equal(live.choices.filter((c) => c === expected).length, 1);
        total++;
      }
    }
    assert.equal(seen.size, pack.years.length);
    assert.deepEqual(studioDeck([pack], "darts", 1, Math.random, seen), []);
    resetDraw([pack], "sprint", seen);
    assert.equal(seen.size, 0);
  }
  assert.equal(total, 11701);
});
test("Every stat comparison excludes ties, scores correctly in both orders and never recycles the reversed pair", () => {
  let total = 0;
  for (const pack of archives) {
    const seen = new Set(),
      pairs = new Set();
    const earlier = ["Opening goalscorer", "Gold delegation"].includes(
      pack.kind,
    );
    const labels = pack.rows.map((r) => displayFixture(pack.kind, fixture(r)));
    assert.equal(new Set(labels).size, labels.length);
    const stats = new Map(pack.rows.map((r, i) => [labels[i], r[3]]));
    const expected = pack.rows.reduce(
      (n, row, i) =>
        n +
        pack.rows.slice(i + 1).filter((other) => other[3] !== row[3]).length,
      0,
    );
    assert.equal(remaining([pack], "clash", seen, Infinity), expected);
    while (seen.size < expected) {
      const deck = matchDeck([pack], "clash", 2, () => 0.28, seen);
      assert.ok(deck.length > 0);
      for (const q of deck) {
        const pair = [...q.choices].sort().join("|");
        assert.ok(!pairs.has(pair));
        pairs.add(pair);
        seen.add(q.id);
        for (const [a, b] of [q.choices, [...q.choices].reverse()]) {
          assert.notEqual(stats.get(a), stats.get(b));
          assert.equal(
            q.answer,
            stats.get(a) < stats.get(b) === earlier ? a : b,
          );
        }
        const [i, j] = q.choices
          .map((c) => labels.indexOf(c))
          .sort((x, y) => x - y);
        const room = {
          ...newDuel("a", "clash", 0),
          pack: pack.id,
          upcoming: [pack.id + "/pair:" + i + ":" + j],
        };
        assert.deepEqual(
          drawStudio(room).choices.sort(),
          [...q.choices].sort(),
        );
        assert.equal(room.privateResult.answer, q.answer);
        total++;
      }
    }
    assert.equal(pairs.size, expected);
  }
  assert.ok(total > 70000);
  console.log("All unequal pairs", total);
});
test("Rematches prefer facts neither player has seen, including across modes, and take oldest only when exhausted", () => {
  for (const game of ["darts", "clash", "rewind"]) {
    const pack = game === "rewind" ? 0 : 100;
    const r = { ...newDuel("a", game, 0), pack };
    const history = [{ played: reserve(r), finished: 100 }];
    history.push({ played: reserve(r, history), finished: 200 });
    const next = reserve(r, history);
    assert.equal(
      new Set([...history.flatMap((h) => h.played), ...next]).size,
      9,
    );
  }
  const short = packs.find((p) => p.years.length === 3);
  const r = { ...newDuel("a", "sprint", 0), pack: short.id };
  const keys = reserve(r);
  assert.deepEqual(
    reserve(
      { ...r, game: "darts" },
      keys.map((key, i) => ({ played: [key], finished: i + 1 })),
    ),
    keys,
  );
});

import { matchesPack } from "../public/practice/studio-engine.js";
test("competition search separates acronyms and does not join unrelated words", () => {
  const matching = (query) =>
    [...packs, ...archives]
      .filter((p) => matchesPack(p, query))
      .map((p) => p.title);
  assert.deepEqual(matching("NBA"), ["NBA Finals", "NBA · 2024"]);
  assert.deepEqual(matching("F1 2024"), [
    "F1 Drivers’ Championship",
    "F1 · 2024",
  ]);
  assert.deepEqual(matching("MLS"), ["MLS Cup", "MLS · 2024"]);
  assert.ok(matching("mahomes").includes("NFL · Super Bowl"));
  assert.deepEqual(matching("sao paulo"), matching("São Paulo"));
});

test("Olympic answers name delegations and remain distinct after hiding years", () => {
  const questions = new Set();
  const teams = new Map([["GRE", "Greece"]]);
  for (const pack of archives.filter((p) => p.kind === "Gold delegation")) {
    const labels = new Set();
    for (const [year, event, city, stat, team, code] of pack.rows) {
      assert.equal(Number(year), stat);
      assert.equal(teams.get(code) ?? team, team);
      teams.set(code, team);
      const key = JSON.stringify([pack.sport, year, event]);
      assert.ok(!questions.has(key), key);
      questions.add(key);
      const label = JSON.stringify([city, event]);
      assert.ok(!labels.has(label), label);
      labels.add(label);
    }
  }
});

test("World expansion preserves all 362 existing room and history mappings", () => {
  const original = JSON.stringify(liveData.slice(0, 362));
  assert.equal(
    createHash("sha256").update(original).digest("hex"),
    "e011b1152ade74af80c793e6ae7def70a21b49a5ff8be7fd2b53b6d2772e94db",
  );
});

import { readFileSync } from "node:fs";

test("Every archive entry has an audit position, and two-source packs have complete coverage", () => {
  const read = (file) => readFileSync(new URL("../" + file, import.meta.url));
  const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const audit = JSON.parse(read("docs/studio-audit.json"));
  const manifest = JSON.parse(read("docs/matched-inputs.json"));
  assert.equal(digest(read("public/practice/world.js")), manifest.worldSHA256);
  assert.equal(Object.keys(audit.packs).length, archives.length);
  const reviewed = archives.filter((p) => p.secondSource);
  assert.equal(reviewed.length, 76);
  assert.equal(
    reviewed.reduce((sum, p) => sum + p.rows.length, 0),
    2229,
  );
  assert.equal(
    digest(JSON.stringify(liveData.slice(0, 454))),
    "cfa89223bba4c377245d39d91fe8d90d5c451c2a2f45b0bfc75941380af762d4",
  );
  const eventIds = new Set();
  for (const p of sourceArchives) {
    const item = audit.packs[p.id];
    assert.equal(item.rows, digest(JSON.stringify(p.rows)), p.title);
    assert.equal(new Set(item.matched).size, item.matched.length);
    assert.ok(
      item.matched.every(
        (i) => Number.isInteger(i) && i >= 0 && i < p.rows.length,
      ),
    );
    if (p.sourcePair) {
      assert.equal(item.matched.length, p.rows.length);
      assert.ok(p.sourcePair.endsWith(" + " + item.source));
    }
    if (p.secondSource) {
      assert.ok(p.sourcePair);
      assert.equal(item.source, p.secondSource);
      assert.equal(item.matched.length, p.rows.length);
      assert.ok(p.rows.length >= 10);
    }
    if (["Final score", "90-minute score"].includes(p.kind)) {
      for (const r of p.rows) {
        if (r[5]) {
          if (p.secondSource) assert.ok(!eventIds.has(r[5]));
          eventIds.add(r[5]);
        }
      }
    }
  }
});
