import {test} from "node:test";
import assert from "node:assert/strict";
import {issueRoomInvite,retainRoomInvite,visibleRoomInvite} from "../src/lib/roomInviteLease.ts";
const room={id:"room-a",revision:4},token="a".repeat(32),expires="2026-12-12T12:15:00Z",now=Date.parse(expires)-1000;
test("room switch and revision change discard previously issued invitation secrets",()=>{
 const lease=issueRoomInvite(room,token);
 assert.equal(retainRoomInvite(lease,room,true),lease);
 for(const next of [null,{id:"room-b",revision:4},{id:"room-a",revision:5},{id:"room-a",revision:3}]){
  assert.equal(retainRoomInvite(lease,next,true),null);
  assert.equal(visibleRoomInvite(lease,next,true,expires,now),"");
 }
 assert.equal(retainRoomInvite(lease,room,false),null);
 assert.equal(visibleRoomInvite(lease,room,true,expires,now),token);
});
test("invitations fail closed on expiry, invalid clocks and ineligible room state",()=>{
 const lease=issueRoomInvite(room,token);
 assert.equal(visibleRoomInvite(lease,room,false,expires,now),"");
 assert.equal(visibleRoomInvite(lease,room,true,expires,Date.parse(expires)),"");
 assert.equal(visibleRoomInvite(lease,room,true,null,now),"");
 assert.equal(visibleRoomInvite(lease,room,true,"bad",now),"");
 assert.equal(visibleRoomInvite(lease,room,true,expires,NaN),"");
 assert.equal(issueRoomInvite(room,"bad"),null);
 assert.equal(issueRoomInvite(room,token+"\n"),null);
 assert.equal(issueRoomInvite({...room,revision:-1},token),null);
});
