import {test} from "node:test";
import assert from "node:assert/strict";
import {socialActionSchema,socialConnectionSchema,socialEnabled,validSocialNickname,availableConnectionActions} from "../src/lib/privateSocial.ts";
const id="00000000-0000-4000-8000-000000000001";
const base={id,status:"incoming",peerSeat:2,game:"daily-grid",playedAt:"2026-12-11T12:00:00Z",updatedAt:"2026-12-11T13:00:00Z",revision:0,myLabel:null,peerLabel:"Blue Fan"};
test("only match seat addresses are accepted; identity is server controlled",()=>{
 const action={action:"request",kind:"group",roomId:id,peerSeat:2,label:"Red Fan"};
 assert.equal(socialActionSchema.safeParse(action).success,true);
 for(const fields of [{actor:id},{peerId:id},{accountId:id},{accepted:true},{seat:1}])assert.equal(socialActionSchema.safeParse({...action,...fields}).success,false);
 assert.equal(socialActionSchema.safeParse({...action,peerSeat:5}).success,false);
 assert.equal(socialActionSchema.safeParse({action:"accept",connectionId:id,revision:0,label:"Blue Fan"}).success,true);
 for(const value of ["", "  ", "---", "email@example.com", "<script>", "a".repeat(25)])assert.equal(validSocialNickname(value),false);
 assert.equal(validSocialNickname("Blue Fan"),true);
 assert.equal(socialEnabled("enabled"),true);assert.equal(socialEnabled("true"),false);
});
test("connection projections exclude account IDs and validate nickname consent",()=>{
 const incoming=socialConnectionSchema.parse({...base,account_a:id,requester:id});
 assert.deepEqual(incoming,base);
 assert.deepEqual(availableConnectionActions(incoming),["accept","decline","block"]);
 assert.equal(socialConnectionSchema.safeParse({...base,status:"connected"}).success,false);
 const friend=socialConnectionSchema.parse({...base,status:"connected",myLabel:"Red Fan"});
 assert.deepEqual(availableConnectionActions(friend),["rename","remove","block"]);
 assert.equal(socialConnectionSchema.safeParse({...base,status:"blocked"}).success,false);
 const blocked=socialConnectionSchema.parse({...base,status:"blocked",peerLabel:null});
 assert.deepEqual(availableConnectionActions(blocked),["unblock"]);
});
