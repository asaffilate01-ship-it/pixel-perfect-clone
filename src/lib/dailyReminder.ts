import type { DailySport } from "./editorialWeek";

export const reminderSportNames: Record<DailySport, string> = {
  football: "Football",
  cricket: "Cricket",
  nba: "NBA",
};
export type ReminderDays = "daily" | "weekdays";

/** A floating local start follows the player's chosen wall-clock time across DST. */
export function dailyReminder(
  time: string,
  origin: string,
  now = new Date(),
  { sport = "football", days = "daily" }: { sport?: DailySport; days?: ReminderDays } = {},
) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Choose a valid time");
  if (!Number.isFinite(now.getTime())) throw new Error("Choose a valid start date");
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hours!, minutes!, 0, 0);
  // Skip a missing wall-clock time during the spring clock change.
  while (
    next <= now ||
    next.getHours() !== hours ||
    next.getMinutes() !== minutes ||
    (days === "weekdays" && (next.getDay() === 0 || next.getDay() === 6))
  ) {
    next.setDate(next.getDate() + 1);
    next.setHours(hours!, minutes!, 0, 0);
  }
  const pad = (v: number) => String(v).padStart(2, "0");
  const start = `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}T${time.replace(":", "")}00`;
  const site = new URL(origin);
  const playUrl = new URL("/play/" + sport, site.origin).href;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fanzeno//Daily Grid//EN",
    "BEGIN:VEVENT",
    `UID:daily-grid${sport === "football" ? "" : "-" + sport}@${site.hostname}`,
    `DTSTAMP:${now
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "")}`,
    `DTSTART:${start}`,
    "DURATION:PT10M",
    days === "weekdays" ? "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" : "RRULE:FREQ=DAILY",
    `SUMMARY:Fanzeno daily grid - ${reminderSportNames[sport]}`,
    `DESCRIPTION:Open your daily grid: ${playUrl}`,
    `URL:${playUrl}`,
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Time for your Fanzeno grid",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
