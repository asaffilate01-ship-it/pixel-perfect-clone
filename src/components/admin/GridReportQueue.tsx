import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { optionalFieldsClient } from "@/lib/optionalDatabaseFields";
import { checkGuess, fetchGridById } from "@/lib/fanzeno";
import { useAuth } from "@/hooks/useAuth";

type Decision = "accepted" | "rejected";
export function GridReportQueue() {
  const { user } = useAuth();
  const [filter, setFilter] = useState("open");
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState("");
  const client = useQueryClient();
  const key = ["staff-grid-reports", user?.id];
  const ascending = filter === "open";
  const list = useInfiniteQuery({
    queryKey: [...key, filter],
    initialPageParam: null as { id: string; created_at: string } | null,
    queryFn: async ({ pageParam }) => {
      let query = optionalFieldsClient
        .from("answer_reports")
        .select("*")
        .eq("status", filter);
      if (pageParam) {
        const op = ascending ? "gt" : "lt";
        query = query.or(
          `created_at.${op}.${pageParam.created_at},and(created_at.eq.${pageParam.created_at},id.${op}.${pageParam.id})`,
        );
      }
      const { data } = await query
        .order("created_at", { ascending })
        .order("id", { ascending })
        .limit(26)
        .throwOnError();
      const items = data.slice(0, 25);
      return { items, next: data.length > 25 ? items[24] : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const report = items.find((r) => r.id === selected);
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
        sport: grid.sport.slug,
        row: grid.rows[Math.floor(report.cell_index / 3)],
        col: grid.cols[report.cell_index % 3],
        match,
      };
    },
  });
  const decision = useMutation({
    mutationFn: async ({ id, status, note }: { id: string; status: Decision; note: string }) => {
      const { data } = await optionalFieldsClient
        .from("answer_reports")
        .update(note.trim() ? { status, decision_note: note.trim() } : { status })
        .eq("id", id)
        .eq("status", "open")
        .select("id")
        .throwOnError();
      if (!data.length) throw new Error("This report was already reviewed.");
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-grid-reports", user?.id] }),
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
            setNote("");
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
      ) : list.isError && !list.isFetchNextPageError ? (
        <Button onClick={() => void list.refetch()}>Retry reports</Button>
      ) : !items.length ? (
        <p>No {filter} reports.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((r) => (
            <li key={r.id} className="py-2">
              <button
                className="min-h-11 w-full break-words text-left text-primary"
                aria-expanded={r.id === selected}
                onClick={() => {
                  setNote("");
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
                  <p className="whitespace-pre-wrap break-words">{r.reason}</p>
                  {details.isPending ? (
                    <p>Checking the current key…</p>
                  ) : details.isError ? (
                    <Button onClick={() => void details.refetch()}>Retry answer check</Button>
                  ) : details.data ? (
                    <>
                      <strong>
                        {details.data.row} × {details.data.col}
                      </strong>
                      {r.grid_id && r.cell_index != null && (
                        <Link className="flex min-h-11 items-center text-primary underline" to="/play/$sport"
                          params={{ sport: details.data.sport }} search={{ grid: r.grid_id, square: r.cell_index + 1 }}>
                          Open reported square
                        </Link>
                      )}
                      <p>
                        {details.data.match.accepted
                          ? `Currently accepted as ${details.data.match.athlete_name}.`
                          : "The current key rejects this answer."}
                      </p>
                    </>
                  ) : (
                    <p>Square details unavailable.</p>
                  )}
                  {report?.grid_id &&
                    report.cell_index != null &&
                    details.data &&
                    !details.data.match.accepted && (
                      <NameCheck
                        key={report.id}
                        gridId={report.grid_id}
                        cell={report.cell_index}
                        guess={report.guess ?? ""}
                      />
                    )}
                  {r.decision_note && <p className="whitespace-pre-wrap break-words">Editorial explanation · {r.decision_note}</p>}
                  {filter === "open" && Object.hasOwn(r, "decision_note") && (
                    <label className="grid gap-1">
                      Explanation for the player (optional)
                      <textarea className="min-h-20 w-full rounded-lg border bg-background p-2" maxLength={600}
                        value={note} disabled={decision.isPending} onChange={e => setNote(e.target.value)} />
                    </label>
                  )}
                  {filter === "open" && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={decision.isPending}
                        onClick={() => decision.mutate({ id: r.id, status: "accepted", note })}
                      >
                        Accept report
                      </Button>
                      <Button
                        disabled={decision.isPending}
                        variant="outline"
                        onClick={() => decision.mutate({ id: r.id, status: "rejected", note })}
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
      {list.isFetchNextPageError && <p role="alert">Couldn’t load the next page of reports.</p>}
      {list.hasNextPage && (
        <Button
          className="mt-4 min-h-11"
          variant="outline"
          disabled={list.isFetching}
          onClick={() => void list.fetchNextPage({ cancelRefetch: false })}
        >
          {list.isFetchingNextPage
            ? "Loading reports…"
            : list.isFetchNextPageError
              ? "Retry next page"
              : "Load more reports"}
        </Button>
      )}
      {decision.isError && (
        <p role="alert">Couldn’t save the decision. Refresh the list and retry.</p>
      )}
    </section>
  );
}

function NameCheck({ gridId, cell, guess }: { gridId: string; cell: number; guess: string }) {
  const [name, setName] = useState("");
  const probe = useMutation({
    mutationFn: async (candidate: string) => {
      const result = await checkGuess({ gridId, cell, guess: candidate });
      return { candidate, result };
    },
  });
  const candidate = name.trim();
  return (
    <form
      className="space-y-2 rounded-lg border border-border bg-background/60 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (candidate && !probe.isPending) probe.mutate(candidate);
      }}
    >
      <label className="grid gap-1 font-semibold">
        Check a full athlete name
        <input
          className="min-h-11 min-w-0 rounded-lg border bg-background px-3 font-normal"
          value={name}
          maxLength={150}
          required
          disabled={probe.isPending}
          onChange={(e) => {
            setName(e.target.value);
            probe.reset();
          }}
        />
      </label>
      <Button
        type="submit"
        className="min-h-11"
        variant="outline"
        disabled={
          !candidate || probe.isPending || candidate.toLowerCase() === guess.trim().toLowerCase()
        }
      >
        {probe.isPending ? "Checking…" : "Compare with submitted guess"}
      </Button>
      {probe.isError && <p role="alert">The comparison could not be completed. Retry the check.</p>}
      {probe.data && (
        <p role="status" className="break-words">
          {probe.data.result.accepted
            ? `“${probe.data.candidate}” is accepted as ${probe.data.result.athlete_name ?? probe.data.candidate}. Check whether “${guess}” should be a recognised alias.`
            : `The scorer also rejects “${probe.data.candidate}”. Check the athlete’s eligibility for both criteria and the square’s answer key.`}
        </p>
      )}
    </form>
  );
}
