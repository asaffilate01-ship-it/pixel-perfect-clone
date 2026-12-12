import { test } from "node:test";
import assert from "node:assert/strict";
import { changeCompetition, changeSport, clubAnchor, gridSportOrDefault, isGridSport, mobileSection, parseRoomLaunch, roomReturnPath } from "../src/lib/playerJourney.ts";

const preferences = { sport: "football", competitionId: "prem", competitionName: "Premier League", team: { id: "club", name: "Club" }, person: { id: "athlete", name: "Athlete" }, era: "2010", focus: "Mixed" };

test("changing sport clears only incompatible scope and never mutates preferences", () => {
  assert.deepEqual(changeSport(preferences, "cricket"), { ...preferences, sport: "cricket", competitionId: null, competitionName: null, team: null, person: null });
  assert.equal(preferences.competitionId, "prem");
  assert.equal(changeSport(preferences, "football"), preferences);
});

test("changing competition clears the old entities, reselecting it preserves them", () => {
  assert.deepEqual(changeCompetition(preferences, "cup", "Cup"), { ...preferences, competitionId: "cup", competitionName: "Cup", team: null, person: null });
  assert.deepEqual(changeCompetition(preferences, null, null), { ...preferences, competitionId: null, competitionName: null, team: null, person: null });
  assert.deepEqual(changeCompetition(preferences, "prem", "Premier League"), preferences);
});

test("grid routing respects supported sport and explicitly falls back for other sports", () => {
  for (const sport of ["football", "cricket", "nba"]) { assert.equal(isGridSport(sport), true); assert.equal(gridSportOrDefault(sport), sport); }
  assert.equal(isGridSport("rugby"), false);
  assert.equal(gridSportOrDefault("rugby"), "football");
});

test("room launch accepts valid deep-link sport and difficulty only", () => {
  assert.deepEqual(parseRoomLaunch({ sport: "cricket", difficulty: 3 }), { sport: "cricket", difficulty: 3 });
  assert.deepEqual(parseRoomLaunch({ sport: "ice-hockey", difficulty: "4" }), { sport: "ice-hockey", difficulty: 4 });
  assert.deepEqual(parseRoomLaunch({ sport: "../admin", difficulty: 99 }), {});
  assert.deepEqual(parseRoomLaunch({ sport: {}, difficulty: true }), {});
  assert.deepEqual(parseRoomLaunch({ sport: "nba", difficulty: "1e0" }), { sport: "nba" });
});

test("mobile route ownership is exclusive and works for nested player pages", () => {
  for (const [path, section] of [["/", "home"], ["/play/cricket", "home"], ["/modes/nba", "home"], ["/clue/football", "home"], ["/endless/nba", "home"], ["/arcade", "arcade"], ["/arcade/connect-four", "arcade"], ["/arcade/rooms/abc", "compete"], ["/arcade/rooms/", "compete"], ["/leaderboard", "more"], ["/practice/training.html", "arcade"], ["/profile", "more"], ["/notifications", "more"], ["/compete", "compete"], ["/competitions", "compete"], ["/arcade-other", "more"]]) assert.equal(mobileSection(path), section, path);
});

test("sign-in continuation preserves the chosen setup and safely encodes invitation input", () => {
  assert.equal(roomReturnPath("nba", 4, " fz-9k2p "), "/arcade/rooms?sport=nba&difficulty=4&code=FZ-9K2P");
  assert.equal(roomReturnPath("../admin", 0, ""), "/arcade/rooms");
  assert.equal(roomReturnPath("cricket", 2, "&next=/"), "/arcade/rooms?sport=cricket&difficulty=2&code=%26NEXT%3D%2F");
});

test("club navigation recognises only explicit public section anchors, not invitation fragments", () => {
  for (const hash of ["private-clubs", "#private-clubs", "private-connections", "#private-connections"]) {
    assert.ok(clubAnchor(hash));
    assert.equal(mobileSection("/compete", hash), "clubs");
    assert.equal(mobileSection("/arcade/rooms/abc", hash), "compete");
    assert.equal(mobileSection("/", hash), "home");
  }
  for (const hash of ["", "group-race", "private-tactical", "invite=abc", "private-clubs?invite=abc", "#private-clubs%20", "PRIVATE-CLUBS", "#private-clubs\n", null, {}]) {
    assert.equal(clubAnchor(hash), undefined);
    assert.equal(mobileSection("/compete", hash), "compete");
  }
});
