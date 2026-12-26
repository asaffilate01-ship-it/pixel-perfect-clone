import test from "node:test";
import assert from "node:assert/strict";
import { competitions } from "../public/practice/honours.js";
import { route } from "../public/practice/circuit-engine.js";
import { bank } from "../src/lib/circuitBank.ts";
import {
  newDuel,
  step,
  project,
  rewards,
  judge,
} from "../src/lib/circuitDuel.ts";
import { open, seal } from "../src/lib/circuitStore.server.ts";
process.env.FANZENO_CIRCUIT_SECRET = crypto.randomUUID();
const joined = (game = "final", guest = "p2") =>
  step(newDuel("p1", game, 0), guest, { op: "join" }, 1);
test("all live champions match the 425 historical results", () => {
  assert.deepEqual(
    bank,
    competitions.map(({ sport, title, period, wins }) => ({
      sport,
      title,
      period,
      wins,
    })),
  );
});
function play(g, guest = "p2") {
  let r = joined(g, guest);
  for (let turn = 1; turn <= 3; turn++) {
    const q = r.q,
      pick =
        g === "oche"
          ? { answer: judge(q, "final", null).solution, darts: route(q.target) }
          : q.choices.find((x) => judge(q, g, x).points === 100);
    const cmd = { op: "answer", turn, pick };
    const prior = r;
    r = step(r, "p1", cmd, turn * 10);
    assert.equal(project(r, guest, 10).theirs, 100 * (turn - 1));
    assert.equal(project(r, guest, 10).rivalLocked, true);
    assert.deepEqual(step(r, "p1", { ...cmd, pick: null }, turn * 10 + 1), r);
    assert.equal(r.version, prior.version + 1);
    r = step(r, guest, cmd, turn * 10 + 2);
    assert.deepEqual(step(r, guest, cmd, turn * 10 + 3), r);
  }
  return r;
}
for (const game of ["final", "rare", "oche"])
  test(game + " dual submission, stale replay and account awards", () => {
    const r = play(game);
    assert.equal(r.stage, "complete");
    assert.equal(project(r, "p2", 40).mine, 300);
    assert.deepEqual(
      rewards(
        [r, r, { ...play(game), finished: r.finished + 10 }],
        "p2",
        50,
        r.code,
      ),
      {
        xp: 30,
        rank: 1,
        today: 1,
        wins: 0,
        count: 1,
        earned: 30,
        gain: 1,
      },
    );
    assert.equal(rewards([r], "outsider", 40).xp, 0);
  });
test("room binding, participant isolation, opaque answers, expiry and award caps", () => {
  const r = joined();
  const row = seal(r);
  assert.deepEqual(open(row), r);
  assert.equal(open({ ...row, version: 999 }), null);
  assert.equal(open({ ...row, host_id: "other" }), null);
  assert.equal(
    open({ ...row, settings: { ...row.settings, rival: "other" } }),
    null,
  );
  assert.equal(open({ ...row, settings: { snapshot: "junk" } }), null);
  assert.throws(() => step(r, "p3", { op: "join" }, 10));
  assert.throws(() => project(r, "p3", 20));
  assert.throws(() =>
    step(r, "p1", { op: "answer", turn: 1, pick: "invented" }, 30),
  );
  assert.equal(step(r, "p1", { op: "read" }, 190000).stage, "expired");
  assert.equal(
    step(r, "p1", { op: "answer", turn: 1, pick: r.q.choices[0] }, 62000)
      .history[0].points[0],
    0,
  );
  assert.equal(
    rewards(
      Array.from({ length: 7 }, (_, i) => play("final", "rival" + i)),
      "p1",
      60,
    ).count,
    5,
  );
  const done = play("final");
  done.history[0].points[1] = 0;
  assert.equal(rewards([done], "p1", 60).rank, 3);
  done.attempts[0] = 2;
  assert.equal(rewards([done], "p1", 60).xp, 0);
});
test("illegal darts cannot earn credit", () => {
  const q = { label: "80", choices: [], target: 80 };
  for (const p of [
    [380],
    [320, 210, 110],
    [40, 40],
    [-1],
    [101, 101, 101, 220],
  ])
    assert.throws(() => judge(q, "oche", p));
  assert.equal(judge(q, "oche", [320, 210]).points, 100);
  assert.equal(judge(q, "oche", [320, 120]).points, 0);
});
test("new darts rooms require the quiz, old rooms keep their checkout rules", () => {
  const q = joined("oche").q;
  const answer = judge(q, "final", null).solution;
  const darts = route(q.target);
  assert.throws(() => judge(q, "oche", darts));
  assert.equal(judge(q, "oche", { answer, darts }).points, 100);
  assert.equal(judge(q, "oche", { answer, darts: [101, 101, 101] }).points, 50);
  assert.equal(
    judge(q, "oche", { answer: q.choices.find((n) => n !== answer), darts })
      .points,
    0,
  );
  assert.equal(judge(q, "oche", null).points, 0);
  const old = newDuel("p1", "oche", 0);
  delete old.quizDarts;
  const prior = step(old, "p2", { op: "join" }, 1);
  assert.equal(judge(prior.q, "oche", route(prior.q.target)).points, 100);
});
