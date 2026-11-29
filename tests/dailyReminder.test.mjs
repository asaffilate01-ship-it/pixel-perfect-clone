import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyReminder } from "../src/lib/dailyReminder.ts";
test("daily calendar reminder rolls to tomorrow after the selected local time", () => {
  const ics = dailyReminder("08:30", "https://example.test", new Date(2026, 11, 31, 9));
  assert.match(ics, /DTSTART:20270101T083000\r\n/);
  assert.match(ics, /RRULE:FREQ=DAILY\r\n/);
  assert.match(ics, /BEGIN:VALARM\r\n/);
  assert.throws(() => dailyReminder("24:15", "https://example.test"));
});
