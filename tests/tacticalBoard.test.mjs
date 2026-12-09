import {test} from "node:test";
import assert from "node:assert/strict";
import {tacticalLanding,tacticalWinningCells,newTacticalPlacement} from "../src/lib/tacticalBoard.ts";
test("Connect Four landing previews use the lowest available slot",()=>{
 const board=Array(42).fill(0);
 assert.equal(tacticalLanding(board,"connect-four",3),38);
 board[38]=1;assert.equal(tacticalLanding(board,"connect-four",3),31);
 for(let i=3;i<42;i+=7)board[i]=1;
 assert.equal(tacticalLanding(board,"connect-four",3),null);
 assert.equal(tacticalLanding(board,"connect-four",7),null);
 assert.equal(tacticalLanding(Array(9).fill(0),"connect-four",0),null);
});
test("winning cells highlight only complete lines and never wrap rows",()=>{
 const board=Array(42).fill(0);[35,36,37,38].forEach(i=>board[i]=1);
 assert.deepEqual(tacticalWinningCells(board,"connect-four"),[35,36,37,38]);
 const diagonal=Array(42).fill(0);[35,29,23,17].forEach(i=>diagonal[i]=2);
 assert.deepEqual(tacticalWinningCells(diagonal,"connect-four"),[17,23,29,35]);
 const wrap=Array(42).fill(0);[5,6,7,8].forEach(i=>wrap[i]=1);
 assert.deepEqual(tacticalWinningCells(wrap,"connect-four"),[]);
 assert.deepEqual(tacticalWinningCells([2,0,1,0,2,1,0,0,2],"tic-tac-toe"),[0,4,8]);
});

test("new placement effects are emitted only for a single confirmed token",()=>{
 const empty=Array(9).fill(0),next=[...empty];next[4]=1;
 assert.equal(newTacticalPlacement(empty,next),4);
 assert.equal(newTacticalPlacement(next,next),null);
 assert.equal(newTacticalPlacement(next,empty),null);
 assert.equal(newTacticalPlacement(empty,[1,2,...empty.slice(2)]),null);
 assert.equal(newTacticalPlacement(empty,Array(42).fill(0)),null);
});
