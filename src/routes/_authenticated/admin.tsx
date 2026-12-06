import { GridReportQueue } from "@/components/admin/GridReportQueue";
import { RoomSupport } from "@/components/admin/RoomSupport";
import { EditorialCalendar } from "@/components/admin/EditorialCalendar";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, CalendarDays, Grid3x3, ShieldAlert, ShieldCheck, Users2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { fetchCompetitions, fetchSports } from "@/lib/fanzeno";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuestionReviewPanel } from "@/components/admin/QuestionReviewPanel";

const sections = ["grids", "athletes", "criteria", "sports", "questions", "rooms", "reports"] as const;
type Section = (typeof sections)[number];

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (raw: Record<string, unknown>): { section?: Section } => {
    const section = sections.find((value) => value === raw["section"]);
    return section ? { section } : {};
  },
  head: () => ({
    meta: [
      { title: "Ops console — Fanzeno" },
      {
        name: "description",
        content: "Staff console for Fanzeno grids, athletes, criteria and player reports.",
      },
      { property: "og:title", content: "Ops console — Fanzeno" },
      { property: "og:description", content: "Staff tools for the Fanzeno sports grid." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

async function fetchGrids() {
  const { data, error } = await supabase
    .from("grids")
    .select(
      "id, scheduled_for, difficulty, published_at, competition_ids, sport_id, sports!inner(name, slug)",
    )
    .order("scheduled_for", { ascending: false })
    .limit(30);
  if (error) throw error;
  return data ?? [];
}

async function fetchGridQuality() {
  const { data, error } = await supabase
    .from("grid_quality")
    .select("id, verified_cells, verified_answers, unverified_answers");
  if (error) throw error;
  return new Map((data ?? []).map((q) => [q.id, q]));
}

async function fetchAthletes(term: string) {
  let query = supabase
    .from("athletes")
    .select("id, name, aliases, sport_id, verification_status, sports!inner(name)")
    .order("name")
    .limit(40);
  if (term.trim()) query = query.ilike("name", `%${term.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

async function fetchCriteria() {
  const { data, error } = await supabase
    .from("criteria")
    .select("id, label, sports!inner(name)")
    .order("label")
    .limit(60);
  if (error) throw error;
  return data ?? [];
}

function AdminPage() {
  const { section = "grids" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { isStaff, loading } = useAuth();

  if (loading) {
    return <Shell>Checking your access…</Shell>;
  }

  if (!isStaff) {
    return (
      <Shell>
        <ShieldAlert className="size-8 text-destructive" />
        <h1 className="mt-4 text-3xl">Staff only</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account doesn&apos;t have an ops role on this workspace.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Back to the grid</Link>
        </Button>
      </Shell>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <header className="rounded-3xl border border-gold/30 bg-gradient-to-br from-gold/10 via-surface to-background p-6 sm:p-8">
        <p className="eyebrow">Ops console</p>
        <h1 className="mt-2 text-4xl sm:text-5xl">Staff dashboard</h1>
      </header>

      <Tabs value={section} activationMode="manual" onValueChange={(value) => {
        const next = sections.find((item) => item === value);
        if (next) void navigate({ search: { section: next }, resetScroll: false });
      }} className="mt-5">
        <TabsList
          aria-label="Staff sections"
          className="grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-7 [&_button]:min-h-11"
        >
          <TabsTrigger value="grids">Grids</TabsTrigger>
          <TabsTrigger value="athletes">Athletes</TabsTrigger>
          <TabsTrigger value="criteria">Criteria</TabsTrigger>
          <TabsTrigger value="sports">Sports</TabsTrigger>
          <TabsTrigger value="questions">Questions</TabsTrigger>
          <TabsTrigger value="rooms">Rooms</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="reports"><GridReportQueue /></TabsContent>
        <TabsContent value="rooms"><RoomSupport /></TabsContent>
        <TabsContent value="grids">
          <DailyCoverage />
          <EditorialCalendar />
          <GridsPanel />
        </TabsContent>
        <TabsContent value="athletes">
          <AthletesPanel />
        </TabsContent>
        <TabsContent value="criteria">
          <CriteriaPanel />
        </TabsContent>
        <TabsContent value="sports">
          <SportsPanel />
        </TabsContent>
        <TabsContent value="questions">
          <QuestionReviewPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function DailyCoverage() {
  const today = new Date().toISOString().slice(0, 10);
  const coverage = useQuery({
    queryKey: ["admin-daily-coverage", today],
    queryFn: () =>
      Promise.all(
        ["football", "cricket", "nba"].map(async (slug) => {
          const { data } = await supabase
            .from("grids")
            .select("scheduled_for, sports!inner(slug)")
            .eq("sports.slug", slug)
            .not("published_at", "is", null)
            .lte("scheduled_for", today)
            .order("scheduled_for", { ascending: false })
            .limit(1)
            .maybeSingle()
            .throwOnError();
          return { slug, date: data?.scheduled_for };
        }),
      ),
  });
  return (
    <section className="panel mt-5 p-5">
      <h2 className="text-2xl">Daily grid coverage</h2>
      <p className="mt-1 text-sm text-muted-foreground">Player-facing schedule · {today} UTC</p>
      {coverage.isPending && (
        <p role="status" className="mt-3 text-sm">
          Checking published grids…
        </p>
      )}
      {coverage.isError && (
        <button className="min-h-11 text-primary underline" onClick={() => void coverage.refetch()}>
          Couldn’t check publication. Retry
        </button>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {coverage.data?.map(({ slug, date }) => (
          <div key={slug} className="rounded-xl border bg-surface-strong p-3">
            <strong className="block capitalize">{slug === "nba" ? "NBA" : slug}</strong>
            <span className={date === today ? "text-sm text-primary" : "text-sm text-gold"}>
              {date === today
                ? "Published today"
                : date
                  ? `Latest grid · ${date}`
                  : "No published grid"}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function GridsPanel() {
  const client = useQueryClient();
  const [view, setView] = useState<"all" | "draft" | "published">("all");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-grids"],
    queryFn: fetchGrids,
  });
  const { data: competitions } = useQuery({
    queryKey: ["competitions"],
    queryFn: fetchCompetitions,
  });
  const {
    data: quality,
    isError: qualityError,
    refetch: refetchQuality,
  } = useQuery({
    queryKey: ["admin-grid-quality"],
    queryFn: fetchGridQuality,
  });

  const togglePublish = async (id: string, published: boolean) => {
    const { error } = await supabase
      .from("grids")
      .update({ published_at: published ? null : new Date().toISOString() })
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(published ? "Grid unpublished." : "Grid published.");
    void refetch();
    void refetchQuality();
    void client.invalidateQueries({ queryKey: ["admin-daily-coverage"] });
    void client.invalidateQueries({ queryKey: ["admin-editorial-week"] });
  };

  const toggleCompetition = async (gridId: string, current: string[], competitionId: string) => {
    const next = current.includes(competitionId)
      ? current.filter((id) => id !== competitionId)
      : [...current, competitionId];
    const { error } = await supabase
      .from("grids")
      .update({ competition_ids: next })
      .eq("id", gridId);
    if (error) {
      toast.error(error.message);
      return;
    }
    void refetch();
  };

  return (
    <Panel icon={<Grid3x3 className="size-4 text-primary" />} title="Scheduled grids">
      {isLoading && <Row>Loading grids…</Row>}
      {isError && (
        <Row>
          Grid list unavailable.{" "}
          <button className="min-h-11 text-primary underline" onClick={() => void refetch()}>
            Retry
          </button>
        </Row>
      )}
      {qualityError && (
        <Row>
          Verification counts could not refresh.{" "}
          <button className="min-h-11 text-primary underline" onClick={() => void refetchQuality()}>
            Retry checks
          </button>
        </Row>
      )}
      {data && (
        <div className="p-4">
          <p className="mb-2 text-xs text-muted-foreground">Latest {data.length} scheduled grids</p>
          <div role="group" aria-label="Filter scheduled grids" className="flex flex-wrap gap-2">
            {(["all", "draft", "published"] as const).map((key) => (
              <button
                key={key}
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className="min-h-11 rounded-lg border border-border px-3 text-sm capitalize aria-pressed:border-primary aria-pressed:text-primary"
              >
                {key} ·{" "}
                {
                  data.filter(
                    (grid) => key === "all" || Boolean(grid.published_at) === (key === "published"),
                  ).length
                }
              </button>
            ))}
          </div>
        </div>
      )}
      {(data ?? [])
        .filter((grid) => view === "all" || Boolean(grid.published_at) === (view === "published"))
        .map((grid) => {
          const sport = grid.sports as unknown as { name: string };
          const published = !!grid.published_at;
          const scopes = (competitions ?? []).filter((c) => c.sport_id === grid.sport_id);
          const q = quality?.get(grid.id);
          const cells = Number(q?.verified_cells ?? 0);
          const ready = cells === 9 && grid.competition_ids.length > 0;
          return (
            <div key={grid.id} className="px-5 py-3.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <CalendarDays className="size-4 text-muted-foreground" />
                <span className="w-24 font-semibold">{grid.scheduled_for ?? "unscheduled"}</span>
                <span className="flex-1">{sport.name}</span>
                <span className="text-xs text-muted-foreground">diff {grid.difficulty}</span>
                <span
                  title={
                    ready
                      ? "All nine cells have verified answers and the grid is tagged"
                      : `${cells}/9 cells verified${grid.competition_ids.length ? "" : " · untagged"}`
                  }
                  className={`inline-flex items-center gap-1 text-[0.62rem] font-bold uppercase tracking-[0.12em] ${
                    ready ? "text-primary" : "text-gold"
                  }`}
                >
                  <ShieldCheck className="size-3.5" /> {cells}/9
                  {Number(q?.unverified_answers ?? 0) > 0 && (
                    <span className="text-muted-foreground">· {q?.unverified_answers} pending</span>
                  )}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.12em] ${
                    published ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {published
                    ? grid.scheduled_for &&
                      grid.scheduled_for > new Date().toISOString().slice(0, 10)
                      ? "scheduled"
                      : "published"
                    : "draft"}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void togglePublish(grid.id, published)}
                  disabled={!published && (!ready || qualityError)}
                  title={
                    !published && !ready
                      ? "Needs 9 verified cells and a competition tag"
                      : undefined
                  }
                >
                  {published ? "Unpublish" : "Publish"}
                </Button>
              </div>
              {!published && (
                <ScheduleDraft
                  key={grid.scheduled_for ?? "unscheduled"}
                  id={grid.id}
                  current={grid.scheduled_for}
                  onSaved={() => {
                    void refetch();
                    void client.invalidateQueries({ queryKey: ["admin-editorial-week"] });
                  }}
                />
              )}
              {scopes.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-7">
                  <span className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Scope
                  </span>
                  {scopes.map((c) => {
                    const on = grid.competition_ids.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name}
                        aria-pressed={on}
                        onClick={() => void toggleCompetition(grid.id, grid.competition_ids, c.id)}
                        className={`min-h-11 rounded-xl border px-3 py-1 text-[0.6rem] font-bold ${
                          on
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {c.short_name ?? c.slug}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      {data && !data.length && <Row>No grids yet.</Row>}
    </Panel>
  );
}

function ScheduleDraft({
  id,
  current,
  onSaved,
}: {
  id: string;
  current: string | null;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !date || current === date) return;
    setBusy(true);
    try {
      let update = supabase
        .from("grids")
        .update({ scheduled_for: date })
        .eq("id", id)
        .is("published_at", null);
      update = current ? update.eq("scheduled_for", current) : update.is("scheduled_for", null);
      const result = await update.select("id").maybeSingle();
      if (result.error)
        throw new Error(
          result.error.code === "23505"
            ? "Another grid already has this date for this sport."
            : result.error.message,
        );
      if (!result.data) {
        onSaved();
        throw new Error("This draft changed. Check its schedule and try again.");
      }
      toast.success("Draft date saved.");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the date.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs">
        Scheduled date (UTC)
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-11 rounded-lg border bg-surface px-2"
        />
      </label>
      <Button
        type="submit"
        variant="outline"
        disabled={busy || !date || date === current}
        className="min-h-11"
      >
        Save date
      </Button>
    </form>
  );
}

function AthletesPanel() {
  const [term, setTerm] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["admin-athletes", term],
    queryFn: () => fetchAthletes(term),
  });

  return (
    <Panel icon={<Users2 className="size-4 text-primary" />} title="Athlete database">
      <div className="px-5 py-3">
        <Input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search athletes…"
        />
      </div>
      {isLoading && <Row>Searching…</Row>}
      {(data ?? []).map((athlete) => (
        <div key={athlete.id} className="flex items-center gap-3 px-5 py-3 text-sm">
          <span className="flex flex-1 items-center gap-1.5 font-semibold">
            {athlete.name}
            {athlete.verification_status === "verified" ? (
              <BadgeCheck className="size-3.5 text-primary" aria-label="Verified" />
            ) : (
              <span className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[0.55rem] font-bold uppercase tracking-widest text-gold">
                {athlete.verification_status}
              </span>
            )}
          </span>
          <span className="hidden max-w-[45%] truncate text-xs text-muted-foreground sm:block">
            {(athlete.aliases ?? []).join(", ")}
          </span>
          <span className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {(athlete.sports as unknown as { name: string }).name}
          </span>
        </div>
      ))}
      {!isLoading && !data?.length && <Row>No athletes matched.</Row>}
    </Panel>
  );
}

function CriteriaPanel() {
  const { data, isLoading } = useQuery({ queryKey: ["admin-criteria"], queryFn: fetchCriteria });
  return (
    <Panel icon={<Grid3x3 className="size-4 text-primary" />} title="Criteria library">
      {isLoading && <Row>Loading criteria…</Row>}
      {(data ?? []).map((c) => (
        <div key={c.id} className="flex items-center gap-3 px-5 py-3 text-sm">
          <span className="flex-1 font-semibold">{c.label}</span>

          <span className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {(c.sports as unknown as { name: string }).name}
          </span>
        </div>
      ))}
      {!isLoading && !data?.length && <Row>No criteria yet.</Row>}
    </Panel>
  );
}

function SportsPanel() {
  const { data, isLoading } = useQuery({ queryKey: ["sports"], queryFn: fetchSports });
  return (
    <Panel icon={<Users2 className="size-4 text-primary" />} title="Sports">
      {isLoading && <Row>Loading sports…</Row>}
      {(data ?? []).map((s) => (
        <div key={s.id} className="flex items-center gap-3 px-5 py-3 text-sm">
          <span className="flex-1 font-semibold">{s.name}</span>
          <span className="text-xs text-muted-foreground">{s.slug}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.12em] ${
              s.enabled ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
            }`}
          >
            {s.enabled ? "on" : "off"}
          </span>
        </div>
      ))}
    </Panel>
  );
}

function Panel({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="panel mt-5 divide-y divide-border/70">
      <div className="flex items-center gap-2 px-5 py-3.5">
        {icon}
        <h2 className="text-lg">{title}</h2>
      </div>
      {children}
    </div>
  );
}

const Row = ({ children }: { children: React.ReactNode }) => (
  <p className="px-5 py-4 text-sm text-muted-foreground">{children}</p>
);

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto w-full max-w-xl px-4 py-16 text-center">{children}</div>
);
