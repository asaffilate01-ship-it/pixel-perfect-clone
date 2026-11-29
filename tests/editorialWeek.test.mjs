import { test } from "node:test";
import assert from "node:assert/strict";
import { editorialDates, slotStatus, completeClues } from "../src/lib/editorialWeek.ts";
test("calendar crosses year end with seven UTC dates", () => {
  const dates = editorialDates("2026-12-29");
  assert.equal(dates.length, 7);
  assert.equal(dates[6], "2027-01-04");
});
test("editorial slots distinguish absent, draft, released and scheduled", () => {
  const today = "2026-11-29",
    published = { published_at: "2026-11-28T10:00:00Z" };
  assert.equal(slotStatus(undefined, today, today), "Missing");
  assert.equal(slotStatus({ published_at: null }, today, today), "Draft");
  assert.equal(slotStatus(published, today, today), "Published");
  assert.equal(slotStatus(published, "2026-11-30", today), "Scheduled");
});
test("a ladder requires five different nonblank clues", () => {
  assert.ok(completeClues(["one", "two", "three", "four", "five"]));
  for (const clues of [["one"], ["1", "2", "3", "4", " "], ["One", " one ", "3", "4", "5"]])
    assert.equal(completeClues(clues), false);
});
