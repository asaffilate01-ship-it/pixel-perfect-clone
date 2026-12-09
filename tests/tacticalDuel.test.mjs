import {test} from "node:test";
import assert from "node:assert/strict";
import {newTacticalDuel,reserveDuelQuestion,settleDuelQuestion,expireDuelTurn,publicDuelState} from "../src/lib/matchEngine.ts";
function settle(state,target,correct=true){
 const actor=state.players[state.activeSeat],now=state.deadline-100;
 const reservationId="r"+state.turn,questionId="q"+state.turn;
 const reserved=reserveDuelQuestion(state,actor,state.revision,now,target,reservationId,questionId);
 return settleDuelQuestion(reserved,actor,reserved.revision,now,{reservationId,questionId,correct});
}
test("duel reserves only legal targets for the active authenticated seat and revision",()=>{
 const s=newTacticalDuel("match","tic-tac-toe",["a","b"],100);
 assert.throws(()=>reserveDuelQuestion(s,"b",0,101,0,"r","q"),/active seat/);
 assert.throws(()=>reserveDuelQuestion(s,"a",1,101,0,"r","q"),/revision/);
 assert.throws(()=>reserveDuelQuestion(s,"a",0,30100,0,"r","q"),/expired/);
 assert.throws(()=>reserveDuelQuestion(s,"a",0,101,9,"r","q"),/Invalid/);
 const r=reserveDuelQuestion(s,"a",0,101,0,"r","q");
 assert.throws(()=>reserveDuelQuestion(r,"a",1,102,1,"r2","q2"),/already reserved/);
 assert.equal(publicDuelState(r).awaitingAnswer,true);
 assert.equal("pending" in publicDuelState(r),false);
 assert.equal(JSON.stringify(publicDuelState(r)).includes("questionId"),false);
});
test("trusted settlement matches reservation and wrong answers leave the square open",()=>{
 const s=newTacticalDuel("match","tic-tac-toe",["a","b"],100);
 const r=reserveDuelQuestion(s,"a",0,101,0,"r","q");
 assert.throws(()=>settleDuelQuestion(r,"a",1,102,{reservationId:"r",questionId:"q2",correct:true}),/reservation/);
 const result=settleDuelQuestion(r,"a",1,102,{reservationId:"r",questionId:"q",correct:false});
 assert.equal(result.board[0],null);
 assert.equal(result.activeSeat,1);
 assert.equal(settleDuelQuestion(result,"a",1,103,{reservationId:"r",questionId:"q",correct:false}),result);
 assert.throws(()=>settleDuelQuestion(result,"a",1,103,{reservationId:"r",questionId:"q",correct:true}),/revision/);
});
test("Tic-Tac-Toe and Connect Four use real legal placement and terminate on a line",()=>{
 let t=newTacticalDuel("tic","tic-tac-toe",["a","b"],0);
 for(const target of [0,3,1,4,2]) t=settle(t,target);
 assert.deepEqual(t.result,{winner:0,reason:"line"});
 assert.throws(()=>settle(t,5),/revision/);
 let c=newTacticalDuel("four","connect-four",["a","b"],0);
 for(const target of [0,1,0,1,0,1,0]) c=settle(c,target);
 assert.deepEqual(c.result,{winner:0,reason:"line"});
 assert.equal(c.board.filter(x=>x==="me").length,4);
});
test("expired reservations cannot settle and timeout cannot be replayed",()=>{
 let s=newTacticalDuel("match","connect-four",["a","b"],100);
 s=reserveDuelQuestion(s,"a",0,101,3,"r","q");
 assert.throws(()=>expireDuelTurn(s,1,30099),/No expired/);
 const result=expireDuelTurn(s,1,30100);
 assert.deepEqual(result.result,{winner:1,reason:"timeout"});
 assert.equal(result.pending,null);
 assert.throws(()=>settleDuelQuestion(result,"a",1,30100,{reservationId:"r",questionId:"q",correct:true}),/revision/);
});
