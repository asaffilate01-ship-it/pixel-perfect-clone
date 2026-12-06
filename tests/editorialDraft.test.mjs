import { test } from "node:test";
import assert from "node:assert/strict";
import { preflightQuestionDraft, QUESTION_DRAFT_TEMPLATE, DRAFT_MAX_CHARS } from "../src/lib/editorialDraft.ts";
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
