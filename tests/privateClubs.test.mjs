import {test} from "node:test";
import assert from "node:assert/strict";
import {clubActionSchema,clubSchema,validClubName,validClubNickname} from "../src/lib/privateClubs.ts";
const id="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
test("club inputs do not accept arbitrary actor, role or roster",()=>{
 const input={action:"invite",clubId:id,connectionId:other,requestId:id,revision:1};
 assert.equal(clubActionSchema.safeParse(input).success,true);
 for(const extra of [{actor:id},{owner:id},{role:"owner"},{recipient:id},{members:[]}])assert.equal(clubActionSchema.safeParse({...input,...extra}).success,false);
 assert.equal(validClubName("Sunday Fans"),true);
 assert.equal(validClubName("<script>"),false);
 assert.equal(validClubNickname("a".repeat(25)),false);
});
test("member projection requires one owner and one caller, pending invites owner-only",()=>{
 const club={id,name:"Sunday Fans",revision:1,role:"member",members:[{id,nickname:"Host",role:"owner",you:false},{id:other,nickname:"Guest",role:"member",you:true}],pending:[]};
 assert.deepEqual(clubSchema.parse({...club,owner:id,members:club.members.map(m=>({...m,actor:id}))}),club);
 assert.equal(clubSchema.safeParse({...club,role:"owner"}).success,false);
 assert.equal(clubSchema.safeParse({...club,members:[...club.members,{id:other,nickname:"Repeat",role:"member",you:false}]}).success,false);
 assert.equal(clubSchema.safeParse({...club,pending:[{id,nickname:"Friend",expiresAt:"2026-12-12T12:00:00Z"}]}).success,false);
});
