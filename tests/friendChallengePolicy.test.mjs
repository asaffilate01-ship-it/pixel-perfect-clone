import {test} from "node:test";
import assert from "node:assert/strict";
import {friendChallengesEnabled,availableChallengeActions,groupRoomHash,groupRoomFromHash} from "../src/lib/friendChallengePolicy.ts";
const id="00000000-0000-4000-8000-000000000001";
const end="2026-12-11T23:00:00Z",now=Date.parse(end)-1000;
test("all three rollout gates are required",()=>{
 for(const value of [undefined,"","true","ENABLED","disabled"]){
  assert.equal(friendChallengesEnabled(value,"enabled","enabled"),false);
  assert.equal(friendChallengesEnabled("enabled",value,"enabled"),false);
  assert.equal(friendChallengesEnabled("enabled","enabled",value),false);
 }
 assert.equal(friendChallengesEnabled("enabled","enabled","enabled"),true);
});
test("incoming, outgoing and accepted invitations have separate actions",()=>{
 const incoming={direction:"incoming",status:"pending",expiresAt:end};
 assert.deepEqual(availableChallengeActions(incoming,now),["accept","decline"]);
 assert.deepEqual(availableChallengeActions({...incoming,direction:"outgoing"},now),["withdraw"]);
 assert.deepEqual(availableChallengeActions({...incoming,status:"accepted"},now),["open"]);
 assert.deepEqual(availableChallengeActions({...incoming,status:"accepted",direction:"outgoing"},now),["open"]);
 assert.deepEqual(availableChallengeActions(incoming,Date.parse(end)),[]);
 assert.deepEqual(availableChallengeActions({...incoming,expiresAt:"bad"},now),[]);
 assert.deepEqual(availableChallengeActions(incoming,NaN),[]);
});
test("room recovery accepts only the exact generated UUID fragment",()=>{
 assert.equal(groupRoomHash(id),"#group-room="+id);
 assert.equal(groupRoomFromHash("#group-room="+id),id);
 assert.equal(groupRoomFromHash("#group-room=ABCDEFAB-1234-4ABC-8ABC-123456789ABC"),"abcdefab-1234-4abc-8abc-123456789abc");
 for(const invalid of ["#fz-group="+"a".repeat(32),"#group-room="+id+"&next=evil","#group-room="+id+"\n","#group-room=bad","#group-room="+id.replace("-4000-","-1000-"),"/compete#group-room="+id])assert.equal(groupRoomFromHash(invalid),null);
 assert.equal(groupRoomHash(id+"\n"),null);
});
