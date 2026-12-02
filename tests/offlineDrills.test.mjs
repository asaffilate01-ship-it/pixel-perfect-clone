import { test } from "node:test";
import assert from "node:assert/strict";
import { drill, sports, levels, newRound, packReview, validRound } from "../public/practice/drills.js";

test("every training pack replays the same three solvable scenarios from a saved seed", () => {
  for (const sport of sports) {
    for (const seed of [0, 42, 190000, 0xffffffff]) {
      for (const index of levels.keys()) {
        const question = drill(sport, seed, index);
        assert.deepEqual(question, drill(sport, seed, index));
        const values = question.prompt.match(/\d+/g).map(Number);
        const [a, b, c] = values;
        const expected = {
          cricket: [a * 4, a * 4 + b * 6, a - b - c * 6],
          basketball: [a * 3, a * 2 + b, b - a - c * 3 - 1],
          darts: [a * 2, 3 * a + b + 2 * c, (a - 60) / 2],
        };
        assert.equal(question.answer, expected[sport][index]);
        assert.ok(
          Number.isInteger(question.answer) && question.answer >= 0 && question.answer <= 999,
        );
      }
    }
  }
});

test("rounds can resume before and after feedback, including completed packs", () => {
  const round = newRound();
  assert.ok(validRound(round));
  for (let i = 0; i < 3; i++) {
    round.answers.push(0);
    assert.ok(validRound(round));
    round.reviewed++;
    assert.ok(validRound(round));
  }
  for (const patch of [
    { reviewed: 4 },
    { reviewed: 1 },
    { seed: -1 },
    { answers: [NaN, 0, 0] },
    { answers: [1, 2, 3, 4] },
  ]) {
    assert.equal(validRound({ ...round, ...patch }), false);
  }
  assert.equal(validRound(null), false);
});

test("review preserves the original score across legacy saves and successful retries", () => {
  for (const sport of sports) {
    const seed = 42;
    const answers = [drill(sport, seed, 0).answer, 999, 999];
    const round = { seed, answers, reviewed: 3 };
    const statuses = () => packReview(sport, round).map(row => row.status);
    assert.deepEqual(statuses(), ["Correct first time", "To practise", "To practise"]);
    round.recovered = [1];
    assert.deepEqual(statuses(), ["Correct first time", "Correct on retry", "To practise"]);
    round.recovered = "invalid";
    assert.deepEqual(statuses(), ["Correct first time", "To practise", "To practise"]);
    assert.deepEqual(packReview(sport, { ...round, reviewed: 2 }), []);
    assert.deepEqual(round.answers, [drill(sport, seed, 0).answer, 999, 999]);
  }
});
