import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyReminder } from "../src/lib/dailyReminder.ts";
test("daily calendar reminder rolls to tomorrow after the selected local time", () => {
  const ics = dailyReminder("08:30", "https://example.test", new Date(2026, 11, 31, 9));
  assert.match(ics, /DTSTART:20270101T083000\r\n/);
  assert.match(ics, /RRULE:FREQ=DAILY\r\n/);
  assert.match(ics, /BEGIN:VALARM\r\n/);
  assert.throws(() => dailyReminder("24:15", "https://example.test"));
  assert.throws(() => dailyReminder("08:30", "https://example.test", new Date(NaN)));
});

test("weekday reminder starts on the next eligible day and opens the selected daily grid", () => {
  for (const [now, first] of [
    [new Date(2027, 0, 1, 8), "20270101"],
    [new Date(2027, 0, 1, 9), "20270104"],
    [new Date(2027, 0, 2, 7), "20270104"],
    [new Date(2027, 0, 3, 23), "20270104"],
  ]) {
    const ics = dailyReminder("08:30", "https://example.test", now, {
      sport: "cricket",
      days: "weekdays",
    });
    assert.ok(ics.includes("DTSTART:" + first + "T083000\r\n"));
    assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR\r\n"));
    assert.ok(ics.includes("URL:https://example.test/play/cricket\r\n"));
  }
});
test("sport calendars have separate stable event IDs including the original football ID", () => {
  for (const sport of ["football", "cricket", "nba"]) {
    const file = dailyReminder("19:00", "https://example.test", new Date(), { sport });
    assert.ok(
      file.includes(
        "UID:daily-grid" + (sport === "football" ? "" : "-" + sport) + "@example.test\r\n",
      ),
    );
  }
});
