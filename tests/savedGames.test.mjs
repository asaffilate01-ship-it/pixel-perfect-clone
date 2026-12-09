import {test} from "node:test";
import assert from "node:assert/strict";
import {savedGameKey,parseSavedGames,toggleSavedGame,MAX_SAVED_GAMES} from "../src/lib/savedGames.ts";
test("local favourite storage is scoped to an account or guest",()=>{
  assert.notEqual(savedGameKey(undefined),savedGameKey("guest"));
  assert.notEqual(savedGameKey("user-a"),savedGameKey("user-b"));
});
test("malformed or excessive saved games are handled safely",()=>{
  assert.deepEqual(parseSavedGames("oops"),[]);
  assert.deepEqual(parseSavedGames('["connect-four","../admin","connect-four",null,3,"quiz-ludo"]'),["connect-four","quiz-ludo"]);
  assert.equal(parseSavedGames(JSON.stringify(Array.from({length:100},(_,i)=>"game-"+i))).length,MAX_SAVED_GAMES);
});
test("toggling saves or removes without mutating the source",()=>{
  const original=["quiz-ludo"];
  assert.deepEqual(toggleSavedGame(original,"connect-four"),["connect-four","quiz-ludo"]);
  assert.deepEqual(toggleSavedGame(original,"quiz-ludo"),[]);
  assert.deepEqual(toggleSavedGame(original,"../admin"),original);
  assert.deepEqual(original,["quiz-ludo"]);
});
