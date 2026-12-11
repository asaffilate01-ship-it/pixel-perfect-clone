import {test} from "node:test";
import assert from "node:assert/strict";
import {newLocalTactical,chooseLocalTarget,resolveLocalTarget,passLocalTurn,localSeriesAfter} from "../src/lib/localTactical.ts";
test("two-player tactical board alternates only on resolved or passed turns",()=>{
 let s=newLocalTactical("connect-four");
 assert.equal(chooseLocalTarget(s,7),s);
 s=chooseLocalTarget(s,3);assert.equal(chooseLocalTarget(s,2),s);
 const before=s;s=resolveLocalTarget(s,1,true);
 assert.equal(s.board[38],"me");assert.equal(s.seat,"them");
 assert.equal(resolveLocalTarget(s,1,true),s);
 assert.equal(before.board[38],null);
 s=chooseLocalTarget(s,3);s=resolveLocalTarget(s,2,false);
 assert.equal(s.board[31],null);assert.equal(s.seat,"me");
 s=passLocalTurn(s);assert.equal(s.seat,"them");
});
test("local grid requires three in a row and closes on victory",()=>{
 let s=newLocalTactical("tic-tac-toe");
 for(const target of [0,3,1,4,2]){s=chooseLocalTarget(s,target);s=resolveLocalTarget(s,s.turn,true);}
 assert.equal(s.winner,"me");assert.equal(s.finished,true);
 assert.equal(passLocalTurn(s),s);assert.equal(chooseLocalTarget(s,5),s);
});

test("local rematch may alternate starting seat and completed series counts stay separate",()=>{
 let s=newLocalTactical("tic-tac-toe","them"),series={first:0,second:0,draws:0};
 assert.equal(s.seat,"them");assert.equal(localSeriesAfter(series,s),series);
 for(const target of [0,3,1,4,2]){s=chooseLocalTarget(s,target);s=resolveLocalTarget(s,s.turn,true);}
 assert.deepEqual(localSeriesAfter(series,s),{first:0,second:1,draws:0});
});

test("late question results cannot settle a different round with the same turn number",()=>{
 const old=chooseLocalTarget(newLocalTactical("tic-tac-toe","me",41),0);
 const fresh=chooseLocalTarget(newLocalTactical("tic-tac-toe","them",42),4);
 assert.equal(resolveLocalTarget(fresh,old.turn,true,old.roundKey),fresh);
 assert.equal(resolveLocalTarget(fresh,fresh.turn,true,fresh.roundKey).board[4],"them");
});
