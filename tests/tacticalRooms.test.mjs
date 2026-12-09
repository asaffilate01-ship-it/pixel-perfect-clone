import {test} from "node:test";
import assert from "node:assert/strict";
import {tacticalRoomsEnabled,tacticalActionSchema,tacticalRoomSchema,legalTacticalTarget,tacticalInviteFromHash,tacticalInviteLink,parseTacticalInvite,tacticalSecondsLeft,tacticalCanRematch,tacticalHistorySchema,tacticalHistorySummary,rivalrySchema} from "../src/lib/tacticalRooms.ts";
const id="00000000-0000-4000-8000-000000000001";
const base={id,mode:"tic-tac-toe",sportId:id,difficulty:2,status:"active",board:Array(9).fill(0),seat:1,activeSeat:1,hasGuest:true,revision:1,turn:1,deadline:"2026-12-09T10:00:00+00:00",winner:null,reason:null,expiresAt:"2026-12-09T12:00:00+00:00",question:null,approvalCode:null,rematchId:null,rematchRequested:false,opponentRematchRequested:false,serverNow:"2026-12-09T09:59:30+00:00"};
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

test("fragment invite links never put secrets in query parameters or accept another origin",()=>{
 const token="a".repeat(32),origin="https://fanzeno.example";
 const link=tacticalInviteLink(origin,token);
 assert.equal(link,origin+"/compete#fz-invite="+token);
 assert.equal(parseTacticalInvite(link,origin),token);
 assert.equal(parseTacticalInvite(token.toUpperCase(),origin),token);
 assert.equal(tacticalInviteFromHash("#fz-invite="+token),token);
 assert.equal(tacticalInviteFromHash("#fz-invite="+token+"&next=evil"),null);
 assert.equal(parseTacticalInvite("https://other.example/compete#fz-invite="+token,origin),null);
 assert.equal(parseTacticalInvite(origin+"/compete?invite="+token,origin),null);
 assert.equal(parseTacticalInvite(origin+"/other#fz-invite="+token,origin),null);
});
test("approval requires revision and cannot reveal questions before play starts",()=>{
 const lobby={...base,status:"lobby",deadline:null,approvalCode:"A1B2C3"};
 assert.equal(tacticalRoomSchema.safeParse(lobby).success,true);
 assert.equal(tacticalRoomSchema.safeParse({...lobby,approvalCode:null}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...base,approvalCode:"A1B2C3"}).success,false);
 assert.equal(tacticalActionSchema.safeParse({action:"approve",roomId:id}).success,false);
 assert.equal(tacticalActionSchema.safeParse({action:"approve",roomId:id,revision:1}).success,true);
 assert.equal(legalTacticalTarget(tacticalRoomSchema.parse(lobby),1),false);
});
test("rematch state requires mutual consent and timer accounts for device clock skew",()=>{
 const finished={...base,status:"finished",reason:"line",winner:1};
 assert.equal(tacticalCanRematch(tacticalRoomSchema.parse(finished)),true);
 assert.equal(tacticalRoomSchema.safeParse({...finished,rematchId:id}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...finished,rematchId:id,rematchRequested:true,opponentRematchRequested:true}).success,true);
 assert.equal(tacticalCanRematch(tacticalRoomSchema.parse({...finished,reason:"cancelled"})),false);
 const t=Date.parse("2026-12-09T09:59:30Z");
 assert.equal(tacticalSecondsLeft(base.deadline,120000,t-120000),30);
 assert.equal(tacticalSecondsLeft(base.deadline,0,t+31000),0);
 assert.equal(tacticalSecondsLeft("bad",0,t),0);
});

test("history is actor-scoped by the server action and strips unnecessary fields",()=>{
 const item={id,mode:"connect-four",sportId:id,difficulty:2,finishedAt:"2026-12-09T10:30:00+00:00",reason:"line",turns:7,outcome:"win"};
 const parsed=tacticalHistorySchema.parse({...item,guest_id:"secret",question:"hidden",invite:"hidden"});
 assert.deepEqual(parsed,item);
 assert.equal(tacticalActionSchema.safeParse({action:"history",actor:id}).success,false);
 assert.equal(tacticalActionSchema.safeParse({action:"history"}).success,true);
 assert.equal(tacticalHistorySchema.safeParse({...item,reason:"cancelled"}).success,false);
 assert.equal(tacticalHistorySchema.safeParse({...item,turns:121}).success,false);
 assert.deepEqual(tacticalHistorySummary([parsed,{...parsed,outcome:"loss"},{...parsed,outcome:"draw"}]),{wins:1,losses:1,draws:1});
});

test("race room boards and reserved strides enforce ownership and legal positions",()=>{
 const ludo={...base,mode:"ludo-four",board:[0,7,57,0,1,0,0,0]};
 const room=tacticalRoomSchema.parse(ludo);
 assert.equal(legalTacticalTarget(room,0,5),false);
 assert.equal(legalTacticalTarget(room,0,6),true);
 assert.equal(legalTacticalTarget(room,1,5),true);
 assert.equal(legalTacticalTarget(room,2,6),false);
 assert.equal(legalTacticalTarget(room,4,6),false);
 assert.equal(tacticalRoomSchema.safeParse({...ludo,board:[58,0,0,0,0,0,0,0]}).success,false);
 const question={reservation:id,prompt:"Which synthetic answer?",choices:["Alpha","Bravo"],target:2,stride:5};
 assert.equal(tacticalRoomSchema.safeParse({...ludo,question}).success,true);
 assert.equal(tacticalRoomSchema.safeParse({...ludo,question:{...question,target:5}}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...ludo,question:{...question,target:1}}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...ludo,question:{...question,stride:null}}).success,false);
 const snakes=tacticalRoomSchema.parse({...base,mode:"snakes-race",board:[99,42]});
 assert.equal(legalTacticalTarget(snakes,0,5),true);
 assert.equal(legalTacticalTarget(snakes,1,5),false);
 assert.equal(tacticalRoomSchema.safeParse({...snakes,board:[101,42]}).success,false);
 assert.equal(tacticalRoomSchema.safeParse({...base,board:[3,...base.board.slice(1)]}).success,false);
 const reserve={action:"reserve",roomId:id,revision:1,target:0,stride:5};
 assert.equal(tacticalActionSchema.safeParse(reserve).success,true);
 assert.equal(tacticalActionSchema.safeParse({...reserve,stride:7}).success,false);
 assert.equal(tacticalActionSchema.safeParse({action:"answer",roomId:id,revision:1,reservation:id,choice:"Alpha",stride:6}).success,false);
});

test("rivalry lookup requires a room, not a user-controlled opponent identity",()=>{
 assert.equal(tacticalActionSchema.safeParse({action:"rivalry",roomId:id}).success,true);
 assert.equal(tacticalActionSchema.safeParse({action:"rivalry",roomId:id,opponentId:id}).success,false);
 assert.equal(rivalrySchema.safeParse({matches:3,wins:1,losses:1,draws:1}).success,true);
 assert.equal(rivalrySchema.safeParse({matches:3,wins:2,losses:2,draws:1}).success,false);
});
