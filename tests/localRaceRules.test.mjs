import {test} from "node:test";
import assert from "node:assert/strict";
import {ludoTrackIndex,localLudoChoices,applyLocalLudoMove,snakesLanding} from "../src/lib/localRaceRules.ts";
const p=(tokens)=>({tokens,position:Math.max(...tokens)});
test("Ludo entry needs six, finish is capped and selectable tokens are explicit",()=>{
  assert.deepEqual(localLudoChoices([0,51,52,57],5),[1,2]);
  assert.deepEqual(localLudoChoices([0,51,52,57],6),[0,1,2]);
  const players=[p([0,0,0,0]),p([0,0,0,0])];
  const next=applyLocalLudoMove(players,0,2,6,new Set());
  assert.deepEqual(next.players[0].tokens,[0,0,1,0]);
  assert.deepEqual(players[0].tokens,[0,0,0,0]);
  assert.equal(applyLocalLudoMove(players,0,0,5,new Set()),null);
});
test("captures compare physical cells rather than player-relative progress",()=>{
  const players=[p([14,0,0,0]),p([7,0,20,0])];
  assert.equal(ludoTrackIndex(0,20),ludoTrackIndex(1,7));
  const result=applyLocalLudoMove(players,0,0,6,new Set());
  assert.equal(result.captured,1);
  assert.deepEqual(result.players[1].tokens,[0,0,20,0]);
  assert.equal(applyLocalLudoMove(players,0,0,6,new Set([20])).captured,0);
});
test("home lanes do not capture, malformed positions fail, and excess movement is discarded",()=>{
  assert.equal(ludoTrackIndex(0,52),null);
  assert.equal(ludoTrackIndex(9,1),null);
  assert.equal(applyLocalLudoMove([p([53,0,0,0]),p([0,0,0,0])],0,0,5,new Set()).landed,57);
  assert.equal(applyLocalLudoMove([p([NaN,0,0,0]),p([0,0,0,0])],0,0,6,new Set()),null);
  const result=applyLocalLudoMove([p([51,57,57,57]),p([0,0,0,0])],0,0,6,new Set());
  assert.deepEqual(result.players[0].tokens,[57,57,57,57]);
});
test("Snakes applies one landing jump, caps the finish and never moves for a wrong answer",()=>{
  assert.equal(snakesLanding(11,6,{17:7,7:28}),7);
  assert.equal(snakesLanding(8,6,{14:28}),28);
  assert.equal(snakesLanding(97,5,{}),100);
  assert.equal(snakesLanding(17,0,{17:7}),17);
  assert.throws(()=>snakesLanding(-1,6,{}));
});

test("all home-stretch positions can finish with an earned five or six",()=>{
  for(let position=52;position<57;position++)for(const move of [5,6]){
    const state=[p([position,57,57,57]),p([0,0,0,0])];
    const result=applyLocalLudoMove(state,0,0,move,new Set());
    assert.ok(result);assert.deepEqual(result.players[0].tokens,[57,57,57,57]);
  }
});
