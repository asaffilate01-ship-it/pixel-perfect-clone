import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailyReminder } from "@/lib/dailyReminder";

export function DailyReminder() {
  const [time, setTime] = useState("18:00");
  const [downloaded, setDownloaded] = useState(false);
  function download() {
    const file = new Blob([dailyReminder(time, window.location.origin)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fanzeno-daily-grid.ics";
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
        Add a recurring ten-minute game to your calendar. Choose a local time.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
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
