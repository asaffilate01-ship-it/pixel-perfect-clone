import test from "node:test";
import assert from "node:assert/strict";
import { pickCpuAnswer } from "../src/lib/gridCpu.ts";

test("CPU prioritises a verified win ahead of a block, then centre", () => {
  const owners = ["p2", "p2", undefined, "p1", "p1", undefined, undefined, undefined, undefined];
  assert.deepEqual(pickCpuAnswer(owners, { 2: ["Winner"], 5: ["Block"] }, true), {
    cell: 2,
    athlete: "Winner",
  });
  assert.deepEqual(pickCpuAnswer(owners, { 2: [" "], 5: ["Block"] }, true), {
    cell: 5,
    athlete: "Block",
  });
  assert.equal(
    pickCpuAnswer(Array(9).fill(undefined), { 4: ["Centre"], 8: ["Corner"] }, true).cell,
    4,
  );
});

test("all difficulties require a real answer on an unclaimed square", () => {
  const owners = Array(9).fill(undefined);
  owners[0] = "p1";
  for (const tactical of [false, true]) {
    assert.equal(pickCpuAnswer(owners, { 0: ["Taken"], 1: [], 2: ["  "] }, tactical), null);
    assert.deepEqual(pickCpuAnswer(owners, { 0: ["Taken"], 6: ["", "Valid"] }, tactical), {
      cell: 6,
      athlete: "Valid",
    });
  }
});

test("malformed answer pools and board shapes cannot produce a CPU move",()=>{
 assert.equal(pickCpuAnswer([], {0:["Valid"]},true),null);
 const board=Array(9).fill(undefined);
 assert.equal(pickCpuAnswer(board,{0:[null,42," ","x".repeat(121)],1:"not a list"},true),null);
 assert.deepEqual(pickCpuAnswer(board,{3:[null," Valid athlete "]},true),{cell:3,athlete:" Valid athlete "});
});
