import {test} from "node:test";
import assert from "node:assert/strict";
import {createLocalSeries,localTurnStamp,selectLocalSeries,answerLocalSeries,passLocalSeries,rematchLocalSeries,replayLocalSeries,localSaveKey,encodeLocalSave,decodeLocalSave,updateLocalSave,LOCAL_SAVE_TTL_MS,LOCAL_SERIES_MAX_ROUNDS,LOCAL_SAVE_MAX_BYTES} from "../src/lib/localTacticalSeries.ts";
const id="00000000-0000-4000-8000-000000000001",sport="00000000-0000-4000-8000-000000000002",now=Date.parse("2026-12-14T12:50:00Z");
const make=(mode="tic-tac-toe")=>createLocalSeries(id,mode,sport,["Alpha","Bravo"]);
const move=(s,target,correct=true)=>{const stamp=localTurnStamp(s);return answerLocalSeries(selectLocalSeries(s,stamp,target),stamp,target,correct);};
const win=s=>[0,3,1,4,2].reduce((state,target)=>move(state,target),s);

test("local series derives a winning board and result exactly once, alternating rematch starter",()=>{
 let s=win(make());
 assert.equal(s.game.finished,true);assert.equal(s.game.winner,"me");assert.deepEqual(s.series,{first:1,second:0,draws:0});
 assert.deepEqual(replayLocalSeries(s.snapshot),s);
 const old=localTurnStamp(s);
 const rematch=rematchLocalSeries(s,old);
 assert.equal(rematch.game.roundKey,2);assert.equal(rematch.game.seat,"them");
 assert.equal(rematchLocalSeries(rematch,old),rematch);
 s=win(rematch);
 assert.equal(s.game.winner,"them");assert.deepEqual(s.series,{first:1,second:1,draws:0});
 assert.deepEqual(replayLocalSeries(s.snapshot),s);
});
test("pass, selection and answer use exact round and turn stamps",()=>{
 const s=make(),stamp=localTurnStamp(s),passed=passLocalSeries(s,stamp);
 assert.equal(passed.game.turn,2);assert.equal(passLocalSeries(passed,stamp),passed);
 assert.equal(selectLocalSeries(passed,stamp,4),passed);
 const nextStamp=localTurnStamp(passed),chosen=selectLocalSeries(passed,nextStamp,4);
 assert.equal(selectLocalSeries(chosen,nextStamp,1),chosen);
 assert.equal(answerLocalSeries(chosen,nextStamp,1,true),chosen);
 const answered=answerLocalSeries(chosen,nextStamp,4,true);
 assert.equal(answered.game.board[4],"them");
 assert.equal(answerLocalSeries(answered,nextStamp,4,true),answered);
 assert.equal(answerLocalSeries(chosen,{...nextStamp,id:sport},4,true),chosen);
});
test("checkpoint contains completed moves only and restores selected question as unselected",()=>{
 let s=move(make("connect-four"),3);
 const chosen=selectLocalSeries(s,localTurnStamp(s),2);
 const raw=encodeLocalSave(chosen,now);
 assert.equal(raw.includes('"target":2'),false);
 const restored=decodeLocalSave(raw,"connect-four",now);
 assert.ok(restored);assert.deepEqual(restored.session,s);assert.equal(restored.session.game.target,null);
 assert.equal(decodeLocalSave(raw,"tic-tac-toe",now),null);
 assert.equal(decodeLocalSave(raw,"connect-four",now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeLocalSave(raw,"connect-four",now-300001),null);
 assert.equal(decodeLocalSave("x".repeat(LOCAL_SAVE_MAX_BYTES+1),"connect-four",now),null);
});
test("corrupt or impossible histories fail closed",()=>{
 const base=make().snapshot;
 for(const bad of [
  {...base,version:2},{...base,winner:"me"},{...base,names:["A","B\n"]},{...base,id:"bad"},
  {...base,rounds:[]},{...base,rounds:[[],[]]},{...base,rounds:[[{kind:"answer",target:8,correct:"true"}]]},
  {...base,rounds:[[{kind:"answer",target:0,correct:true},{kind:"answer",target:0,correct:true}]]},
  {...base,rounds:[[...win(make()).snapshot.rounds[0],{kind:"pass"}]]},
  {...base,rounds:[Array.from({length:121},()=>({kind:"pass"}))]},
  {...base,mode:"connect-four",rounds:[[{kind:"answer",target:7,correct:true}]]}
 ])assert.equal(replayLocalSeries(bad),null);
});
test("pass-limited draws and series bound survive checkpoint replay",()=>{
 let s=make();
 for(let round=1;round<=LOCAL_SERIES_MAX_ROUNDS;round++){
  for(let turn=0;turn<120;turn++)s=passLocalSeries(s,localTurnStamp(s));
  assert.equal(s.game.finished,true);assert.equal(s.game.winner,null);
  if(round<LOCAL_SERIES_MAX_ROUNDS)s=rematchLocalSeries(s,localTurnStamp(s));
 }
 assert.equal(s.series.draws,LOCAL_SERIES_MAX_ROUNDS);
 assert.equal(rematchLocalSeries(s,localTurnStamp(s)),s);
 const raw=encodeLocalSave(s,now);assert.ok(raw.length<=LOCAL_SAVE_MAX_BYTES);assert.deepEqual(decodeLocalSave(raw,"tic-tac-toe",now).session,s);
});
test("storage scopes separate account, guest and game mode; newer checkpoint is not overwritten",()=>{
 const keys=[localSaveKey(undefined,"tic-tac-toe"),localSaveKey("a","tic-tac-toe"),localSaveKey("b","tic-tac-toe"),localSaveKey("a","connect-four")];
 assert.equal(new Set(keys).size,4);
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 assert.equal(updateLocalSave(store,keys[0],null,"first"),"saved");
 assert.equal(updateLocalSave(store,keys[0],null,"overwrite"),"conflict");assert.equal(map.get(keys[0]),"first");
 assert.equal(updateLocalSave(store,keys[0],"first","second"),"saved");
 assert.equal(updateLocalSave(store,keys[0],"first",null),"conflict");
 assert.equal(updateLocalSave(store,keys[0],"second",null),"saved");assert.equal(store.getItem(keys[0]),null);
 assert.equal(updateLocalSave({getItem(){throw Error("blocked");}},keys[0],null,"new"),"unavailable");
});
