import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { reportSquare } from "@/lib/gridReports";
import { Button } from "@/components/ui/button";
import { optionalFieldsClient } from "@/lib/optionalDatabaseFields";

export const Route = createFileRoute("/_authenticated/answer-reviews")({
  validateSearch: (raw: Record<string, unknown>): { report?: string } => {
    const result = z.string().uuid().safeParse(raw["report"]);
    return result.success ? { report: result.data } : {};
  },
  head: () => ({
    meta: [
      { title: "Your answer reviews — Fanzeno" },
      { name: "description", content: "Track your reported grid answers and editorial review outcomes in Fanzeno." },
      { property: "og:title", content: "Your answer reviews — Fanzeno" },
      { property: "og:description", content: "Track your reported grid answers and editorial review outcomes in Fanzeno." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AnswerReviews,
});

const labels = {
  open: "Awaiting review",
  accepted: "Report accepted",
  rejected: "Report declined",
} as const;
type Filter = "all" | keyof typeof labels;
type Cursor = { id: string; created_at: string };

function AnswerReviews() {
  const { report: reportId } = Route.useSearch();
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const reports = useInfiniteQuery({
    queryKey: ["my-grid-reports", user?.id, "history", reportId ?? filter],
    enabled: !!user,
    initialPageParam: null as Cursor | null,
    queryFn: async ({ pageParam }) => {
      let query = optionalFieldsClient
        .from("answer_reports")
        .select("*,grids(sports(slug,name))")
        .eq("reporter_id", user!.id);
      if (reportId) query = query.eq("id", reportId);
      else if (filter !== "all") query = query.eq("status", filter);
      if (pageParam)
        query = query.or(
          `created_at.lt.${pageParam.created_at},and(created_at.eq.${pageParam.created_at},id.lt.${pageParam.id})`,
        );
      const { data } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(reportId ? 1 : 21)
        .throwOnError();
      const items = data.slice(0, 20);
      return { items, next: data.length > 20 ? items[19] : null };
    },
    getNextPageParam: (page) => page.next ?? undefined,
  });
  const items = reports.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link to="/profile" className="inline-flex min-h-11 items-center text-primary underline">
        Player dashboard
      </Link>
      <h1 className="mt-2 text-4xl">
        {reportId ? "Your answer review" : "Your answer reviews"}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Track the guesses you sent to the editorial team. A decision records the review outcome.
        Game scores are recorded separately.
      </p>
      {reportId ? (
        <Link
          to="/answer-reviews"
          search={{}}
          className="mt-3 inline-flex min-h-11 items-center text-primary underline"
        >
          View all answer reviews
        </Link>
      ) : (
        <label className="mt-5 flex flex-wrap items-center gap-2">
          Report status
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
            className="min-h-11 rounded-lg border bg-background px-3"
          >
            <option value="all">All reports</option>
            {Object.entries(labels).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {reports.isPending ? (
        <p role="status" className="mt-4">
          Loading reviews…
        </p>
      ) : reports.isError && !reports.isFetchNextPageError ? (
        <div role="alert" className="panel mt-4 p-4">
          Couldn’t load your answer reviews.{" "}
          <Button onClick={() => void reports.refetch()}>Retry</Button>
        </div>
      ) : !items.length ? (
        <p className="panel mt-4 p-4">
          {reportId
            ? "This report is unavailable for this account."
            : filter === "all"
              ? "You haven’t submitted an answer for review yet."
              : "No reports with this status."}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((report) => (
            <li key={report.id} className="panel p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="break-all text-xl">{report.guess || "Grid report"}</h2>
                <strong className="text-sm text-primary">
                  {labels[report.status as keyof typeof labels] ?? report.status}
                </strong>
              </div>
              <p className="mt-1 text-sm">
                {[
                  report.grids?.sports?.name,
                  report.cell_index != null ? `Square ${report.cell_index + 1}` : null,
                  new Date(report.created_at).toLocaleDateString(),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {report.reason.replace(/^Player requested review: /, "")}
              </p>
              {report.decision_note && (
                <div className="mt-3 rounded-lg border border-border p-3">
                  <h3 className="font-semibold">Editorial explanation</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{report.decision_note}</p>
                </div>
              )}
              {report.grid_id && report.grids?.sports && (
                <Link
                  className="mt-1 inline-flex min-h-11 items-center text-primary underline"
                  to="/play/$sport"
                  params={{ sport: report.grids.sports.slug }}
                  search={{ grid: report.grid_id, square: reportSquare((report.cell_index ?? -1) + 1) }}
                >
                  {reportSquare((report.cell_index ?? -1) + 1) ? "View reported square" : "Open puzzle"}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {reports.isFetchNextPageError && <p role="alert">Couldn’t load older reports.</p>}
      {reports.hasNextPage && (
        <Button
          variant="outline"
          className="mt-4 min-h-11"
          disabled={reports.isFetching}
          onClick={() => void reports.fetchNextPage({ cancelRefetch: false })}
        >
          {reports.isFetchingNextPage
            ? "Loading…"
            : reports.isFetchNextPageError
              ? "Retry older reports"
              : "Load older reports"}
        </Button>
      )}
    </div>
  );
}
