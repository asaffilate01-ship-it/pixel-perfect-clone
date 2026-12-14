import {test} from "node:test";
import assert from "node:assert/strict";
import {createLocalRace,raceStamp,answerRace,chooseRaceToken,replayLocalRace,confirmedRaceWinner,encodeRaceSave,decodeRaceSave,localRaceSaveKey,LOCAL_RACE_TURN_LIMIT,RACE_COLORS} from "../src/lib/localRaceSession.ts";
import {LOCAL_SAVE_TTL_MS} from "../src/lib/localTacticalSeries.ts";
const id="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",sport="00000000-0000-4000-8000-000000000003";
const now=Date.parse("2026-12-14T15:11:00Z");
const seats=n=>Array.from({length:n},(_,i)=>({name:"Player "+(i+1),avatar:"captain",sportId:sport,tokenStyle:"pawn",tokenColor:RACE_COLORS[i]}));
const make=(mode="ludo",n=2)=>createLocalRace(id,mode,seats(n));
const answer=(s,move)=>answerRace(s,raceStamp(s),move);
const token=(s,index)=>chooseRaceToken(s,raceStamp(s),index);
test("two, three and four players rotate only after a completed local action",()=>{
 for(const n of [2,3,4]){
  let s=make("snakes",n);
  for(let i=0;i<n*2;i++){
   assert.equal(s.turn,i%n);
   const stamp=raceStamp(s),next=answerRace(s,stamp,0);
   assert.equal(answerRace(next,stamp,6),next);
   s=next;
  }
  assert.equal(s.turn,0);assert.deepEqual(replayLocalRace(s.snapshot),s);
 }
 assert.equal(createLocalRace(id,"snakes",seats(1)),null);
 assert.equal(createLocalRace(id,"snakes",seats(5)),null);
});
test("earned Ludo token choices are saved and cannot be spent twice",()=>{
 const s=make(),initialStamp=raceStamp(s),earned=answer(s,6);
 assert.equal(earned.pendingMove,6);assert.equal(earned.turnNumber,1);
 assert.equal(answerRace(earned,initialStamp,6),earned);
 assert.equal(answer(earned,6),earned);
 const saved=decodeRaceSave(encodeRaceSave(earned,now),"ludo",now);
 assert.deepEqual(saved.session,earned);
 const stamp=raceStamp(saved.session);
 assert.equal(chooseRaceToken(saved.session,stamp,9),saved.session);
 const moved=chooseRaceToken(saved.session,stamp,2);
 assert.deepEqual(moved.players[0].tokens,[0,0,1,0]);
 assert.equal(moved.turn,0);assert.equal(moved.turnNumber,2);
 assert.equal(chooseRaceToken(moved,stamp,2),moved);
 assert.deepEqual(replayLocalRace(moved.snapshot),moved);
 assert.equal(answerRace(moved,{id:other,step:raceStamp(moved).step},0),moved);
});
test("Ludo five cannot enter a yard token; legal six grants an extra turn and five passes it",()=>{
 let s=answer(make(),5);
 assert.equal(s.pendingMove,null);assert.equal(s.turn,1);
 s=token(answer(s,6),0);
 assert.equal(s.players[1].tokens[0],1);assert.equal(s.turn,1);
 s=answer(s,5);
 assert.equal(token(s,1),s);
 s=token(s,0);assert.equal(s.players[1].tokens[0],6);assert.equal(s.turn,0);
});
test("Ludo captures and all-four-token finish are replayed using existing geometry",()=>{
 let s=make();
 s=token(answer(s,6),0);s=token(answer(s,6),0);s=token(answer(s,6),0);s=answer(s,0);
 s=token(answer(s,6),0);s=token(answer(s,5),0);
 assert.equal(s.players[1].tokens[0],6);assert.equal(s.turn,0);
 s=token(answer(s,6),0);
 assert.equal(s.players[0].tokens[0],19);assert.equal(s.players[1].tokens[0],0);
 assert.deepEqual(replayLocalRace(s.snapshot),s);
 let winner=make("ludo",4);
 for(let i=0;i<4;i++){
  while(winner.players[0].tokens[i]<57)winner=token(answer(winner,6),i);
 }
 assert.equal(winner.finished,true);assert.equal(winner.winner,0);
 assert.deepEqual(winner.players[0].tokens,[57,57,57,57]);
 assert.equal(answer(winner,0),winner);
 assert.deepEqual(replayLocalRace(winner.snapshot),winner);
});
test("Snakes board applies jumps and terminal turns without replay drift",()=>{
 let s=make("snakes");
 s=answer(s,6);assert.equal(s.players[0].position,6);assert.equal(s.turn,0);
 s=answer(s,6);assert.equal(s.players[0].position,12);
 s=answer(s,5);assert.equal(s.players[0].position,7);assert.equal(s.turn,1);
 for(let i=0;i<LOCAL_RACE_TURN_LIMIT&&!s.finished;i++)s=answer(s,6);
 assert.equal(s.finished,true);assert.ok(s.winner!==null||s.turnNumber===LOCAL_RACE_TURN_LIMIT+1);
 assert.deepEqual(replayLocalRace(s.snapshot),s);
});
test("bounded no-progress races draw and terminal logs cannot be extended",()=>{
 let s=make("snakes",4);
 for(let i=0;i<LOCAL_RACE_TURN_LIMIT;i++)s=answer(s,0);
 assert.equal(s.finished,true);assert.equal(s.winner,null);
 assert.equal(s.turnNumber,LOCAL_RACE_TURN_LIMIT+1);
 assert.deepEqual(replayLocalRace(s.snapshot),s);
 assert.equal(replayLocalRace({...s.snapshot,events:[...s.snapshot.events,{kind:"answer",move:0}]}),null);
});
test("malformed saved actions, seat fields, expired and cross-mode saves fail closed",()=>{
 const s=make(),base=s.snapshot;
 for(const bad of [{...base,version:2},{...base,winner:0},{...base,seats:[...seats(2),{...seats(2)[0],sportId:"fake"}]},
 {...base,seats:seats(2).map(x=>({...x,tokenColor:"url(bad)"}))},{...base,events:[{kind:"token",index:0}]},
 {...base,events:[{kind:"answer",move:6},{kind:"answer",move:6}]},
 {...base,events:[{kind:"answer",move:2}]},{...base,events:[{kind:"answer",move:6},{kind:"token",index:4}]},
 {...base,events:[{kind:"answer",move:6,answer:"not stored"}]}])assert.equal(replayLocalRace(bad),null);
 const raw=encodeRaceSave(s,now);
 assert.equal(decodeRaceSave(raw,"snakes",now),null);
 assert.equal(decodeRaceSave(raw,"ludo",now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeRaceSave(raw,"ludo",now-300001),null);
 assert.equal(decodeRaceSave("not json","ludo",now),null);
 assert.equal(new Set([localRaceSaveKey(undefined,"ludo"),localRaceSaveKey("a","ludo"),localRaceSaveKey("b","ludo"),localRaceSaveKey("a","snakes")]).size,4);
});

test("online finished race projection requires exactly one legal winner",()=>{
 assert.equal(confirmedRaceWinner("ludo",[{position:57},{position:56}]),0);
 assert.equal(confirmedRaceWinner("snakes",[{position:99},{position:100},{position:4}]),1);
 for(const positions of [[],[100],[100,100],[90,99],[101,0],[100,-1],[100,1.5],[NaN,100]])assert.equal(confirmedRaceWinner("snakes",positions.map(position=>({position}))),null);
});
