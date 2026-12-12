import {test} from "node:test";
import assert from "node:assert/strict";
import {friendChallengeActionSchema,friendChallengeSchema,friendChallengesEnabled,availableChallengeActions,groupRoomHash,groupRoomFromHash} from "../src/lib/friendChallenges.ts";
const id="00000000-0000-4000-8000-000000000001";
const base={id,connectionId:id,direction:"incoming",status:"pending",peerLabel:"Blue Fan",mode:"daily-grid",sportId:id,difficulty:2,expiresAt:"2026-12-11T23:00:00Z",revision:0,roomId:null};
test("direct challenge input rejects forged actors, seats, tokens and room IDs",()=>{
 const input={action:"send",connectionId:id,requestId:id,mode:"daily-grid",sportId:id,difficulty:2};
 assert.equal(friendChallengeActionSchema.safeParse(input).success,true);
 for(const extra of [{sender:id},{recipient:id},{roomId:id},{seat:2},{invite:"x"},{accepted:true}])assert.equal(friendChallengeActionSchema.safeParse({...input,...extra}).success,false);
 assert.equal(friendChallengeActionSchema.safeParse({...input,mode:"connect-four"}).success,false);
 assert.equal(friendChallengeActionSchema.safeParse({action:"accept",challengeId:id,revision:1,roomId:id}).success,false);
});
test("only accepted challenges expose a recoverable room reference",()=>{
 const pending=friendChallengeSchema.parse({...base,sender:id,recipient:id,invite_hash:"hidden"});
 assert.deepEqual(pending,base);
 assert.equal(friendChallengeSchema.safeParse({...base,roomId:id}).success,false);
 assert.equal(friendChallengeSchema.safeParse({...base,status:"accepted"}).success,false);
 assert.equal(friendChallengeSchema.safeParse({...base,status:"accepted",roomId:id}).success,true);
});
