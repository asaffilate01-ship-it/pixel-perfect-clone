import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createLocalMastermind,mastermindStamp,mastermindSeat,mastermindPhase,mastermindSport,mastermindRemaining,startMastermindTurn,answerMastermind,endMastermindTurn,expireMastermind,replayLocalMastermind,mastermindStandings,mastermindSaveKey,encodeMastermindSave,decodeMastermindSave,MASTERMIND_ROUND_MS,MASTERMIND_ANSWER_LIMIT} from "../src/lib/localMastermind.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES} from "../src/lib/localTacticalSeries.ts";
const id="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",football="00000000-0000-4000-8000-000000000003",cricket="00000000-0000-4000-8000-000000000004",nba="00000000-0000-4000-8000-000000000005";
const now=Date.parse("2026-12-14T21:35:00Z");
const seats=n=>Array.from({length:n},(_,i)=>({name:"Player "+(i+1),avatar:"captain",sportId:i%2?cricket:football}));
const make=(n=2)=>createLocalMastermind(id,seats(n),[nba,cricket,football]);
const start=(s,at=now)=>startMastermindTurn(s,mastermindStamp(s),at);
const answer=(s,outcome,at=now+100)=>answerMastermind(s,mastermindStamp(s),outcome,at);
const end=(s,at=now+1000)=>endMastermindTurn(s,mastermindStamp(s),at);
test("all two-to-four-player matches have exactly two deliberate turns per player",()=>{
 for(const n of [2,3,4]){
  let s=make(n);
  for(let turn=0;turn<2*n;turn++){
   assert.equal(mastermindSeat(s),turn%n);assert.equal(mastermindPhase(s),turn<n?1:2);
   assert.equal(s.deadline,null);assert.equal(mastermindRemaining(s,now),180);
   assert.equal(answer(s,"correct"),s);
   const at=now+turn*200000;
   s=start(s,at);assert.equal(s.deadline,at+MASTERMIND_ROUND_MS);
   s=answer(s,"correct",at+500);s=end(s,at+1000);
  }
  assert.equal(s.finished,true);assert.equal(s.deadline,null);assert.equal(mastermindRemaining(s,now),0);
  assert.ok(s.players.every(p=>p.points===200&&p.correct===2&&p.passes===0));
  assert.equal(start(s,now+2000000),s);assert.deepEqual(replayLocalMastermind(s.snapshot),s);
 }
 assert.equal(make(1),null);assert.equal(make(5),null);
});
test("exact session/event stamps reject repeated or stale answer, start and end actions",()=>{
 const s=make(),stamp=mastermindStamp(s),running=start(s);
 assert.equal(startMastermindTurn(running,stamp,now),running);
 const token=mastermindStamp(running),correct=answer(running,"correct");
 assert.equal(correct.players[0].points,100);assert.equal(correct.question,2);
 assert.equal(answerMastermind(correct,token,"correct",now+100),correct);
 assert.equal(answerMastermind(correct,{id:other,step:mastermindStamp(correct).step},"correct",now+200),correct);
 assert.equal(answerMastermind(correct,mastermindStamp(correct),"correct",now+99),correct);
 const old=mastermindStamp(correct),ready=end(correct);
 assert.equal(endMastermindTurn(ready,old,now+1000),ready);
 const next=start(ready,now+1001);assert.equal(endMastermindTurn(next,old,now+1002),next);
});
test("refresh and expiry preserve the absolute deadline and never start another seat automatically",()=>{
 const running=answer(start(make()),"correct",now+1000);
 const save=encodeMastermindSave(running.snapshot,now+2000);
 const restored=decodeMastermindSave(save,now+100000).session;
 assert.deepEqual(restored,running);assert.equal(mastermindRemaining(restored,now+100000),80);
 assert.equal(mastermindRemaining(restored,now+MASTERMIND_ROUND_MS-1),1);
 assert.equal(mastermindRemaining(restored,now+MASTERMIND_ROUND_MS),0);
 assert.equal(answer(restored,"correct",now+MASTERMIND_ROUND_MS),restored);
 const resumed=expireMastermind(restored,now+300000);
 assert.equal(resumed.turn,1);assert.equal(resumed.deadline,null);assert.equal(resumed.players[0].points,100);
 assert.equal(expireMastermind(resumed,now+500000),resumed);
 assert.equal(mastermindRemaining(resumed,now+500000),180);
 assert.deepEqual(replayLocalMastermind(resumed.snapshot),resumed);
});
test("mixed-sport round has a stable saved order and correct, wrong, pass scoring",()=>{
 let s=make();
 assert.equal(mastermindSport(s),football);
 s=start(s);s=answer(s,"wrong",now+10);s=answer(s,"pass",now+20);s=answer(s,"correct",now+30);
 assert.deepEqual([s.players[0].points,s.players[0].passes,s.players[0].correct],[100,1,1]);
 s=end(s);s=start(s,now+2000);assert.equal(mastermindSport(s),cricket);
 s=end(s,now+3000);assert.equal(mastermindPhase(s),2);
 s=start(s,now+4000);
 for(const sport of [football,cricket,nba,football]){
  assert.equal(mastermindSport(s),sport);s=answer(s,"wrong",now+4100);
 }
 assert.equal(mastermindSport(replayLocalMastermind(s.snapshot)),mastermindSport(s));
});
test("answer cap bounds a timed turn and waits for the next ready screen",()=>{
 let s=start(make());
 for(let i=0;i<MASTERMIND_ANSWER_LIMIT;i++)s=answer(s,"correct");
 assert.equal(s.players[0].points,MASTERMIND_ANSWER_LIMIT*100);
 assert.equal(s.turn,1);assert.equal(s.question,1);assert.equal(s.deadline,null);
 assert.equal(answer(s,"correct"),s);assert.deepEqual(replayLocalMastermind(s.snapshot),s);
});
test("checkpoint rejects impossible or tampered events and invalid roster fields",()=>{
 const base=make().snapshot;
 for(const bad of [
  {...base,version:2},{...base,points:1000},{...base,seats:[{...seats(2)[0],name:"X\nY"},seats(2)[1]]},
  {...base,sports:[nba,nba]},{...base,sports:[nba]},{...base,sports:[]},
  {...base,events:[{kind:"answer",outcome:"correct",at:now}]},
  {...base,events:[{kind:"start",at:now},{kind:"start",at:now+1}]},
  {...base,events:[{kind:"start",at:now},{kind:"answer",outcome:"correct",at:now+MASTERMIND_ROUND_MS}]},
  {...base,events:[{kind:"start",at:now},{kind:"answer",outcome:"wrong",at:now-1}]},
  {...base,events:[{kind:"start",at:now},{kind:"answer",outcome:"pass",at:now+1,text:"not saved"}]},
  {...base,events:[{kind:"start",at:now},{kind:"end",at:now},{kind:"end",at:now+1}]}
 ])assert.equal(replayLocalMastermind(bad),null);
 const raw=encodeMastermindSave(start(make()).snapshot,now);
 assert.equal(decodeMastermindSave(raw,now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeMastermindSave(raw,now-300001),null);
 assert.equal(decodeMastermindSave("x".repeat(LOCAL_SAVE_MAX_BYTES+1),now),null);
 assert.equal(decodeMastermindSave(encodeMastermindSave(start(make()).snapshot,now-1),now),null);
 assert.equal(new Set([mastermindSaveKey(undefined),mastermindSaveKey("a"),mastermindSaveKey("b")]).size,3);
});
test("standings use shared ranks, fewer passes then correct answers; never invent a winner for a tie",()=>{
 const rows=mastermindStandings([{name:"A",points:300,passes:1,correct:3},{name:"B",points:300,passes:0,correct:3},{name:"C",points:300,passes:0,correct:3},{name:"D",points:200,passes:0,correct:2}]);
 assert.deepEqual(rows.map(p=>[p.name,p.rank]),[["B",1],["C",1],["A",3],["D",4]]);
 assert.equal(mastermindStandings([]).length,0);
 assert.deepEqual(mastermindStandings([{points:100,passes:0,correct:1},{points:100,passes:0,correct:2}]).map(p=>p.seat),[1,0]);
});
test("route requires deliberate local handover and keeps local persistence disabled for online rooms",()=>{
 const route=readFileSync(new URL("../src/routes/arcade_.mastermind.tsx",import.meta.url),"utf8");
 assert.ok(route.includes("onClick={startTurn}"));
 assert.ok(route.includes("startMastermindTurn(s,localStamp,now)"));
 assert.ok(route.includes("expireMastermind(saved,now)"));
 assert.ok(route.includes("checkpointCodec,!online&&!authLoading&&!entLoading&&!entError&&pro"));
 assert.ok(route.includes('leaders.length>1?"Shared first place"'));
});
