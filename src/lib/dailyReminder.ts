/** A floating local start follows the player's chosen wall-clock time across DST. */
export function dailyReminder(time: string, origin: string, now = new Date()) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Choose a valid time");
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hours!, minutes!, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  const pad = (v: number) => String(v).padStart(2, "0");
  const start = `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}T${time.replace(":", "")}00`;
  const site = new URL(origin);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fanzeno//Daily Grid//EN",
    "BEGIN:VEVENT",
    `UID:daily-grid@${site.hostname}`,
    `DTSTAMP:${now
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "")}`,
    `DTSTART:${start}`,
    "DURATION:PT10M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:Play the Fanzeno daily grid",
    `URL:${site.origin}/`,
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
