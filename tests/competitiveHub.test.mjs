import { test } from "node:test";
import assert from "node:assert/strict";
import { CURRENT_RATING_SEASON, publicSlug, competitionState, selectCompetition, sharedRanks, monthlyRanks, safeRulesUrl, gridChallengeCode, gridChallengePath, gridSignInPath } from "../src/lib/competitiveHub.ts";
import { parseRoomLaunch, roomReturnPath } from "../src/lib/playerJourney.ts";

const event=(slug,start,end,status="open")=>({slug,starts_at:start,ends_at:end,status});
const start="2026-12-01T00:00:00Z",end="2027-01-01T00:00:00Z";
test("competition windows use UTC instants and cannot reopen final events",()=>{
  const e=event("dec-open",start,end);
  assert.equal(competitionState(e,Date.parse(start)-1),"upcoming");
  assert.equal(competitionState(e,Date.parse(start)),"open");
  assert.equal(competitionState(e,Date.parse(end)),"ended");
  assert.equal(competitionState({...e,status:"final"},Date.parse(start)),"final");
  assert.equal(competitionState({...e,ends_at:"invalid"},Date.parse(start)),"unavailable");
});
test("selection respects event deep link, chooses open then nearest upcoming",()=>{
  const earlier=event("dec-open",start,end), later=event("jan-open",end,"2027-02-01T00:00:00Z");
  assert.equal(selectCompetition([later,earlier],undefined,Date.parse(start)),earlier);
  assert.equal(selectCompetition([later,earlier],undefined,Date.parse(start)-1),earlier);
  assert.equal(selectCompetition([earlier,later],"jan-open",Date.parse(start)),later);
  assert.equal(selectCompetition([earlier],"unknown",Date.parse(start)),undefined);
});
test("equal sport ratings share rank without changing season or inventing a global position",()=>{
  assert.equal(CURRENT_RATING_SEASON,"S1");
  assert.deepEqual(sharedRanks([1700,1700,1600,1500,1500],(a,b)=>a===b).map(x=>x.rank),[1,1,3,4,4]);
});
test("monthly standings exclude unverified rows and tie only on points wins and tie-break time",()=>{
  const r=(integrity_status,verified_points,verified_wins,tie_break_ms)=>({integrity_status,verified_points,verified_wins,tie_break_ms});
  const ranks=monthlyRanks([r("review",200,3,20),r("verified",100,2,50),r("verified",100,2,50),r("verified",100,2,60),r("verified",100,1,30),r("disqualified",99,0,0)]);
  assert.deepEqual(ranks.map(x=>x.rank),[1,1,3,4]);
  assert.ok(ranks.every(x=>x.row.integrity_status==="verified"));
});
test("event and sport slugs reject malformed query values",()=>{
  assert.equal(publicSlug("2026-12-open"),"2026-12-open");
  for(const x of ["../admin","https://example.org","UPPER","a".repeat(81),{},null])assert.equal(publicSlug(x),undefined);
});
test("rules links are HTTPS and cannot carry embedded credentials",()=>{
  assert.equal(safeRulesUrl("https://example.org/rules"),"https://example.org/rules");
  for(const x of ["javascript:alert(1)","http://example.org","https://a:b@example.org","/rules"])assert.equal(safeRulesUrl(x),undefined);
});
test("shared grid invitation normalizes valid codes and remains internal",()=>{
  assert.equal(gridChallengeCode(" fz-ab12 "),"FZ-AB12");
  assert.equal(gridChallengeCode("abc123"),"ABC123");
  for(const x of ["FZ-12345","/admin","ABC&123","https://example.org",""])assert.equal(gridChallengeCode(x),undefined);
  assert.equal(gridChallengePath("fz-ab12","cricket"),"/compete?code=FZ-AB12&sport=cricket");
  assert.equal(gridChallengePath("x&next=/admin","../admin"),"/compete");
});
test("guest sign-in retains exact grid and mode",()=>{
  assert.equal(gridSignInPath("nba","grid-id","endless"),"/play/nba?grid=grid-id&mode=endless");
  assert.equal(gridSignInPath("football","a&x=b","daily"),"/play/football?grid=a%26x%3Db&mode=daily");
});
test("repeat setup is validated and survives sign-in without joining or creating a room",()=>{
  assert.deepEqual(parseRoomLaunch({mode:"sports-mastermind",players:"3",difficulty:4,sport:"cricket"}),{sport:"cricket",difficulty:4,mode:"sports-mastermind",players:3});
  assert.deepEqual(parseRoomLaunch({mode:"fake",players:9,difficulty:0}),{});
  assert.equal(roomReturnPath("cricket",4,undefined,"sports-mastermind",3),"/arcade/rooms?sport=cricket&difficulty=4&mode=sports-mastermind&players=3");
});
