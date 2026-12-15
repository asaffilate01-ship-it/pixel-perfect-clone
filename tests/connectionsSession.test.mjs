import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTION_PUZZLES, connectionsTiles, connectionsGroups, createConnectionsSession,
  connectionsStamp, toggleConnection, clearConnectionsSelection, submitConnections,
  replayConnections, connectionsSaveKey, encodeConnectionsSave, decodeConnectionsSave,
} from "../src/lib/connectionsSession.ts";
import { LOCAL_SAVE_TTL_MS } from "../src/lib/localTacticalSeries.ts";
import { recommendDart, resolveDartVisit, legalDoubleCheckout } from "../src/lib/boardPlaySafety.ts";

const id="10000000-0000-4000-8000-000000000001";
const other="10000000-0000-4000-8000-000000000002";
const begin=(puzzle=0)=>createConnectionsSession(id,puzzle);
const select=(s,items)=>items.reduce((current,item)=>toggleConnection(current,item),s);
const guess=(s,items)=>{const next=select(s,items);return submitConnections(next,connectionsStamp(next));};
const groups=connectionsGroups(0);

test("all bundled puzzles have sixteen unique tiles, stable ordering and reachable exact solutions",()=>{
 for(let p=0;p<CONNECTION_PUZZLES.length;p++){
  const tiles=connectionsTiles(p),g=connectionsGroups(p);
  assert.equal(tiles.length,16);assert.equal(new Set(tiles).size,16);
  assert.deepEqual(tiles,connectionsTiles(p));
  let session=begin(p);
  for(const group of g)session=guess(session,group.items);
  assert.equal(session.finished,true);assert.equal(session.misses,0);assert.equal(session.solved.length,4);
  assert.deepEqual(replayConnections(session.snapshot),session);
 }
 assert.equal(begin(-1),null);assert.equal(begin(3),null);assert.equal(begin(1.5),null);
 assert.equal(createConnectionsSession("invalid",0),null);
});

test("selection can clear, rejects unknown or solved terms and caps at four",()=>{
 const s=select(begin(),groups[0].items);
 assert.equal(toggleConnection(s,groups[1].items[0]),s);
 assert.equal(toggleConnection(s,"unknown"),s);
 assert.equal(clearConnectionsSelection(s).snapshot.selected.length,0);
 const done=submitConnections(s,connectionsStamp(s));
 assert.equal(toggleConnection(done,groups[0].items[0]),done);
 assert.equal(done.solved.length,1);
});

test("stale and duplicate submissions do not spend attempts or cross session boundaries",()=>{
 const pending=select(begin(),groups[0].items);
 const stamp=connectionsStamp(pending);
 const modified=toggleConnection(pending,groups[0].items[0]);
 assert.equal(submitConnections(modified,stamp),modified);
 const next=submitConnections(pending,stamp);
 assert.equal(submitConnections(next,stamp),next);
 const replacement=select(createConnectionsSession(other,0),groups[0].items);
 assert.equal(submitConnections(replacement,stamp),replacement);
 assert.equal(submitConnections(begin(),connectionsStamp(begin())).misses,0);
});

test("one-away and wrong feedback count exactly one mistake, terminal puzzle rejects further action",()=>{
 let session=begin();
 const near=[...groups[0].items.slice(0,3),groups[1].items[0]];
 const wrong=[...groups[0].items.slice(0,2),...groups[1].items.slice(0,2)];
 session=guess(session,near);assert.equal(session.feedback.kind,"one-away");assert.equal(session.misses,1);
 for(let i=0;i<3;i++)session=guess(session,wrong);
 assert.equal(session.feedback.kind,"wrong");assert.equal(session.misses,4);assert.equal(session.finished,true);
 assert.equal(toggleConnection(session,groups[2].items[0]),session);
 assert.equal(submitConnections(session,connectionsStamp(session)),session);
 assert.deepEqual(replayConnections(session.snapshot),session);
});

test("replay reconstructs progress and in-progress selections but rejects derived fields and invalid histories",()=>{
 const s=select(guess(begin(),groups[0].items),groups[1].items.slice(0,2));
 assert.deepEqual(replayConnections(s.snapshot),s);
 const invalid=[
  {...s.snapshot,misses:0},{...s.snapshot,version:2},{...s.snapshot,puzzle:99},
  {...s.snapshot,selected:[groups[0].items[0]]},{...s.snapshot,selected:["x"]},
  {...s.snapshot,selected:[groups[1].items[0],groups[1].items[0]]},
  {...s.snapshot,guesses:[groups[0].items,groups[0].items]},
  {...s.snapshot,guesses:[["a","b","c","d"]]},
  {...s.snapshot,guesses:[groups[0].items.slice(0,3)]},
  {...s.snapshot,guesses:Array(8).fill(groups[0].items)},
  {...s.snapshot,guesses:[...groups.map(g=>g.items),groups[0].items]},
  {...s.snapshot,guesses:groups.map(g=>g.items),selected:[groups[0].items[0]]},
 ];
 for(const v of invalid)assert.equal(replayConnections(v),null,JSON.stringify(v));
});

test("checkpoint is bounded, exact, account isolated and expires after seven days",()=>{
 const now=1_000_000_000;
 const s=select(guess(begin(1),connectionsGroups(1)[0].items),connectionsGroups(1)[1].items.slice(0,2));
 const raw=encodeConnectionsSave(s.snapshot,now);
 assert.deepEqual(decodeConnectionsSave(raw,now),{session:s,savedAt:now});
 assert.equal(decodeConnectionsSave(raw,now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeConnectionsSave(encodeConnectionsSave(s.snapshot,now+300001),now),null);
 assert.equal(decodeConnectionsSave("not json",now),null);
 assert.equal(decodeConnectionsSave(JSON.stringify({savedAt:now,snapshot:s.snapshot,score:900}),now),null);
 assert.notEqual(connectionsSaveKey(undefined),connectionsSaveKey("guest"));
 assert.notEqual(connectionsSaveKey("playerA"),connectionsSaveKey("playerB"));
});

test("suggested darts provide a legal, strictly decreasing route to double-out for every remaining total",()=>{
 for(let n=2;n<=501;n++){
  let state={remaining:n,visitStart:n,visitQuestion:0,visitScore:0},count=0;
  while(state.remaining){
   const choice=recommendDart(state.remaining);
   assert.ok(choice);
   if(legalDoubleCheckout(state.remaining))assert.equal(choice.kind,"checkout");
   const next=resolveDartVisit(state,choice,true);
   assert.ok(next);assert.notEqual(next.kind,"bust");
   assert.ok(next.state.remaining<state.remaining);
   state=next.state;assert.ok(++count<40);
  }
 }
 assert.deepEqual(recommendDart(3),{kind:"setup"});
 assert.deepEqual(recommendDart(65),{kind:"score",value:25});
 assert.deepEqual(recommendDart(40),{kind:"checkout"});
 for(const invalid of [0,1,502,4.5,NaN])assert.equal(recommendDart(invalid),null);
});
