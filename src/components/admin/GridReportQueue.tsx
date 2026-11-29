import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { checkGuess, fetchGridById } from "@/lib/fanzeno";
import { useAuth } from "@/hooks/useAuth";

type Decision = "accepted" | "rejected";
export function GridReportQueue() {
  const { user } = useAuth();
  const [filter, setFilter] = useState("open");
  const [selected, setSelected] = useState("");
  const client = useQueryClient();
  const key = ["staff-grid-reports", user?.id];
  const list = useQuery({
    queryKey: [...key, filter],
    queryFn: async () => {
      const { data } = await supabase
        .from("answer_reports")
        .select("id,grid_id,cell_index,guess,reason,created_at")
        .eq("status", filter)
        .order("created_at", { ascending: filter === "open" })
        .order("id")
        .limit(50)
        .throwOnError();
      return data;
    },
  });
  const report = list.data?.find((r) => r.id === selected);
  const details = useQuery({
    queryKey: [...key, "detail", selected],
    enabled: !!report,
    queryFn: async () => {
      if (
        !report?.grid_id ||
        report.cell_index == null ||
        report.cell_index < 0 ||
        report.cell_index > 8 ||
        !report.guess
      )
        return null;
      const grid = await fetchGridById(report.grid_id);
      if (!grid) return null;
      const match = await checkGuess({
        gridId: grid.id,
        cell: report.cell_index,
        guess: report.guess,
      });
      return {
        row: grid.rows[Math.floor(report.cell_index / 3)],
        col: grid.cols[report.cell_index % 3],
        match,
      };
    },
  });
  const decision = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Decision }) => {
      const { data } = await supabase
        .from("answer_reports")
        .update({ status })
        .eq("id", id)
        .eq("status", "open")
        .select("id")
        .throwOnError();
      if (!data.length) throw new Error("This report was already reviewed.");
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  return (
    <section className="panel p-4 sm:p-6">
      <h2 className="text-2xl">Grid answer reports</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Inspect the square and its current answer key before recording an editorial decision. Score
        adjustments are separate.
      </p>
      <label className="my-4 flex flex-wrap items-center gap-2">
        Report status
        <select
          className="min-h-11 rounded-lg border bg-background px-2"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelected("");
            decision.reset();
          }}
        >
          {["open", "accepted", "rejected"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      {list.isPending ? (
        <p role="status">Loading reports…</p>
      ) : list.isError ? (
        <Button onClick={() => void list.refetch()}>Retry reports</Button>
      ) : !list.data.length ? (
        <p>No {filter} reports.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.data.map((r) => (
            <li key={r.id} className="py-2">
              <button
                className="min-h-11 w-full break-words text-left text-primary"
                aria-expanded={r.id === selected}
                onClick={() => {
                  setSelected(r.id === selected ? "" : r.id);
                  decision.reset();
                }}
              >
                {r.guess || "Answer report"} ·{" "}
                {r.cell_index == null ? "Grid" : `Square ${r.cell_index + 1}`} ·{" "}
                {new Date(r.created_at).toLocaleDateString()}
              </button>
              {r.id === selected && (
                <div className="space-y-2 pb-3 text-sm">
                  <p className="break-words">{r.reason}</p>
                  {details.isPending ? (
                    <p>Checking the current key…</p>
                  ) : details.isError ? (
                    <Button onClick={() => void details.refetch()}>Retry answer check</Button>
                  ) : details.data ? (
                    <>
                      <strong>
                        {details.data.row} × {details.data.col}
                      </strong>
                      <p>
                        {details.data.match.accepted
                          ? `Currently accepted as ${details.data.match.athlete_name}.`
                          : "The current key rejects this answer."}
                      </p>
                    </>
                  ) : (
                    <p>Square details unavailable.</p>
                  )}
                  {filter === "open" && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={decision.isPending}
                        onClick={() => decision.mutate({ id: r.id, status: "accepted" })}
                      >
                        Accept report
                      </Button>
                      <Button
                        disabled={decision.isPending}
                        variant="outline"
                        onClick={() => decision.mutate({ id: r.id, status: "rejected" })}
                      >
                        Decline report
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {decision.isError && (
        <p role="alert">Couldn’t save the decision. Refresh the list and retry.</p>
      )}
    </section>
  );
}
