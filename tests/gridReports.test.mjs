import { test } from "node:test";
import assert from "node:assert/strict";
import { gridReportReason, gridReportId, rejectedGuesses, reportSquare } from "../src/lib/gridReports.ts";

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

test("review links accept only whole display squares 1 through 9", () => {
  for (let n = 1; n <= 9; n++) {
    assert.equal(reportSquare(n), n);
    assert.equal(reportSquare(String(n)), n);
  }
  for (const input of [null, true, [], 0, -1, 10, 1.5, "03", "1e0", ""])
    assert.equal(reportSquare(input), undefined);
});

test("equivalent submitted spellings produce one review option per cell", async () => {
  const board = [{ status: "wrong", guess: "Drogba" }, { status: "wrong", guess: "Drogba" }];
  assert.deepEqual(rejectedGuesses(board, { 0: ["Ｄrogba", " DROGBA "] }), [
    { cell: 0, guess: "Ｄrogba" }, { cell: 1, guess: "Drogba" }
  ]);
  assert.equal(await gridReportId("p", "g", 0, "Ｄrogba"), await gridReportId("p", "g", 0, "Drogba"));
});

test("editorial reports retain both criteria with or without a player note", () => {
  const base = "Player requested review: Chelsea × Champions League winner";
  const reason = note => gridReportReason("Chelsea", "Champions League winner", note);
  assert.equal(reason("  "), base);
  assert.equal(reason("  See the 2012 final.  "), base + "\n\nPlayer note: See the 2012 final.");
  assert.equal(reason("x".repeat(550)), base + "\n\nPlayer note: " + "x".repeat(500));
});
