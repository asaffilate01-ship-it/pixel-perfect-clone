import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, boardState, challengeCode, readChallenge } from "../public/practice/kit-pairs.js";

test("two players regain the correct seat and score after resuming a mismatch", () => {
  const game = { ...newGame(2), deck: [3, 7, 9, 10, 11, 23, 3, 7, 9, 10, 11, 23], moves: [0, 1] };
  assert.deepEqual(boardState(game).open, [0, 1]);
  assert.throws(() => boardState({ ...game, moves: [0, 1, 2] }));
  game.moves.push("cover", 0, 6);
  const resumed = boardState(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(resumed.points, [0, 1]);
  assert.equal(resumed.player, 1);
  assert.throws(() => boardState({ ...game, moves: [...game.moves, 0] }));
});

test("a shuffled solo deck has six playable pairs and a terminal result", () => {
  const game = newGame();
  for (const number of new Set(game.deck)) {
    game.moves.push(game.deck.indexOf(number), game.deck.lastIndexOf(number));
  }
  const result = boardState(game);
  assert.equal(result.complete, true);
  assert.deepEqual(result.points, [6, 0]);
  assert.equal(result.turns, 6);
  assert.throws(() => boardState({ ...game, deck: Array(12).fill(3) }));
});

test("a friend can reconstruct the exact completed solo board and turn target", () => {
  const game = newGame();
  assert.throws(() => challengeCode(game));
  for (const card of new Set(game.deck))
    game.moves.push(game.deck.indexOf(card), game.deck.lastIndexOf(card));
  assert.deepEqual(readChallenge(challengeCode(game)), { deck: game.deck, target: 6 });
  assert.throws(() => challengeCode({ ...game, players: 2 }));
});

test("invalid layouts, versions and impossible target scores are rejected", () => {
  for (const code of [
    "",
    "1-000000000000-6",
    "1-012345012345-5",
    "2-012345012345-7",
    "1-012345012345-Infinity",
  ]) {
    assert.equal(readChallenge(code), null);
  }
});
