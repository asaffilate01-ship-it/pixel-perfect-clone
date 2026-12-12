import { test } from "node:test";
import assert from "node:assert/strict";
import { projectKnockout } from "../src/lib/knockoutResults.ts";
const members = n => Array.from({ length: n }, (_, i) => `member-${i+1}`);
const room = n => `00000000-0000-4000-8000-${n.toString(16).padStart(12,"0")}`;
const result = (match, n, winner = match.home) => ({ fixtureId: match.id, roomId: room(n), home: match.home, away: match.away, winner });
const ready = view => view.rounds.flat().filter(m => m.status === "ready");
test("all roster sizes advance only verified winners and complete after n-1 actual matches", () => {
  for (let n = 2; n <= 16; n++) {
    const roster = members(n), receipts = [];
    let view = projectKnockout(roster, receipts);
    assert.equal(view.champion, null);
    assert.equal(view.rounds.flat().filter(m => m.status === "bye").length, 2 ** Math.ceil(Math.log2(n)) - n);
    while (receipts.length < n - 1) {
      const playable = ready(view); assert.ok(playable.length);
      for (const m of playable) receipts.push(result(m, receipts.length + 1, m.away));
      view = projectKnockout(roster, receipts);
      assert.ok(view); assert.equal(view.settled, receipts.length);
      if (receipts.length < n - 1) assert.equal(view.champion, null);
    }
    assert.equal(view.total, n - 1); assert.ok(roster.includes(view.champion));
    assert.equal(view.rounds.at(-1)[0].winner, view.champion);
    assert.deepEqual(projectKnockout(roster, [...receipts].reverse()), view);
  }
});
test("forged, duplicate, premature, bye and unknown results fail closed", () => {
  const roster = members(5), initial = projectKnockout(roster, []), m = ready(initial)[0], good = result(m, 1);
  const after = projectKnockout(roster, [good]); assert.ok(after);
  const next = ready(after)[0]; assert.ok(next);
  const bye = initial.rounds[0].find(x => x.status === "bye");
  const bad = [[good, good], [good, result(next, 1)], [{...good, winner:"outsider"}], [{...good, home:good.away, away:good.home}], [{...good, fixtureId:"k4-m8"}], [{...good, fixtureId:"k3-m1"}], [{...good, fixtureId:bye.id}], [{...good, roomId:room(1)+"\n"}], [{...good, roomId:room(15).toUpperCase()}], [{...good, extra:"email"}], [null], ["receipt"], null, {}, Array(6).fill(good)];
  for (const receipts of bad) assert.equal(projectKnockout(roster, receipts), null);
});
test("invalid roster IDs, duplicates and out-of-range sizes do not produce a bracket", () => {
  for (const roster of [[],["a"],["a","a"],["a"," b"],["a",null],["a",""] ,members(17),["a",,],null]) assert.equal(projectKnockout(roster, []), null);
});
