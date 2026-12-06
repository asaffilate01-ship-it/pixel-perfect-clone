import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeTraining, TRAINING_SAMPLE_SIZE } from "../src/lib/trainingForm.ts";
const game = (id, score, slug = "football") => ({ id: String(id), score, sport: { slug, name: slug } });
test("empty history is unknown, not zero accuracy", () => {
  assert.deepEqual(summarizeTraining([]), { played: 0, accuracy: null, perfect: 0, best: null, sports: [], focus: null });
});
test("scores, perfect grids and per-sport form use completed-grid squares as denominator", () => {
  const result = summarizeTraining([game(1,9),game(2,0),game(3,6,"cricket")]);
  assert.equal(result.played,3); assert.equal(result.accuracy,56); assert.equal(result.perfect,1);
  assert.equal(result.best,9); assert.equal(result.sports[0].accuracy,50); assert.equal(result.focus,null);
});
test("focus needs at least three games, ignores perfect-only sports and uses unrounded average", () => {
  const result = summarizeTraining([game(1,3),game(2,2),game(3,4),game(4,0,"nba"),game(5,9,"cricket"),game(6,9,"cricket"),game(7,9,"cricket")]);
  assert.equal(result.focus.slug,"football");
  assert.equal(summarizeTraining([game(1,9),game(2,9),game(3,9)]).focus,null);
});
test("sample is bounded and duplicate or impossible scores cannot inflate it", () => {
  const result = summarizeTraining([game(1,9),game(1,0),game(2,10),game(3,-1),game(4,1.5),...Array.from({length:40},(_,i)=>game(i+5,3))]);
  assert.equal(result.played,TRAINING_SAMPLE_SIZE); assert.equal(result.perfect,1); assert.equal(result.accuracy,36);
});
