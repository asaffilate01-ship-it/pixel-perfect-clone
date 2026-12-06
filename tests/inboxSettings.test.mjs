import assert from "node:assert/strict";
import test from "node:test";
import { inboxSearch, supportsMatchResults } from "../src/lib/inboxSettings.ts";

test("inbox links accept supported filters and recover to all alerts", () => {
  for (const filter of ["turn", "room", "result", "reviews", "unread"]) {
    assert.deepEqual(inboxSearch({ filter }), { filter });
  }
  for (const filter of ["all", "bogus", undefined, ["result"]]) {
    assert.deepEqual(inboxSearch({ filter }), {});
  }
});

test("existing preference rows identify the schema without a second request", async () => {
  const unexpected = () => assert.fail("unexpected probe");
  assert.equal(await supportsMatchResults({ match_results: false }, unexpected), true);
  assert.equal(await supportsMatchResults({ match_turns: true }, unexpected), false);
});

test("first-time users receive controls supported by the deployed schema", async () => {
  assert.equal(await supportsMatchResults(null, async () => ({ error: null })), true);
  for (const code of ["42703", "PGRST204"]) {
    const error = { code, message: "column notification_preferences.match_results does not exist" };
    assert.equal(await supportsMatchResults(null, async () => ({ error })), false);
  }
});

test("unrelated failures reach the retry state", async () => {
  for (const error of [
    { code: "42501", message: "permission denied" },
    { code: "42703", message: "column user_id does not exist" },
  ]) {
    await assert.rejects(
      supportsMatchResults(null, async () => ({ error })),
      (e) => e === error,
    );
  }
});
