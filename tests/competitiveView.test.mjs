import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRankPage, rankPageRange, splitRankPage, rankFromHigherCount, parsePublicSlug, parseDivision, competitionStatus, visibleCompetitions, selectCompetition, verifiedStanding, normalizeGridCode, gridChallengePath, MAX_RANK_PAGE } from "../src/lib/competitiveView.ts";

test("rank pages are bounded integers and fetch one sentinel row", () => {
  assert.equal(parseRankPage("2"), 2);
  for (const bad of [0,-1,1.5,"1e2","2.0",101,true,null,Infinity]) assert.equal(parseRankPage(bad),1);
  assert.deepEqual(rankPageRange(2), {from:25,to:50});
  assert.equal(splitRankPage(Array(26).fill(1),2).rows.length,25);
  assert.equal(splitRankPage(Array(26).fill(1),2).hasNext,true);
  assert.equal(splitRankPage(Array(25).fill(1),2).hasNext,false);
  assert.equal(splitRankPage(Array(26).fill(1),MAX_RANK_PAGE).hasNext,false);
});
test("rating rank counts strictly higher ratings and does not fabricate missing counts", () => {
  assert.equal(rankFromHigherCount(0),1);
  assert.equal(rankFromHigherCount(30),31);
  for (const value of [null,-1,1.5,NaN]) assert.equal(rankFromHigherCount(value),null);
});
test("URL filters accept known divisions and bounded slugs", () => {
  assert.equal(parsePublicSlug("2026-09-open"),"2026-09-open");
  for (const value of ["../admin","football&x=1","UPPER","x".repeat(101),{}]) assert.equal(parsePublicSlug(value),undefined);
  assert.equal(parseDivision("pro"),"pro");
  assert.equal(parseDivision("admin"),"all");
});
const event=(slug,division,status="open",start="2026-12-01T00:00:00Z",end="2027-01-01T00:00:00Z")=>({slug,division,status,starts_at:start,ends_at:end});
const now=Date.parse("2026-12-06T00:00:00Z");
test("competition status follows UTC boundaries and never reopens final results", () => {
  const c=event("dec","open");
  assert.equal(competitionStatus(c,Date.parse(c.starts_at)-1),"upcoming");
  assert.equal(competitionStatus(c,Date.parse(c.starts_at)),"open");
  assert.equal(competitionStatus(c,Date.parse(c.ends_at)),"ended");
  assert.equal(competitionStatus({...c,status:"final"},now),"final");
  assert.equal(competitionStatus({...c,ends_at:"bad"},now),"unavailable");
});
test("division selection excludes unpublished events and honors historical event links", () => {
  const rows=[event("draft","pro","draft"),event("old","open","final"),event("live","open"),event("pro","pro")];
  const open=visibleCompetitions(rows,"open");
  assert.deepEqual(open.map(x=>x.slug),["old","live"]);
  assert.equal(selectCompetition(open,undefined,now).slug,"live");
  assert.equal(selectCompetition(open,"old",now).slug,"old");
  assert.equal(selectCompetition(open,"pro",now),undefined);
  assert.deepEqual(visibleCompetitions(rows,"pro").map(x=>x.slug),["pro"]);
});
test("private pending and disqualified results cannot enter verified standings", () => {
  for(const value of ["pending","review","disqualified","unknown"]) assert.equal(verifiedStanding(value),false);
  assert.equal(verifiedStanding("verified"),true);
});
test("grid invitation codes normalize and use only an internal challenge route", () => {
  assert.equal(normalizeGridCode(" fz-9k2p "),"FZ-9K2P");
  assert.equal(normalizeGridCode("9k2p"),"FZ-9K2P");
  assert.equal(gridChallengePath("fz-9k2p"),"/compete?code=FZ-9K2P");
  for(const value of ["FZ-ABC","https://evil.test","FZ-1234&next=/admin","../admin",null]) assert.equal(gridChallengePath(value),null);
});
