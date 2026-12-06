import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { BookOpenCheck, Check, ExternalLink, Flag, Gem, ShieldCheck, Undo2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuestionDraftPreflight } from "@/components/admin/QuestionDraftPreflight";
import { reviewDecisionNote } from "@/lib/practiceSession";

type Status = "pending" | "verified";

type Cursor = { created_at: string; id: string };
async function fetchQuestions(status: Status, cursor: Cursor | null) {
  let query = supabase
    .from("question_bank")
    .select(
      "id, created_at, prompt_i18n, clue_i18n, answer_display_i18n, answer_rule, category_key, format_key, difficulty_percentile, source_id, source_url, source_title, reviewed_at, verification_status, sports!inner(name)",
    )
    .eq("verification_status", status);
  if (cursor)
    query = query.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(26);
  if (error) throw error;
  const items = data.slice(0, 25);
  return { items, next: data.length > 25 ? items[24] : undefined };
}

function en(v: unknown) {
  return (v as { en?: string } | null)?.en ?? "";
}

type AnswerChallenge = {
  id: string;
  question_id: string;
  submitted_answer: string;
  canonical_answer: string;
  prompt: string;
  sport: string;
  category_key: string | null;
  occurrence_count: number;
  created_at: string;
};

const rpc = supabase.rpc as unknown as (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

async function fetchAnswerChallenges(): Promise<AnswerChallenge[]> {
  const { data, error } = await rpc("list_answer_challenges", { p_limit: 100 });
  if (error) throw error;
  return (data ?? []) as AnswerChallenge[];
}

/** Provenance-gated question review: publish only when a source URL and accepted answers exist (v0.20). */
export function QuestionReviewPanel() {
  const [status, setStatus] = useState<Status>("pending");
  const questions = useInfiniteQuery({
    queryKey: ["admin-questions", status],
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam }) => fetchQuestions(status, pageParam),
    getNextPageParam: (page) => page.next,
  });
  const { isLoading, isError, refetch } = questions;
  const data = questions.data?.pages.flatMap((page) => page.items);
  const [busy, setBusy] = useState<string | null>(null);
  const [grantName, setGrantName] = useState("");
  const [decisionNotes, setDecisionNotes] = useState<Record<string,string>>({});
  const {
    data: challenges,
    isPending: challengesLoading,
    isError: challengesError,
    refetch: refetchChallenges,
  } = useQuery({
    queryKey: ["answer-challenges"],
    queryFn: fetchAnswerChallenges,
  });

  const act = async (id: string, fn: "publish_question" | "unpublish_question") => {
    setBusy(id);
    const { error } = await supabase.rpc(fn, { p_question_id: id });
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      toast.success(
        fn === "publish_question" ? "Published to the fair selector" : "Returned to pending",
      );
      void refetch();
    }
  };

  const grant = async () => {
    const term = grantName.trim();
    if (!term || busy) return;
    setBusy("grant");
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name")
        .eq("display_name", term)
        .limit(2);
      if (error) throw error;
      if (!data?.length) return void toast.error("No player has that exact display name.");
      if (data.length > 1)
        return void toast.error("More than one player has this name. Choose a unique recipient.");
      const profile = data[0]!;
      const result = await supabase.rpc("grant_pro_lifetime", {
        p_user_id: profile.id,
        p_reason: "ops console grant",
      });
      if (result.error) throw result.error;
      toast.success(`Lifetime Pro granted to ${profile.display_name}`);
      setGrantName("");
    } catch {
      toast.error("Couldn’t complete the grant. Check the player’s entitlement before retrying.");
    } finally {
      setBusy(null);
    }
  };

  const resolveChallenge = async (id: string, accept: boolean) => {
    if (busy) return;
    const note = reviewDecisionNote(decisionNotes[id] ?? "", accept);
    if (!note) { toast.error("Add a review reason before rejecting this answer."); return; }
    setBusy(id);
    try {
      const { error } = await rpc("resolve_answer_challenge", { p_challenge_id: id, p_accept: accept, p_note: note });
      if (error) throw new Error(error.message);
      toast.success(accept ? "Answer added to the accepted set" : "Challenge rejected");
      setDecisionNotes(current => { const next = {...current}; delete next[id]; return next; });
      void refetchChallenges();
      if (accept) void refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Review could not be confirmed. Refresh before retrying.");
    } finally { setBusy(null); }
  };

  return (
    <>
      <QuestionDraftPreflight />
      <div className="panel mt-5 divide-y divide-border/70">
        <div className="flex items-center gap-2 px-5 py-3.5">
          <Flag className="size-4 text-gold" />
          <span className="font-display text-xl">Answer challenges</span>
          <span className="ml-auto rounded-full bg-gold/10 px-2 py-1 text-xs font-bold text-gold">
            {challengesLoading ? "Loading…" : challengesError ? "Unavailable" : challenges ? `${challenges.length === 100 ? "100+" : challenges.length} shown` : "—"}
          </span>
        </div>
        {challengesLoading && (
          <p role="status" className="p-4">
            Loading answer challenges…
          </p>
        )}
        {challengesError && (
          <div role="alert" className="p-4">
            Couldn’t refresh challenges.{" "}
            <Button variant="outline" onClick={() => void refetchChallenges()}>
              Retry challenges
            </Button>
          </div>
        )}
        {!challengesError && challenges?.length === 0 && (
          <p className="px-5 py-4 text-sm text-muted-foreground">
            No challenged answers awaiting review.
          </p>
        )}
        {challenges?.length === 100 && <p className="px-5 py-3 text-xs text-gold">Showing the first 100 pending reports. Resolve items to load more.</p>}
        {(challengesError ? [] : challenges ?? []).map((challenge) => (
          <div key={challenge.id} className="px-5 py-4">
            <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-muted-foreground">
              {challenge.sport} · {challenge.category_key ?? "general"} · reported{" "}
              {challenge.occurrence_count}×
            </p>
            <p className="mt-1 text-sm font-semibold">{challenge.prompt}</p>
            <div className="mt-2 grid gap-2 rounded-xl border border-border/70 bg-background/40 p-3 text-xs sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Player submitted:</span>{" "}
                <strong>{challenge.submitted_answer}</strong>
              </p>
              <p>
                <span className="text-muted-foreground">Current answer:</span>{" "}
                <strong>{challenge.canonical_answer}</strong>
              </p>
            </div>
            <label htmlFor={`review-note-${challenge.id}`} className="mt-3 block text-xs font-semibold">Review explanation (required to reject)</label>
            <textarea id={`review-note-${challenge.id}`} value={decisionNotes[challenge.id] ?? ""} onChange={e=>setDecisionNotes(current=>({...current,[challenge.id]:e.target.value}))} maxLength={500} disabled={busy!==null} rows={2} className="mt-1 w-full resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm" placeholder="Explain the evidence and decision." />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                className="min-h-11"
                disabled={busy !== null}
                onClick={() => void resolveChallenge(challenge.id, true)}
              >
                <Check className="size-4" /> Accept answer
              </Button>
              <Button
                size="sm"
                className="min-h-11"
                variant="outline"
                disabled={busy !== null || !reviewDecisionNote(decisionNotes[challenge.id] ?? "",false)}
                onClick={() => void resolveChallenge(challenge.id, false)}
              >
                <X className="size-4" /> Reject
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="panel mt-5 divide-y divide-border/70">
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
          <BookOpenCheck className="size-4 text-primary" />
          <span className="font-display text-xl">Question bank review</span>
          <div className="ml-auto flex gap-1">
            {(["pending", "verified"] as Status[]).map((s) => (
              <Button
                key={s}
                size="sm"
                className="min-h-11"
                variant={status === s ? "default" : "outline"}
                onClick={() => setStatus(s)}
              >
                {s === "pending" ? "Pending" : "Published"}
              </Button>
            ))}
          </div>
        </div>
        {isLoading && <p className="px-5 py-4 text-sm text-muted-foreground">Loading…</p>}
        {isError && !questions.isFetchNextPageError && (
          <div role="alert" className="p-4">
            Couldn’t refresh the question bank.{" "}
            <Button variant="outline" onClick={() => void refetch()}>
              Retry questions
            </Button>
          </div>
        )}
        {!isError && !isLoading && data?.length === 0 && (
          <p className="px-5 py-4 text-sm text-muted-foreground">Nothing {status} right now.</p>
        )}
        {(data ?? []).map((q) => {
          const accepted = ((q.answer_rule as { accepted?: string[] } | null)?.accepted ??
            []) as string[];
          const ready = Boolean(q.source_id && q.source_url) && accepted.length > 0;
          return (
            <div key={q.id} className="px-5 py-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-muted-foreground">
                    {(q.sports as { name: string } | null)?.name} · {q.category_key} ·{" "}
                    {q.format_key} · p{Math.round((q.difficulty_percentile ?? 0) * 100)}
                  </p>
                  <p className="mt-1 font-semibold">{en(q.prompt_i18n)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Answer: <span className="text-foreground">{en(q.answer_display_i18n)}</span>
                    {accepted.length > 1 && (
                      <>
                        {" "}
                        · also {accepted.filter((a) => a !== en(q.answer_display_i18n)).join(", ")}
                      </>
                    )}
                  </p>
                  {!q.source_id && (
                    <p className="text-xs text-destructive">Source record missing</p>
                  )}
                  {en(q.clue_i18n) && (
                    <p className="text-xs text-muted-foreground">Clue: {en(q.clue_i18n)}</p>
                  )}
                  {q.source_url ? (
                    <a
                      href={q.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="size-3" /> {q.source_title ?? q.source_url}
                    </a>
                  ) : (
                    <p className="mt-1 text-xs text-destructive">No source URL — cannot publish</p>
                  )}
                </div>
                {status === "pending" ? (
                  <Button
                    size="sm"
                    className="min-h-11"
                    disabled={!ready || busy !== null}
                    onClick={() => void act(q.id, "publish_question")}
                  >
                    <ShieldCheck className="size-4" /> Publish
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="min-h-11"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void act(q.id, "unpublish_question")}
                  >
                    <Undo2 className="size-4" /> Unpublish
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        {questions.isFetchNextPageError && (
          <p role="alert" className="px-5 py-2">
            Older questions could not be loaded.
          </p>
        )}
        {questions.hasNextPage && (
          <Button
            variant="outline"
            className="m-4 min-h-11"
            disabled={questions.isFetching}
            onClick={() => void questions.fetchNextPage({ cancelRefetch: false })}
          >
            {questions.isFetchingNextPage
              ? "Loading older questions…"
              : questions.isFetchNextPageError
                ? "Retry older questions"
                : "Load older questions"}
          </Button>
        )}
      </div>

      <div className="panel mt-5 p-5">
        <div className="flex items-center gap-2">
          <Gem className="size-4 text-gold" />
          <span className="font-display text-xl">Grant lifetime Pro</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Pro is server-verified: a flag only counts when backed by a verified purchase or a
          recorded staff grant. Use this for testers and support cases until checkout ships.
        </p>
        <div className="mt-3 flex gap-2">
          <Input
            value={grantName}
            onChange={(e) => setGrantName(e.target.value)}
            placeholder="Exact player display name"
            aria-label="Player display name"
          />
          <Button onClick={() => void grant()} disabled={busy !== null || !grantName.trim()}>
            Grant
          </Button>
        </div>
      </div>
    </>
  );
}
