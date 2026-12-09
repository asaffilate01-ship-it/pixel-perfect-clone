import { test } from "node:test";
import assert from "node:assert/strict";
import { dropToken, connectWinner, ticWinner, chooseConnectFourMove, ROWS, COLS } from "../src/lib/matchEngine.ts";

const blank = () => Array(COLS * ROWS).fill(null);

test("Connect Four refuses columns outside the gravity board", () => {
  assert.equal(dropToken(blank(), -1, "me"), null);
  assert.equal(dropToken(blank(), COLS, "me"), null);
  assert.equal(dropToken(blank(), NaN, "me"), null);
  assert.equal(dropToken(blank(), 1.5, "me"), null);
  assert.equal(dropToken([], 2, "me"), null);
});

test("Connect Four drops to the lowest available row", () => {
  const one = dropToken(blank(), 2, "me");
  assert.ok(one);
  assert.equal(one.index, 5 * COLS + 2);
  const two = dropToken(one.board, 2, "them");
  assert.ok(two);
  assert.equal(two.index, 4 * COLS + 2);
  let board = two.board;
  for (let i = 0; i < ROWS - 2; i++) board = dropToken(board, 2, "me").board;
  assert.equal(dropToken(board, 2, "me"), null);
});

test("Connect Four detects horizontal, vertical and diagonal wins", () => {
  let horizontal = blank();
  for (let c = 0; c < 4; c++) horizontal = dropToken(horizontal, c, "me").board;
  assert.equal(connectWinner(horizontal), "me");
  let vertical = blank();
  for (let k = 0; k < 4; k++) vertical = dropToken(vertical, 1, "them").board;
  assert.equal(connectWinner(vertical), "them");
  const diagonal = blank();
  for (let k = 0; k < 4; k++) diagonal[(ROWS - 1 - k) * COLS + k] = "me";
  assert.equal(connectWinner(diagonal), "me");
});

test("Tic-Tac-Toe recognises both main diagonals", () => {
  assert.equal(ticWinner(["me",null,null,null,"me",null,null,null,"me"]), "me");
  assert.equal(ticWinner([null,null,"them",null,"them",null,"them",null,null]), "them");
  assert.equal(ticWinner(Array(9).fill(null)), null);
});

test("Connect Four practice CPU levels select only legal columns and leave the board unchanged", () => {
  let board = blank();
  for (let i=0;i<ROWS;i++) board=dropToken(board,0,i%2?"me":"them").board;
  const before=[...board];
  for(const level of ["rookie","club","expert"]) {
    const column=chooseConnectFourMove(board,level,()=>0);
    assert.ok(column>0 && column<COLS);
    assert.ok(dropToken(board,column,"them"));
  }
  assert.deepEqual(board,before);
});
test("club and expert take immediate wins and block the opponent",()=>{
  let board=blank();
  for(let c=0;c<3;c++) board=dropToken(board,c,"them").board;
  for(const level of ["club","expert"]) assert.equal(chooseConnectFourMove(board,level,()=>0),3);
  board=blank();
  for(let c=0;c<3;c++) board=dropToken(board,c,"me").board;
  for(const level of ["club","expert"]) assert.equal(chooseConnectFourMove(board,level,()=>0),3);
});
test("expert prefers centre and avoids a move that supports the opponent's winning row",()=>{
  assert.equal(chooseConnectFourMove(blank(),"expert",()=>0),3);
  let board=blank();
  for(let c=0;c<3;c++) {
    board=dropToken(board,c,"them").board;
    board=dropToken(board,c,"me").board;
  }
  // Column three is itself a CPU win in this fixture, so replace the supports.
  board[5*COLS+1]="me";
  assert.notEqual(chooseConnectFourMove(board,"expert",()=>0),3);
});
test("CPU fails closed for malformed, floating or finished boards",()=>{
  const floating=blank();floating[0]="me";
  assert.equal(chooseConnectFourMove(floating,"expert"),null);
  assert.equal(chooseConnectFourMove([],"club"),null);
  let board=blank();
  for(let c=0;c<4;c++) board=dropToken(board,c,"me").board;
  assert.equal(chooseConnectFourMove(board,"rookie"),null);
});
