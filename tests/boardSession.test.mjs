import {test} from "node:test";
import assert from "node:assert/strict";
import {
 QUESTION_BOARD_MODES, BOARD_TURN_LIMIT, createBoardRun, boardStamp, applyBoardEvent,
 validBoardChoice, replayBoardRun, boardHasLine, boardSaveKey, encodeBoardSave, decodeBoardSave, boardResumeSummary,
} from "../src/lib/boardSession.ts";
import {LOCAL_SAVE_MAX_BYTES,LOCAL_SAVE_TTL_MS} from "../src/lib/localTacticalSeries.ts";
import {recommendDart} from "../src/lib/boardPlaySafety.ts";

const id="10000000-0000-4000-8000-000000000001";
const sportId="20000000-0000-4000-8000-000000000001";
const choice=(target,correct=true,dart=null,difficulty=2)=>({target,sportId,difficulty,dart,correct});
const start=mode=>createBoardRun(id,mode);
const step=(run,event)=>applyBoardEvent(run,boardStamp(run),event);
const play=(mode,events)=>events.reduce(step,start(mode));

test("territory claims exactly nineteen available zones and either side can win",()=>{
 const run=play("territory",Array.from({length:10},(_,i)=>choice(i)));
 assert.equal(run.status,"won");assert.equal(run.mine.length,10);
 assert.equal(step(run,choice(10)),run);
 const rival=play("territory",Array.from({length:10},(_,i)=>choice(i,false)));
 assert.equal(rival.status,"lost");assert.equal(rival.rival.length,10);
 assert.equal(rival.misses,10);
 const first=step(start("territory"),choice(0,false));
 assert.equal(step(first,choice(0)),first);
 assert.equal(step(first,choice(19)),first);
});

test("bingo recognizes every row, column and diagonal; missed squares remain available",()=>{
 const lines=[[0,1,2,3],[4,5,6,7],[8,9,10,11],[12,13,14,15],[0,4,8,12],[1,5,9,13],[2,6,10,14],[3,7,11,15],[0,5,10,15],[3,6,9,12]];
 for(const line of lines){
  assert.equal(boardHasLine(line),true);assert.equal(boardHasLine(line.slice(0,3)),false);
  const run=play("bingo",[choice(line[0],false),...line.map(i=>choice(i))]);
  assert.equal(run.status,"won");assert.equal(run.misses,1);assert.deepEqual(run.mine,line);
 }
 const run=step(start("bingo"),choice(0));assert.equal(step(run,choice(0)),run);
 assert.equal(step(run,choice(16)),run);
});

test("draft earns five unique athletes and misses can be retried, never signed twice",()=>{
 const run=play("draft",[choice(0,false),choice(0),choice(1),choice(2),choice(3),choice(4)]);
 assert.equal(run.status,"won");assert.deepEqual(run.squad,[0,1,2,3,4]);
 const first=step(start("draft"),choice(2));assert.equal(step(first,choice(2)),first);
 assert.equal(step(first,choice(5)),first);
});

test("tower and stat cards preserve their separate win targets and lives",()=>{
 for(const [mode,win,lives,key] of [["tower",8,3,"towerLevel"],["cards",10,2,"cardWins"]]){
  const lost=play(mode,Array.from({length:lives},(_,i)=>choice(i,false)));
  assert.equal(lost.status,"lost");assert.equal(lost.lives,0);
  const won=play(mode,Array.from({length:win},(_,i)=>choice(i)));
  assert.equal(won.status,"won");assert.equal(won[key],win);assert.equal(won.lives,lives);
  const first=step(start(mode),choice(0));
  assert.equal(step(first,choice(0)),first);assert.equal(step(first,choice(2)),first);
 }
});

test("501 keeps visit totals, bust rollback, legal checkout and missed dart semantics",()=>{
 let run=start("501");
 assert.equal(step(run,choice(0,true,"checkout",1)),run);
 run=step(run,choice(3,true,"score",4));
 assert.deepEqual(run.visit,{remaining:441,visitStart:501,visitQuestion:1,visitScore:60});
 run=step(run,choice(2,false,"score",3));
 assert.deepEqual(run.visit,{remaining:441,visitStart:501,visitQuestion:2,visitScore:60});
 run=step(run,choice(1,true,"score",2));
 assert.deepEqual(run.visit,{remaining:401,visitStart:401,visitQuestion:0,visitScore:0});
 while(run.visit.remaining>50){
  const dart=recommendDart(run.visit.remaining);
  if(dart.kind==="checkout")break;
  const index=dart.kind==="setup"?0:[25,40,50,60].indexOf(dart.value);
  run=step(run,choice(index,true,dart.kind,index+1));
 }
 assert.equal(run.status,"playing");
 const before=run.visit;
 if(before.remaining<=60){const bust=step(run,choice(3,true,"score",4));assert.equal(bust.visit.remaining,before.visitStart);assert.match(bust.feedback,/Bust/);}
 while(run.status==="playing"){
  const dart=recommendDart(run.visit.remaining);
  const index=dart.kind==="score"?[25,40,50,60].indexOf(dart.value):0;
  run=step(run,choice(index,true,dart.kind,index+1));
 }
 assert.equal(run.status,"won");assert.equal(run.visit.remaining,0);
 assert.deepEqual(replayBoardRun(run.snapshot,"501"),run);
});

test("stale stamps, other session IDs, invalid sport, difficulty and cross-mode darts are rejected",()=>{
 const initial=start("bingo"),stamp=boardStamp(initial),next=step(initial,choice(0));
 assert.equal(applyBoardEvent(next,stamp,choice(1)),next);
 assert.equal(applyBoardEvent(initial,{id:"else",step:0},choice(0)),initial);
 for(const event of [choice(-1),choice(1.5),choice(0,true,"score",1),{...choice(0),sportId:"bad"},{...choice(0),difficulty:5},{...choice(0),correct:1}]){
  assert.equal(step(initial,event),initial);
 }
 const dart=start("501");assert.equal(step(dart,choice(3,true,"score",1)),dart);
});

test("all six modes round-trip completed moves without storing an answer, pending question, or derived result",()=>{
 const now=10_000_000;
 for(const mode of QUESTION_BOARD_MODES){
  const run=step(start(mode),choice(0,true,mode==="501"?"score":null,mode==="501"?1:2));
  const raw=encodeBoardSave(run.snapshot,now);
  assert.deepEqual(decodeBoardSave(raw,mode,now),{session:run,savedAt:now});
  assert.equal("feedback" in JSON.parse(raw).snapshot,false);
  assert.deepEqual(Object.keys(JSON.parse(raw).snapshot.events[0]).sort(),["correct","dart","difficulty","sportId","target"]);
  assert.ok(boardResumeSummary(run).length>0);
  for(const other of QUESTION_BOARD_MODES.filter(x=>x!==mode))assert.equal(decodeBoardSave(raw,other,now),null);
  assert.equal(decodeBoardSave(raw,mode,now+LOCAL_SAVE_TTL_MS),null);
  assert.equal(decodeBoardSave(encodeBoardSave(run.snapshot,now+300001),mode,now),null);
 }
 assert.notEqual(boardSaveKey(undefined,"bingo"),boardSaveKey("guest","bingo"));
 assert.notEqual(boardSaveKey("a","bingo"),boardSaveKey("a","draft"));
 assert.notEqual(boardSaveKey("a","bingo"),boardSaveKey("b","bingo"));
});

test("replay fails closed on tampered envelopes, impossible histories and post-terminal events",()=>{
 const run=play("bingo",[choice(0),choice(1)]);
 for(const invalid of [
  {...run.snapshot,score:900},{...run.snapshot,version:2},{...run.snapshot,mode:"draft"},
  {...run.snapshot,events:[choice(0),choice(0)]},
  {...run.snapshot,events:[{...choice(0),answer:"secret"}]},
  {...run.snapshot,events:[choice(0),choice(1),choice(2),choice(3),choice(4)]},
  {...run.snapshot,events:[{...choice(0),difficulty:"2"}]},
 ])assert.equal(replayBoardRun(invalid,"bingo"),null);
 assert.equal(decodeBoardSave("x".repeat(LOCAL_SAVE_MAX_BYTES+1),"bingo",0),null);
 assert.equal(decodeBoardSave(JSON.stringify({savedAt:0,snapshot:run.snapshot,points:100}),"bingo",0),null);
});

test("1,000 unanswered-correctness events are bounded neutrally, persist within the byte cap and cannot extend terminal runs",()=>{
 let run=start("bingo");
 for(let i=0;i<BOARD_TURN_LIMIT;i++)run=step(run,choice(0,false));
 assert.equal(run.status,"limit");assert.equal(run.misses,BOARD_TURN_LIMIT);
 assert.equal(boardResumeSummary(run),"Practice limit reached");
 const raw=encodeBoardSave(run.snapshot,0);assert.ok(raw.length<LOCAL_SAVE_MAX_BYTES);
 assert.deepEqual(decodeBoardSave(raw,"bingo",0).session,run);
 assert.equal(step(run,choice(0)),run);
 assert.equal(replayBoardRun({...run.snapshot,events:[...run.snapshot.events,choice(1)]},"bingo"),null);
});
