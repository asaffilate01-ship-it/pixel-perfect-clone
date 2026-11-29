import { test } from "node:test";
import assert from "node:assert/strict";
import { gridReportId, rejectedGuesses } from "../src/lib/gridReports.ts";

test("saved and battle rejections remain associated with the right square", () => {
  assert.deepEqual(
    rejectedGuesses(
      [
        { status: "wrong", guess: "Drogba" },
        { status: "correct", guess: "Terry" },
      ],
      { 0: ["Drogba"], 1: ["Lampard"] },
    ),
    [
      { cell: 0, guess: "Drogba" },
      { cell: 1, guess: "Lampard" },
    ],
  );
});
test("report retries share an id only for the same player, guess and square", async () => {
  const key = await gridReportId("p", "g", 0, "Drogba");
  assert.equal(await gridReportId("p", "g", 0, " DROGBA "), key);
  assert.match(key, /^[a-f0-9-]{36}$/);
  for (const args of [
    ["q", "g", 0, "Drogba"],
    ["p", "h", 0, "Drogba"],
    ["p", "g", 1, "Drogba"],
    ["p", "g", 0, "Terry"],
  ])
    assert.notEqual(await gridReportId(...args), key);
});
