import type { Json } from "@/integrations/supabase/types";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { AthleteAutocomplete } from "@/components/game/AthleteAutocomplete";
import { supabase } from "@/integrations/supabase/client";
import {
  completeClues,
  dailySports,
  editorialDates,
  slotStatus,
  type DailySport,
} from "@/lib/editorialWeek";
import { fetchSports, type AthleteOption } from "@/lib/fanzeno";
import { toast } from "sonner";

const utcToday = () => new Date().toISOString().slice(0, 10);
const label = { football: "Football", cricket: "Cricket", nba: "NBA" };
const shortDate = (day: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));

async function fetchWeek(start: string, end: string) {
  const fields = "id, scheduled_for, published_at, sports!inner(slug)";
  const [grids, ladders] = await Promise.all([
    supabase
      .from("grids")
      .select(fields)
      .in("sports.slug", dailySports)
      .gte("scheduled_for", start)
      .lte("scheduled_for", end)
      .throwOnError(),
    supabase
      .from("clue_puzzles")
      .select(fields)
      .in("sports.slug", dailySports)
      .gte("scheduled_for", start)
      .lte("scheduled_for", end)
      .throwOnError(),
  ]);
  return { grids: grids.data, ladders: ladders.data };
}

export function EditorialCalendar() {
  const client = useQueryClient();
  const [today, setToday] = useState(utcToday);
  const [chosen, setChosen] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ sport: DailySport; day: string; id?: string } | null>(
    null,
  );
  useEffect(() => {
    const timer = setInterval(() => setToday(utcToday()), 30000);
    return () => clearInterval(timer);
  }, []);
  const days = editorialDates(today);
  const day = chosen && days.includes(chosen) ? chosen : today;
  const week = useQuery({
    queryKey: ["admin-editorial-week", today],
    queryFn: () => fetchWeek(today, days[6]!),
    refetchInterval: 60000,
  });
  const sports = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  const data = week.data;
  const published = (date: string) =>
    data
      ? [...data.grids, ...data.ladders].filter((r) => r.scheduled_for === date && r.published_at)
          .length
      : 0;
  return (
    <section className="panel mt-5 p-5" aria-labelledby="editorial-heading">
      <h2 id="editorial-heading" className="text-2xl">
        Seven-day publishing calendar
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        One grid and one clue ladder per sport each day. Dates use UTC.
      </p>
      {week.isPending && (
        <p role="status" className="mt-4">
          Loading the schedule…
        </p>
      )}
      {week.isError && (
        <Button variant="outline" className="mt-4" onClick={() => void week.refetch()}>
          Schedule unavailable · Retry
        </Button>
      )}
      {data && (
        <>
          <div
            className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
            role="group"
            aria-label="Calendar dates"
          >
            {days.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === day}
                onClick={() => {
                  setChosen(d);
                  setEditor(null);
                }}
                className="min-h-14 rounded-xl border bg-surface p-2 text-left aria-pressed:border-primary aria-pressed:text-primary"
              >
                <strong className="block text-sm">{shortDate(d)}</strong>
                <span className="text-xs">
                  {published(d)}/6 {d === today ? "published" : "scheduled"}
                </span>
              </button>
            ))}
          </div>
          {published(day) < 6 && (
            <p className="mb-3 text-sm text-gold" role="status">
              {6 - published(day)} of 6 slots still need content or publication for {shortDate(day)}
              .
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            {dailySports.map((sport) => {
              const match = (r: (typeof data.grids)[number]) =>
                r.sports.slug === sport && r.scheduled_for === day;
              const grid = data.grids.find(match),
                ladder = data.ladders.find(match);
              return (
                <article key={sport} className="rounded-xl border bg-surface-strong p-3">
                  <h3 className="text-xl">{label[sport]}</h3>
                  <p className="mt-2 text-sm">Daily grid · {slotStatus(grid, day, today)}</p>
                  <p className="text-sm">Clue ladder · {slotStatus(ladder, day, today)}</p>
                  {!ladder?.published_at && (
                    <button
                      className="mt-2 min-h-11 text-sm font-bold text-primary underline"
                      onClick={() => setEditor({ sport, day, ...(ladder && { id: ladder.id }) })}
                    >
                      {ladder ? "Review ladder" : "Create ladder"}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          {editor && editor.day === day && (
            <div className="mt-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xl">
                  {label[editor.sport]} ladder · {shortDate(day)}
                </h3>
                <Button variant="ghost" onClick={() => setEditor(null)}>
                  Close editor
                </Button>
              </div>
              {sports.isError ? (
                <Button variant="outline" onClick={() => void sports.refetch()}>
                  Retry sports
                </Button>
              ) : sports.data?.find((s) => s.slug === editor.sport) ? (
                <LadderEditor
                  key={editor.sport + day + (editor.id ?? "")}
                  sportId={sports.data.find((s) => s.slug === editor.sport)!.id}
                  day={day}
                  id={editor.id}
                  onSaved={() => {
                    setEditor(null);
                    void client.invalidateQueries({ queryKey: ["admin-editorial-week"] });
                  }}
                />
              ) : (
                <p role="status">
                  {sports.isPending ? "Loading sports…" : "This sport is unavailable."}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function LadderEditor({
  sportId,
  day,
  id,
  onSaved,
}: {
  sportId: string;
  day: string;
  id: string | undefined;
  onSaved: () => void;
}) {
  const draft = useQuery({
    queryKey: ["editorial-ladder", id],
    enabled: !!id,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const result = await supabase
        .from("clue_puzzles")
        .select("id, updated_at, clues_i18n, athletes!inner(id,name,verification_status)")
        .eq("id", id!)
        .eq("sport_id", sportId)
        .eq("scheduled_for", day)
        .is("published_at", null)
        .single()
        .throwOnError();
      return result.data;
    },
  });
  if (id && draft.isError)
    return <Button onClick={() => void draft.refetch()}>Draft unavailable · Retry</Button>;
  if (id && !draft.data) return <p role="status">Loading draft…</p>;
  const row = draft.data;
  const translations = row?.clues_i18n;
  const values =
    translations && typeof translations === "object" && !Array.isArray(translations)
      ? translations
      : {};
  const english = values["en"];
  return (
    <LadderForm
      sportId={sportId}
      day={day}
      id={id}
      updated={row?.updated_at}
      initialName={row?.athletes.name ?? ""}
      initialAthlete={row?.athletes.verification_status === "verified" ? row.athletes.id : ""}
      initialClues={Array.from({ length: 5 }, (_, i) =>
        Array.isArray(english) && typeof english[i] === "string" ? (english[i] as string) : "",
      )}
      translations={values}
      onSaved={onSaved}
    />
  );
}

function LadderForm(props: {
  sportId: string;
  day: string;
  id: string | undefined;
  updated: string | undefined;
  initialName: string;
  initialAthlete: string;
  initialClues: string[];
  translations: { [key: string]: Json | undefined };
  onSaved: () => void;
}) {
  const [originalVersion] = useState(props.updated);
  const [name, setName] = useState(props.initialName);
  const [athlete, setAthlete] = useState(props.initialAthlete);
  const [clues, setClues] = useState(props.initialClues);
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const select = (a: AthleteOption) => {
    if (a.verified) {
      setName(a.name);
      setAthlete(a.id);
    }
  };
  async function save(publish: boolean) {
    if (busy || !athlete || !completeClues(clues)) return;
    setBusy(true);
    try {
      const payload = {
        answer_athlete_id: athlete,
        clues_i18n: { ...props.translations, en: clues.map((c) => c.trim()) },
        published_at: publish ? new Date().toISOString() : null,
      };
      const result = props.id
        ? await supabase
            .from("clue_puzzles")
            .update(payload)
            .eq("id", props.id)
            .eq("updated_at", originalVersion!)
            .is("published_at", null)
            .eq("scheduled_for", props.day)
            .select("id")
            .maybeSingle()
        : await supabase
            .from("clue_puzzles")
            .insert({ ...payload, sport_id: props.sportId, scheduled_for: props.day })
            .select("id")
            .single();
      if (result.error)
        throw new Error(
          result.error.code === "23505"
            ? "A ladder already occupies this slot. Close the editor and review the existing draft."
            : result.error.message,
        );
      if (!result.data)
        throw new Error(
          "Another editor changed this draft. Close and reopen it to review the latest version.",
        );
      toast.success(publish ? "Ladder approved for its scheduled day." : "Ladder draft saved.");
      client.removeQueries({ queryKey: ["editorial-ladder", props.id], exact: true });
      props.onSaved();
    } catch (error) {
      void client.invalidateQueries({ queryKey: ["admin-editorial-week"] });
      toast.error(error instanceof Error ? error.message : "Could not save ladder.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="mt-3 grid gap-3">
      <div>
        <p className="mb-1 text-sm font-semibold">Answer athlete</p>
        <AthleteAutocomplete
          sportId={props.sportId}
          value={name}
          placeholder="Search verified athletes"
          onChange={(s) => {
            setName(s);
            setAthlete("");
          }}
          onSelect={select}
        />
      </div>
      {clues.map((clue, i) => (
        <label key={i} className="grid gap-1 text-sm">
          Clue {i + 1}
          {i === 0 ? " · hardest" : i === 4 ? " · easiest" : ""}
          <input
            className="min-h-11 rounded-md border bg-surface px-3"
            value={clue}
            onChange={(e) => setClues(clues.map((c, j) => (j === i ? e.target.value : c)))}
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!athlete || !completeClues(clues) || busy}
          onClick={() => void save(false)}
        >
          Save draft
        </Button>
        {props.id && (
          <Button
            variant="outline"
            disabled={!athlete || !completeClues(clues) || busy}
            onClick={() => void save(true)}
          >
            Approve for publication
          </Button>
        )}
      </div>
    </fieldset>
  );
}
