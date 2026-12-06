import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceSecondsRemaining, canPracticeAct, reviewDecisionNote } from "../src/lib/practiceSession.ts";
test("practice timer tracks elapsed wall time and never becomes negative",()=>{
  assert.equal(practiceSecondsRemaining(31000,1000),30);
  assert.equal(practiceSecondsRemaining(31000,30200),1);
  assert.equal(practiceSecondsRemaining(31000,31000),0);
  assert.equal(practiceSecondsRemaining(31000,99999),0);
  assert.equal(practiceSecondsRemaining(NaN,0),0);
});
test("setup, CPU, completed and pending turns cannot submit",()=>{
  assert.equal(canPracticeAct(false,"me",false,false,"untimed",null,0),false);
  assert.equal(canPracticeAct(true,"them",false,false,"untimed",null,0),false);
  assert.equal(canPracticeAct(true,"me",true,false,"untimed",null,0),false);
  assert.equal(canPracticeAct(true,"me",false,true,"untimed",null,0),false);
  assert.equal(canPracticeAct(true,"me",false,false,"untimed",null,0),true);
});
test("timed turn requires a live deadline; untimed has no expiry",()=>{
  assert.equal(canPracticeAct(true,"me",false,false,"timed",null,0),false);
  assert.equal(canPracticeAct(true,"me",false,false,"timed",1000,999),true);
  assert.equal(canPracticeAct(true,"me",false,false,"timed",1000,1000),false);
  assert.equal(canPracticeAct(true,"me",false,false,"untimed",1000,99999),true);
});
test("editorial rejection needs a reason; notes are bounded and trimmed",()=>{
  assert.equal(reviewDecisionNote(" ",false),null);
  assert.equal(reviewDecisionNote(" ",true),"Approved in ops console");
  assert.equal(reviewDecisionNote("  Source does not support the answer.  ",false),"Source does not support the answer.");
  assert.equal(reviewDecisionNote("x".repeat(600),false).length,500);
});
