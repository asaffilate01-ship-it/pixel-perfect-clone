import {test} from "node:test";
import assert from "node:assert/strict";
import {clubEnabled,draftRoundRobin} from "../src/lib/clubPolicy.ts";
test("club access requires both explicit rollout flags",()=>{
 for(const value of [undefined,"","true","ENABLED","disabled"]){
  assert.equal(clubEnabled(value,"enabled"),false);
  assert.equal(clubEnabled("enabled",value),false);
 }
 assert.equal(clubEnabled("enabled","enabled"),true);
});
test("every round-robin pair meets exactly once for every allowed roster size",()=>{
 for(let size=2;size<=16;size++){
  const ids=Array.from({length:size},(_,i)=>"member-"+i);
  const original=[...ids],rounds=draftRoundRobin(ids),seen=new Set(),byes=new Map();
  assert.deepEqual(ids,original);
  assert.equal(rounds.length,size%2?size:size-1);
  for(const round of rounds){
   const used=new Set();
   for(const f of round.fixtures){
    assert.ok(ids.includes(f.home)&&ids.includes(f.away)&&f.home!==f.away);
    assert.ok(!used.has(f.home)&&!used.has(f.away));
    used.add(f.home);used.add(f.away);
    const key=[f.home,f.away].sort().join(":");
    assert.ok(!seen.has(key));seen.add(key);
   }
   if(round.bye!==null){
    assert.ok(!used.has(round.bye)&&ids.includes(round.bye));
    byes.set(round.bye,(byes.get(round.bye)??0)+1);
    used.add(round.bye);
   }
   assert.equal(used.size,size);
  }
  assert.equal(seen.size,size*(size-1)/2);
  assert.equal(byes.size,size%2?size:0);
  for(const value of byes.values())assert.equal(value,1);
 }
});
test("invalid or duplicate roster IDs fail closed",()=>{
 for(const ids of [[],["a"],["a","a"],["a"," "],Array.from({length:17},(_,i)=>String(i))])assert.deepEqual(draftRoundRobin(ids),[]);
 assert.deepEqual(draftRoundRobin(["a","b","c"]),draftRoundRobin(["a","b","c"]));
});
