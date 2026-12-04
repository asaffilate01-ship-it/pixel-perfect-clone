import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { gridReportId, gridReportReason, reportGuessKey, reviewNoteLimit } from "@/lib/gridReports";
import type { GridPuzzle } from "@/lib/fanzeno";

export function GridAnswerReport({
  grid,
  userId,
  attempts,
}: {
  grid: GridPuzzle;
  userId: string;
  attempts: { cell: number; guess: string }[];
}) {
  const [selection, setSelection] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const key = ["my-grid-reports", userId, grid.id];
  const reports = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data } = await supabase
        .from("answer_reports")
        .select("id,cell_index,guess,status")
        .eq("reporter_id", userId)
        .eq("grid_id", grid.id)
        .throwOnError();
      return data;
    },
  });
  const value = (a: (typeof attempts)[number]) => JSON.stringify([a.cell, a.guess]);
  const selected = attempts.find((a) => value(a) === selection) ?? attempts[0]!;
  const selectedKey = value(selected);
  const note = notes[selectedKey] ?? "";
  const previous = reports.data?.find(
    (r) =>
      r.cell_index === selected.cell &&
      r.guess != null && reportGuessKey(r.guess) === reportGuessKey(selected.guess),
  );
  const submit = useMutation({
    mutationFn: async () => {
      const { cell, guess } = selected;
      const id = await gridReportId(userId, grid.id, cell, guess);
      await supabase
        .from("answer_reports")
        .upsert(
          {
            id,
            reporter_id: userId,
            grid_id: grid.id,
            cell_index: cell,
            guess,
            reason: gridReportReason(grid.rows[Math.floor(cell / 3)]!, grid.cols[cell % 3]!, note),
          },
          { onConflict: "id", ignoreDuplicates: true },
        )
        .throwOnError();
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-grid-reports", userId] }),
  });
  return (
    <details className="panel mt-4 p-4">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        Request an answer review
      </summary>
      <p className="mb-3 text-sm text-muted-foreground">
        Think a name fits both criteria? Send the square and your guess to the editorial team.
      </p>
      <label className="grid gap-1 text-sm">
        Submitted answer
        <select
          className="min-h-11 w-full rounded-lg border bg-background px-2"
          value={value(selected)}
          disabled={submit.isPending}
          onChange={(e) => {
            setSelection(e.target.value);
            submit.reset();
          }}
        >
          {attempts.map((a) => (
            <option key={value(a)} value={value(a)}>
              Square {a.cell + 1} · {a.guess}
            </option>
          ))}
        </select>
      </label>
      <p className="my-2 text-sm">
        {grid.rows[Math.floor(selected.cell / 3)]} × {grid.cols[selected.cell % 3]}
      </p>
      {reports.isSuccess && !previous && (
        <label className="mb-3 grid gap-1 text-sm font-semibold">
          Why does this answer fit? (optional)
          <textarea
            rows={3}
            maxLength={reviewNoteLimit}
            disabled={submit.isPending}
            value={note}
            onChange={(e) => {
              const text = e.target.value;
              setNotes((drafts) => ({ ...drafts, [selectedKey]: text }));
            }}
            className="rounded-lg border bg-background px-3 py-2 text-base font-normal"
          />
          <span className="text-xs font-normal text-muted-foreground">
            Include a season, event or source that helps the editor check your answer. {note.length}/{reviewNoteLimit}
          </span>
        </label>
      )}
      {reports.isError ? (
        <Button variant="outline" onClick={() => void reports.refetch()}>
          Retry review status
        </Button>
      ) : previous ? (
        <p role="status">
          {previous.status === "open"
            ? "Submitted for editorial review."
            : previous.status === "accepted"
              ? "Staff accepted this report."
              : "Staff declined this report."}
        </p>
      ) : (
        <Button disabled={reports.isPending || submit.isPending} onClick={() => submit.mutate()}>
          {submit.isPending ? "Sending…" : "Send for review"}
        </Button>
      )}
      {previous && (
        <Link
          className="inline-flex min-h-11 items-center text-primary underline"
          to="/answer-reviews"
          search={{ report: previous.id }}
        >
          View this answer review
        </Link>
      )}
      {submit.isError && <p role="alert">Couldn’t confirm submission. You can safely retry.</p>}
    </details>
  );
}
