import { test } from "node:test";
import assert from "node:assert/strict";
import { battleAnswerKey, hasRejectedAnswer, rememberRejectedAnswer } from "../src/lib/gridBattleRetry.ts";

test("incorrect answers are remembered only on the attempted square", () => {
  const empty = {};
  const history = rememberRejectedAnswer(empty, 4, "  João Félix ");
  assert.deepEqual(empty, {});
  assert.deepEqual(history, {4:["João Félix"]});
  assert.equal(hasRejectedAnswer(history,4,"JOAO-FELIX"),true);
  assert.equal(hasRejectedAnswer(history,5,"Joao Felix"),false);
  assert.equal(hasRejectedAnswer(history,4,"Other athlete"),false);
});
test("normalisation preserves non-Latin names and does not duplicate aliases", () => {
  assert.equal(battleAnswerKey("  孙 兴慜 "),"孙兴慜");
  const history = rememberRejectedAnswer({},0,"João Félix");
  assert.equal(rememberRejectedAnswer(history,0,"JOAO FELIX"),history);
  assert.equal(rememberRejectedAnswer(history,9,"Example"),history);
  assert.equal(rememberRejectedAnswer(history,1,"!!!"),history);
});
test("new match history accepts a fresh attempt", () => {
  const history = rememberRejectedAnswer({},3,"Example Player");
  assert.equal(hasRejectedAnswer(history,3,"Example Player"),true);
  assert.equal(hasRejectedAnswer({},3,"Example Player"),false);
});
