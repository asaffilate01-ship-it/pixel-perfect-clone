import {test} from "node:test";
import assert from "node:assert/strict";
import {tacticalRoomsEnabled,tacticalActionSchema,tacticalRoomSchema,legalTacticalTarget} from "../src/lib/tacticalRooms.ts";
const id="00000000-0000-4000-8000-000000000001";
const base={id,mode:"tic-tac-toe",sportId:id,difficulty:2,status:"active",board:Array(9).fill(0),seat:1,activeSeat:1,hasGuest:true,revision:1,turn:1,deadline:"2026-12-09T10:00:00+00:00",winner:null,reason:null,expiresAt:"2026-12-09T12:00:00+00:00",question:null};
test("room rollout fails closed and rejects client-owned actor, board or correctness fields",()=>{
 for(const flag of [undefined,"true","1","ENABLED","disabled"])assert.equal(tacticalRoomsEnabled(flag),false);
 assert.equal(tacticalRoomsEnabled("enabled"),true);
 const a={action:"answer",roomId:id,revision:1,reservation:id,choice:"Alpha"};
 assert.equal(tacticalActionSchema.safeParse(a).success,true);
 for(const extra of [{actor:id},{correct:true},{score:100},{board:[]}])assert.equal(tacticalActionSchema.safeParse({...a,...extra}).success,false);
 assert.equal(tacticalActionSchema.safeParse({action:"join",invite:"FZ-1234"}).success,false);
});
test("room projection strips privileged keys and rejects opponent questions or invalid boards",()=>{
 const data=tacticalRoomSchema.parse({...base,host_id:id,invite_hash:"secret",question:{reservation:id,prompt:"Which synthetic answer?",choices:["Alpha","Bravo"],target:1,correct_choice:"Alpha"}});
 assert.equal("host_id" in data,false);
 assert.equal("correct_choice" in data.question,false);
 assert.equal(tacticalRoomSchema.safeParse({...base,board:[0]}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...base,seat:2,question:data.question}).success,false);
 assert.equal(legalTacticalTarget(tacticalRoomSchema.parse(base),8),true);
 assert.equal(legalTacticalTarget(tacticalRoomSchema.parse({...base,seat:2}),8),false);
});
