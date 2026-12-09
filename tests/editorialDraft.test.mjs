import { test } from "node:test";
import assert from "node:assert/strict";
import { preflightQuestionDraft, preflightQuestionBatch, QUESTION_DRAFT_TEMPLATE, CHOICE_DRAFT_TEMPLATE, DRAFT_MAX_CHARS } from "../src/lib/editorialDraft.ts";
const sample = { sport:"football", prompt:"Which fictional club won the sample match?", canonicalAnswer:"Example City", aliases:["Example C."], explanation:"This is a synthetic test fixture, not a sporting fact.", sources:[{url:"https://example.org/report",title:"Fixture source",evidence:"Synthetic source evidence for schema testing only."}] };
const check = value => preflightQuestionDraft(JSON.stringify(value));
test("complete draft passes structure but explicitly requires human review", () => {
  const result = check(sample);
  assert.equal(result.readyForHumanReview,true);
  assert.match(result.warnings.join(" "),/Human review is required/);
  assert.match(result.warnings.join(" "),/not been fetched/);
});
test("invalid input and blank template are rejected", () => {
  for(const value of ["not JSON","[]",QUESTION_DRAFT_TEMPLATE," ".repeat(DRAFT_MAX_CHARS+1)]) assert.equal(preflightQuestionDraft(value).readyForHumanReview,false);
});
test("rejects unsafe URLs, embedded credentials, absent evidence and duplicate sources", () => {
  for(const url of ["javascript:alert(1)","http://example.org","https://user:password@example.org/report","https://localhost"]) assert.equal(check({...sample,sources:[{...sample.sources[0],url}]}).readyForHumanReview,false);
  assert.equal(check({...sample,sources:[{...sample.sources[0],evidence:""}]}).readyForHumanReview,false);
  assert.equal(check({...sample,sources:[sample.sources[0],{...sample.sources[0],url:"https://example.org/report#same"}]}).readyForHumanReview,false);
});
test("publication, scoring and unknown fields are not accepted by a draft-only contract", () => {
  for (const key of ["verified","active","score","verification_status","source_id"]) assert.equal(check({...sample,[key]:true}).readyForHumanReview,false);
});
test("duplicate aliases and prompt answer leakage are flagged for review", () => {
  const result = check({...sample,aliases:["Example City"],prompt:"Was Example City the winning club?"});
  assert.equal(result.readyForHumanReview,true);
  assert.match(result.warnings.join(" "),/alias is equivalent/);
  assert.match(result.warnings.join(" "),/may reveal the answer/);
});

test("time-sensitive facts need an evidence date and clear scope",()=>{
  const draft={...sample,prompt:"Who is the current captain of the sample team?"};
  assert.equal(check(draft).readyForHumanReview,false);
  assert.equal(check({...draft,asOfDate:"2026-02-30"}).readyForHumanReview,false);
  const dated=check({...draft,asOfDate:"2026-12-09"});
  assert.equal(dated.readyForHumanReview,true);
  assert.match(dated.warnings.join(" "),/competition scope/);
});
test("reject private literal addresses and nonstandard source ports",()=>{
  for(const url of ["https://127.0.0.1/a","https://[::1]/a","https://host.local/a","https://example.org:8443/a"])
    assert.equal(check({...sample,sources:[{...sample.sources[0],url}]}).readyForHumanReview,false);
});
test("batch preflight detects duplicate prompts and conflicting keys",()=>{
  const report=value=>preflightQuestionBatch(JSON.stringify(value));
  assert.equal(report([sample]).readyForHumanReview,true);
  assert.match(report([sample,{...sample,canonicalAnswer:"Other City"}]).issues.join(" "),/conflicting answer keys/);
  assert.match(report([sample,{...sample,prompt:sample.prompt.toUpperCase()}]).issues.join(" "),/repeated prompt/);
  assert.equal(report(Array(21).fill(sample)).readyForHumanReview,false);
  assert.equal(report([]).readyForHumanReview,false);
  assert.equal(report([sample,{...sample,explanation:""}]).readyForHumanReview,false);
  assert.equal(report(sample).readyForHumanReview,true);
});

test("choice drafts require an offered unique canonical answer in both scoring engines",()=>{
 const choice={...sample,questionType:"single_choice",options:["Example City","Other City","Third City"]};
 assert.equal(check(choice).readyForHumanReview,true);
 for(const invalid of [{options:["Other City","Third City"]},{options:["Example City","example city"]},{aliases:["Other City"]},{options:["Example City","Example-City"]},{options:["Example City"]},{questionType:"typed_single"}])assert.equal(check({...choice,...invalid}).readyForHumanReview,false);
 assert.equal(preflightQuestionDraft(CHOICE_DRAFT_TEMPLATE).readyForHumanReview,false);
 assert.equal(check({...sample,canonicalAnswer:"19999",aliases:[],questionType:"single_choice",options:["19998","19999"]}).readyForHumanReview,true);
});
