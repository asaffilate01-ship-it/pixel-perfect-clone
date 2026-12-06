import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailySports, type DailySport } from "@/lib/editorialWeek";
import { useQuizPrefs } from "@/lib/quizPrefs";
import { dailyReminder, reminderSportNames, type ReminderDays } from "@/lib/dailyReminder";

export function DailyReminder() {
  const { prefs } = useQuizPrefs();
  const [selectedSport, setSelectedSport] = useState<DailySport | null>(null);
  const sport = selectedSport ?? dailySports.find((s) => s === prefs.sport) ?? "football";
  const [days, setDays] = useState<ReminderDays>("daily");
  const [time, setTime] = useState("18:00");
  const [downloaded, setDownloaded] = useState(false);
  function download() {
    const file = new Blob(
      [dailyReminder(time, window.location.origin, new Date(), { sport, days })],
      {
        type: "text/calendar;charset=utf-8",
      },
    );
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fanzeno-${sport}-grid.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    setDownloaded(true);
  }
  return (
    <section className="panel mt-6 p-5" aria-labelledby="reminder-heading">
      <h2 id="reminder-heading" className="text-2xl">
        Daily play reminder
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Choose when to play. Your calendar reminder opens the selected sport’s daily grid.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-bold">
          Sport
          <select
            className="min-h-11 rounded-md border bg-surface px-3 text-base"
            value={sport}
            onChange={(e) => {
              setSelectedSport(e.target.value as DailySport);
              setDownloaded(false);
            }}
          >
            {dailySports.map((s) => (
              <option key={s} value={s}>
                {reminderSportNames[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Repeat
          <select
            className="min-h-11 rounded-md border bg-surface px-3 text-base"
            value={days}
            onChange={(e) => {
              setDays(e.target.value as ReminderDays);
              setDownloaded(false);
            }}
          >
            <option value="daily">Every day</option>
            <option value="weekdays">Monday to Friday</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Local time
          <input
            className="min-h-11 rounded-md border bg-surface px-3 text-base"
            type="time"
            required
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              setDownloaded(false);
            }}
          />
        </label>
        <Button className="min-h-11" disabled={!time} onClick={download}>
          <CalendarDays />
          Add to calendar
        </Button>
      </div>
      {downloaded && (
        <p role="status" className="mt-3 text-sm text-primary">
          Open the calendar file and save the event. You can change or remove it in your calendar.
        </p>
      )}
    </section>
  );
}
