import { test } from "node:test";
import assert from "node:assert/strict";
import { arcadeProgressSummary, dailyAnswerMission } from "../src/lib/arcadeProgress.ts";
import { competitionAccess, rankingReturnPath, monthlyReturnPath } from "../src/lib/privateCompetition.ts";
const row={xp:750,rank_points:550,answered:20,correct_answers:10,best_answer_streak:5,best_daily_streak:3,last_correct_date:"2026-12-01"};
test("arcade summary uses the recorded counters and separates XP, rank points and answer accuracy",()=>{
  const s=arcadeProgressSummary(row);
  assert.equal(s.xp,750);assert.equal(s.points,550);assert.equal(s.accuracy,50);
  assert.equal(s.previous,500);assert.equal(s.next,1000);assert.equal(s.remaining,250);assert.equal(s.percent,50);
  assert.equal(s.lastCorrectDate,"2026-12-01");
  assert.deepEqual(s.milestones.filter(m=>m.earned).map(m=>m.id),["first-correct","ten-correct","five-streak","three-days"]);
});
test("new progress, milestone boundaries and max milestones behave honestly",()=>{
  const empty={xp:0,rank_points:0,answered:0,correct_answers:0,best_answer_streak:0,best_daily_streak:0,last_correct_date:null};
  let s=arcadeProgressSummary(empty);assert.equal(s.accuracy,null);assert.equal(s.next,100);assert.equal(s.percent,0);assert.ok(s.milestones.every(m=>!m.earned));
  s=arcadeProgressSummary({...row,xp:1000});assert.equal(s.next,2500);assert.equal(s.percent,0);assert.ok(s.milestones.find(m=>m.id==="thousand-xp").earned);
  s=arcadeProgressSummary({...row,xp:60000});assert.equal(s.next,null);assert.equal(s.percent,100);assert.equal(s.remaining,0);
});
test("invalid counters fail closed and do not invent scores",()=>{
  for(const invalid of [{xp:-1},{rank_points:NaN},{answered:9},{best_answer_streak:11},{best_daily_streak:11},{correct_answers:2.5}]) assert.throws(()=>arcadeProgressSummary({...row,...invalid}),/inconsistent/);
});
test("private standings are unavailable until signed-in identity is ready",()=>{
  assert.equal(competitionAccess(true,"a"),"checking");assert.equal(competitionAccess(true,null),"checking");
  assert.equal(competitionAccess(false,null),"guest");assert.equal(competitionAccess(false,"a"),"member");
});
test("sign-in links preserve selected sport, rank page, event and division safely",()=>{
  assert.equal(rankingReturnPath("cricket",3),"/leaderboard?sport=cricket&page=3");
  assert.equal(rankingReturnPath("../admin",999),"/leaderboard");
  assert.equal(monthlyReturnPath("2026-09-open","open"),"/competitions?event=2026-09-open&division=open");
  assert.equal(monthlyReturnPath("a&next=/admin","../admin"),"/competitions");
});

test("daily mission uses UTC rollover and never invents completion for malformed or future records",()=>{
 const now=Date.parse("2026-12-09T23:59:59Z");
 assert.equal(dailyAnswerMission("2026-12-09",10,now),"complete");
 assert.equal(dailyAnswerMission("2026-12-09",10,now+1000),"open");
 assert.equal(dailyAnswerMission("2026-12-10",10,now),"unknown");
 assert.equal(dailyAnswerMission("2026-02-30",10,now),"unknown");
 assert.equal(dailyAnswerMission(null,0,now),"open");
 assert.equal(dailyAnswerMission(null,10,now),"unknown");
 assert.equal(dailyAnswerMission("2026-12-09",0,now),"unknown");
});
