import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const pageSize = 9;
const formatDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function DailyGridArchive({
  sport,
  name,
  gridId,
  specific,
}: {
  sport: string;
  name: string;
  gridId: string;
  specific: boolean;
}) {
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const archive = useInfiniteQuery({
    queryKey: ["daily-grid-archive", sport, today],
    enabled: open,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from("grids")
        .select("id,scheduled_for,sports!inner(slug)")
        .eq("sports.slug", sport)
        .lte("published_at", new Date().toISOString())
        .lte("scheduled_for", today);
      if (pageParam) query = query.lt("scheduled_for", pageParam);
      const { data } = await query
        .order("scheduled_for", { ascending: false })
        .limit(pageSize + 1)
        .throwOnError();
      const items = data.slice(0, pageSize);
      return { items, next: data.length > pageSize ? items[pageSize - 1]?.scheduled_for : null };
    },
    getNextPageParam: (page) => page.next ?? undefined,
  });

  return (
    <section className="panel mt-5 px-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 font-semibold"
          aria-expanded={open}
          aria-controls="daily-grid-archive"
          onClick={() => setOpen(!open)}
        >
          <CalendarDays aria-hidden className="size-5 text-primary" />
          Daily grid archive
          <ChevronDown aria-hidden className={open ? "size-4 rotate-180" : "size-4"} />
        </button>
        {specific && (
          <Link
            to="/play/$sport"
            params={{ sport }}
            search={{}}
            className="inline-flex min-h-11 items-center text-sm text-primary underline"
          >
            Latest daily grid
          </Link>
        )}
      </div>
      <div id="daily-grid-archive" hidden={!open}>
        {open && (
          <>
            <h2 className="mb-2 mt-2 text-xl">{name} puzzles</h2>
            {archive.isPending ? (
              <p role="status">Loading puzzles…</p>
            ) : archive.isError && !archive.data ? (
              <Button variant="outline" onClick={() => void archive.refetch()}>
                Retry archive
              </Button>
            ) : !archive.data?.pages[0]?.items.length ? (
              <p>No daily puzzles available.</p>
            ) : (
              <ul className="mb-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {archive.data.pages
                  .flatMap((page) => page.items)
                  .map((item) => (
                    <li key={item.id}>
                      <Link
                        to="/play/$sport"
                        params={{ sport }}
                        search={{ grid: item.id }}
                        aria-current={item.id === gridId ? "page" : undefined}
                        className="flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm hover:border-primary focus-visible:ring-2"
                      >
                        {formatDate.format(new Date(item.scheduled_for! + "T00:00:00Z"))}
                        {item.id === gridId && (
                          <span className="text-xs font-semibold text-primary">Current board</span>
                        )}
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
            {archive.isFetchNextPageError && <p role="alert">Older puzzles could not be loaded.</p>}
            {archive.hasNextPage && (
              <Button
                className="mb-2 min-h-11"
                variant="outline"
                disabled={archive.isFetching}
                onClick={() => void archive.fetchNextPage({ cancelRefetch: false })}
              >
                {archive.isFetchingNextPage
                  ? "Loading…"
                  : archive.isFetchNextPageError
                    ? "Retry older puzzles"
                    : "Load older puzzles"}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
