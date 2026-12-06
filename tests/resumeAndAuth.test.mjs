import { test } from "node:test";
import assert from "node:assert/strict";
import { canResumeRoom, resumeRoomLabel, resumeGridMode, createActionGate } from "../src/lib/resumePlay.ts";
import { safeReturnPath } from "../src/lib/authReturn.ts";

test("only active reserved seats are resumable", () => {
  for (const room of ["lobby", "active"]) for (const seat of ["active","ready"]) assert.equal(canResumeRoom(room,seat),true);
  for (const room of ["complete","finished","cancelled",null]) assert.equal(canResumeRoom(room,"active"),false);
  for (const seat of ["disconnected","finished",null]) assert.equal(canResumeRoom("active",seat),false);
});
test("resume labels distinguish lobby, turn, and other player turn", () => {
  assert.equal(resumeRoomLabel("lobby","ready",0,null),"Return to lobby");
  assert.equal(resumeRoomLabel("active","active",1,1),"Your turn");
  assert.equal(resumeRoomLabel("active","active",1,2),"Resume match");
  assert.equal(resumeRoomLabel("active","disconnected",1,1),null);
});
test("saved grid resumes preserve the supported mode", () => {
  assert.equal(resumeGridMode("daily"),"daily");
  assert.equal(resumeGridMode("endless"),"endless");
  assert.equal(resumeGridMode("cpu"),null);
});
test("synchronous action gate blocks rapid concurrent clicks until released", () => {
  const gate = createActionGate();
  assert.equal(gate.acquire(),true);
  assert.equal(gate.acquire(),false);
  assert.equal(gate.isBusy(),true);
  gate.release();
  assert.equal(gate.acquire(),true);
});
test("auth continuation preserves internal routes and invitation queries", () => {
  assert.equal(safeReturnPath("/arcade/rooms?sport=cricket&code=FZ-1234"),"/arcade/rooms?sport=cricket&code=FZ-1234");
  assert.equal(safeReturnPath("/"),"/");
  assert.equal(safeReturnPath("/play/football?grid=abc"),"/play/football?grid=abc");
});
test("auth continuation rejects external, malformed and encoded redirect paths", () => {
  for (const value of ["https://example.com","//example.com","/\\example.com","/%2fexample.com","/%5cexample.com","/a/..//example.com","/%00abc","/a b","/%ZZ",42,null]) assert.equal(safeReturnPath(value),undefined,String(value));
});
