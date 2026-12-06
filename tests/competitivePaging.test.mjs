import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRankPage, ratingPageRange, splitRatingPage, rankFromHigherCount, pagedRatingRanks, parseDivision, filterCompetitionDivision, selectCompetition, MAX_RATING_PAGE } from "../src/lib/competitiveHub.ts";

test("rank pages are bounded integers and request one sentinel",()=>{
  assert.equal(parseRankPage("2"),2);
  for(const bad of [0,-1,1.5,"1e2","2.0",101,true,null,Infinity])assert.equal(parseRankPage(bad),1);
  assert.deepEqual(ratingPageRange(2),{from:25,to:50});
  assert.equal(splitRatingPage(Array(26).fill(1),2).rows.length,25);
  assert.equal(splitRatingPage(Array(26).fill(1),2).hasNext,true);
  assert.equal(splitRatingPage(Array(25).fill(1),2).hasNext,false);
  assert.equal(splitRatingPage(Array(26).fill(1),MAX_RATING_PAGE).hasNext,false);
});
test("rating rank counts higher ratings without inventing missing counts",()=>{
  assert.equal(rankFromHigherCount(0),1);
  assert.equal(rankFromHigherCount(30),31);
  for(const value of [null,-1,1.5,NaN,Number.MAX_SAFE_INTEGER])assert.equal(rankFromHigherCount(value),null);
});
test("ties spanning the page boundary retain the first group's global rank",()=>{
  const page=[1700,1700,1690,1680,1680].map(rating=>({rating}));
  assert.deepEqual(pagedRatingRanks(page,2,24).map(x=>x.rank),[24,24,28,29,29]);
  assert.deepEqual(pagedRatingRanks(page,1,1).map(x=>x.rank),[1,1,3,4,4]);
});
test("competition division filters exclude unpublished events and preserve selection",()=>{
  const event=(slug,division,status="open")=>({slug,division,status,starts_at:"2026-12-01T00:00:00Z",ends_at:"2027-01-01T00:00:00Z"});
  const rows=[event("draft","pro","draft"),event("old","open","final"),event("live","open"),event("pro","pro")];
  const open=filterCompetitionDivision(rows,"open");
  assert.deepEqual(open.map(x=>x.slug),["old","live"]);
  assert.equal(selectCompetition(open,"old",Date.parse("2026-12-06T00:00:00Z")).slug,"old");
  assert.deepEqual(filterCompetitionDivision(rows,"pro").map(x=>x.slug),["pro"]);
  assert.equal(parseDivision("admin"),"all");
});
