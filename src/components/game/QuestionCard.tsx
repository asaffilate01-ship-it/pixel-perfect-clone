import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Flag,
  Lightbulb,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  nextFairQuestion,
  revealFairClue,
  recoverMyRoomAnswer,
  observeActiveRoomQuestion,
  challengeArcadeAnswer,
  submitArcadeAnswer,
  type FairQuestion,
} from "@/lib/arcadeRooms.functions";
import { pickPrompt, type ClueBank } from "@/lib/arcadeQuiz";
import {hasPracticeCriteria,createPracticeResolutionGate} from "@/lib/practiceCriteria";
import { AnswerComposer, type AnswerInput } from "@/components/game/AnswerComposer";

export type QuestionOutcome = {
  correct: boolean;
  usedClue: boolean;
  passed: boolean;
  answer?: string;
};

/**
 * One turn's question. Signed-in players get a server-reserved fair question from the verified bank
 * and the server checks their answer; guests with an available exact-sport pool use a criterion prompt
 * that the table marks itself.
 */
export function QuestionCard({
  turnKey,
  sportId,
  categoryKey,
  difficulty,
  roomId,
  modeSlug,
  canAnswer = true,
  humanPractice = false,
  bank,
  accentClass,
  onResolved,
  onUnavailableCancel,
  rewardLabel = (clue) => (clue ? "Second chance · move 5" : "First attempt · move 6"),
}: {
  turnKey: string | number;
  sportId: string | null;
  categoryKey?: string | null | undefined;
  difficulty: number;
  roomId?: string | null | undefined;
  modeSlug?: string | null | undefined;
  canAnswer?: boolean;
  /** Shared-device practice must never submit another player's answers to this account. */
  humanPractice?: boolean;
  bank: ClueBank | undefined;
  accentClass: string;
  onResolved: (o: QuestionOutcome) => void;
  /** Optional recovery for a local board when no question could be loaded. */
  onUnavailableCancel?: () => void;
  rewardLabel?: (clue: boolean) => string;
}) {
  const { user: account, loading: authLoading } = useAuth();
  const user = humanPractice && !roomId ? null : account;
  const waitingForAccount = authLoading && !humanPractice;
  const practiceReady = !roomId && !user && hasPracticeCriteria(bank,sportId);
  const localGate = useRef(createPracticeResolutionGate());
  const observing = Boolean(user && roomId && !canAnswer);
  const {
    data: observed,
    isPending: observingPending,
    isError: observingError,
  } = useQuery({
    // Do not reuse a prior player's cached prompt across accounts or turns.
    queryKey: ["arcade-room-observed-question", roomId, user?.id, turnKey],
    queryFn: () => observeActiveRoomQuestion({ data: { roomId: roomId! } }),
    enabled: observing,
    refetchInterval: observing ? 2_500 : false,
    retry: 1,
  });
  const [question, setQuestion] = useState<FairQuestion | null>(null);
  const [fallback, setFallback] = useState<string>("");
  const [clue, setClue] = useState(false);
  const [clueText, setClueText] = useState<string | null>(null);
  const [clueBusy, setClueBusy] = useState(false);
  const [clueError, setClueError] = useState<string | null>(null);
  const cluePending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [checkingSavedResult, setCheckingSavedResult] = useState(false);
  const [incompleteReceipt, setIncompleteReceipt] = useState(false);
  const [reload, setReload] = useState(0);
  const [reveal, setReveal] = useState<{ correct: boolean; answer: string } | null>(null);
  const [submittedAnswer, setSubmittedAnswer] = useState("");
  const [challenged, setChallenged] = useState(false);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const challengePending = useRef(false);
  const started = useRef(Date.now());
  const loadedFor = useRef<string | null>(null);
  const resolveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOutcome = useRef<QuestionOutcome | null>(null);
  const mounted = useRef(true);
  const submitting = useRef(false);
  const attemptedKey=useRef<string|null>(null);
  const checkingSaved = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      submitting.current = false;
      checkingSaved.current = false;
    };
  }, []);

  const loadKey = [
    turnKey,
    user?.id ?? "guest",
    waitingForAccount ? "account-check" : !user&&!roomId ? `practice:${practiceReady?"ready":"waiting"}` : "standard",
    sportId ?? "all-sports",
    categoryKey ?? "all-categories",
    difficulty,
    roomId ?? "solo",
    modeSlug ?? "standard",
    canAnswer ? "active" : "waiting",
    reload,
  ].join(":");

  // Never advance a different player's turn after a stale delayed result.
  useEffect(() => () => {
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    resolveTimer.current = null;
    pendingOutcome.current = null;
  }, [loadKey]);

  useEffect(() => {
    if (loadedFor.current === loadKey) return;
    loadedFor.current = loadKey;
    setClue(false);
    setClueText(null);
    setClueBusy(false);
    setClueError(null);
    cluePending.current = false;
    setReveal(null);
    setSubmittedAnswer("");
    setChallenged(false);
    setChallengeBusy(false);
    challengePending.current = false;
    submitting.current = false;
    setBusy(false);
    setLoadError(null);
    setSubmitError(null);
    setCheckingSavedResult(false);
    setIncompleteReceipt(false);
    checkingSaved.current = false;
    setQuestion(null);
    setFallback("");
    setLoading(true);
    started.current = Date.now();
    const myKey = loadKey;
    // Only a genuine scope change (new loadKey) invalidates this request — not an
    // unrelated re-render where `user`/`bank` object identity changed.
    const isStale = () => !mounted.current || loadedFor.current !== myKey;
    (async () => {
      if (waitingForAccount) return;
      if (roomId && (!user || !canAnswer || !sportId)) {
        // Online rooms never substitute a random local criterion for a verified
        // question. A missing active sport must pause rather than invent play.
        if (!isStale()) {
          if (canAnswer && !sportId) {
            setLoadError("This turn has no available sport. Retry after your sport catalogue loads.");
          }
          setLoading(false);
        }
        return;
      }
      if (user && sportId && canAnswer) {
        try {
          const request = nextFairQuestion({
            data: {
              sportId,
              category: categoryKey ?? null,
              difficulty,
              roomId: roomId ?? null,
              modeSlug: roomId ? null : (modeSlug ?? null),
            },
          });
          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
          const timeout = new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => reject(new Error("Question request timed out")), 8_000);
          });
          let outcome: Awaited<typeof request>;
          try {
            outcome = await Promise.race([request, timeout]);
          } finally {
            if (timeoutHandle) clearTimeout(timeoutHandle);
          }
          const { question: q, unavailable } = outcome;
          if (!isStale()) {
            if (q) {
              setQuestion(q);
            } else {
              setLoadError(
                `${unavailable ?? "No verified question is available for this exact scope"}. Our verified bank for this sport and level is small right now — pick an easier level or another sport, or check back soon.`,
              );
            }
            setLoading(false);
          }
          return;
        } catch (e) {
          if (!isStale()) {
            const raw = e instanceof Error ? e.message : "";
            setLoadError(
              /No verified .* question is available/i.test(raw)
                ? `${raw}. Our verified bank for this sport and level is small right now — pick an easier level or another sport, or check back soon.`
                : raw || "A verified question is not available for this exact sport and level.",
            );
            setLoading(false);
          }
          return;
        }
      }
      if (!isStale()) {
        if (!practiceReady) {
          setLoadError("No practice criteria for this sport. Choose a sport with available criteria or retry after the catalogue loads.");
        } else {
          setFallback(pickPrompt(bank ?? {}, sportId));
        }
        setLoading(false);
      }
    })();
  }, [loadKey, bank, canAnswer, categoryKey, difficulty, modeSlug, roomId, sportId, user, humanPractice, waitingForAccount, practiceReady]);

  const requestClue = async () => {
    // Pass-and-play guests are human-adjudicated; no ranked claim is recorded.
    if (!user || !question) {
      if (!loading && fallback && !roomId && !waitingForAccount) setClue(true);
      return;
    }
    if (loadedFor.current!==loadKey||waitingForAccount||clue || cluePending.current || busy || reveal) return;
    const requestKey = loadKey;
    cluePending.current = true;
    setClueBusy(true);
    setClueError(null);
    try {
      const { clue: verifiedHint } = await revealFairClue({
        data: { questionId: question.id, roomId: roomId ?? null },
      });
      if (mounted.current && loadedFor.current === requestKey) {
        setClueText(verifiedHint);
        setClue(true);
      }
    } catch (error) {
      if (mounted.current && loadedFor.current === requestKey) {
        setClueError(error instanceof Error ? error.message : "Could not load the verified clue");
      }
    } finally {
      if (mounted.current && loadedFor.current === requestKey) {
        cluePending.current = false;
        setClueBusy(false);
      }
    }
  };

  const advanceTurn = () => {
    if (!mounted.current || loadedFor.current !== loadKey || !pendingOutcome.current) return;
    const outcome = pendingOutcome.current;
    pendingOutcome.current = null;
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    resolveTimer.current = null;
    onResolved(outcome);
  };

  const displayResolvedAnswer = (outcome: QuestionOutcome) => {
    if (!mounted.current || loadedFor.current !== loadKey) return;
    pendingOutcome.current = outcome;
    setReveal({ correct: outcome.correct, answer: outcome.answer ?? "" });
    setSubmitError(null);
    setIncompleteReceipt(false);
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    // Give rejected typed answers an editorial challenge window; otherwise
    // continue promptly so a recovered Mastermind game does not stall.
    resolveTimer.current = setTimeout(() => {
      if (mounted.current && loadedFor.current === loadKey && pendingOutcome.current) {
        const ready = pendingOutcome.current;
        pendingOutcome.current = null;
        onResolved(ready);
      }
    }, !outcome.correct && !outcome.passed ? 8000 : 1400);
  };

  const checkSavedAnswer = async (announceMissing = true): Promise<boolean> => {
    if (!roomId || !question?.roomQuestionId || !user || checkingSaved.current) return false;
    const questionKey = loadKey;
    checkingSaved.current = true;
    setCheckingSavedResult(true);
    try {
      const result = await recoverMyRoomAnswer({
        data: { roomId, roomQuestionId: question.roomQuestionId },
      });
      if (!mounted.current || loadedFor.current !== questionKey) return false;
      if (result.settled) {
        displayResolvedAnswer({
          correct: result.correct,
          usedClue: result.usedClue,
          passed: result.passed,
          answer: result.answer,
        });
        return true;
      }
      if (result.needsReview) {
        setIncompleteReceipt(true);
        setSubmitError(
          "Your answer was received but the saved result is incomplete. Do not resubmit; contact support for review.",
        );
      } else if (announceMissing) {
        setSubmitError(
          "No completed answer has been recorded yet. Check again after your connection recovers.",
        );
      }
      return false;
    } catch (error) {
      if (announceMissing && mounted.current && loadedFor.current === questionKey) {
        setSubmitError(error instanceof Error ? error.message : "Could not check your saved answer");
      }
      return false;
    } finally {
      if (mounted.current && loadedFor.current === questionKey) {
        checkingSaved.current = false;
        setCheckingSavedResult(false);
      }
    }
  };

  const resolveServer = async (input: AnswerInput | null) => {
    if (loadedFor.current!==loadKey||waitingForAccount||!canAnswer||!question || busy || clueBusy || checkingSaved.current || incompleteReceipt ||
        cluePending.current || reveal || submitting.current || !mounted.current) return;
    submitting.current = true;
    attemptedKey.current=loadKey;
    setBusy(true);
    setSubmitError(null);
    try {
      setSubmittedAnswer(input?.text ?? "");
      const res = await submitArcadeAnswer({
        data: {
          questionId: question.id,
          roomQuestionId: question.roomQuestionId ?? null,
          roomId: roomId ?? null,
          answer: input?.text ?? "",
          passed: !input,
          usedClue: clue,
          difficulty,
          responseMs: Date.now() - started.current,
          inputMethod: input?.method ?? "typed",
          transcriptConfidence: input?.confidence ?? null,
        },
      });
      if (!mounted.current || loadedFor.current !== loadKey) return;
      displayResolvedAnswer({
        correct: res.correct, usedClue: res.usedClue, passed: !input, answer: res.answer,
      });
    } catch (e) {
      if (mounted.current && loadedFor.current === loadKey) {
        setSubmitError(e instanceof Error ? e.message : "Answer was not confirmed");
        // The server may have committed before a response was lost. Checking
        // the receipt is read-only and cannot increment scores twice.
        if (roomId && question.roomQuestionId) await checkSavedAnswer(false);
      }
    } finally {
      if (mounted.current && loadedFor.current === loadKey) {
        submitting.current = false;
        setBusy(false);
      }
    }
  };

  const localReady = !waitingForAccount && !user && !roomId && !loading && practiceReady && !!fallback && canAnswer && loadedFor.current===loadKey;
  const resolveLocal=(correct:boolean,passed=false)=>{
    if(!localGate.current(loadKey,localReady))return;
    onResolved({correct,usedClue:clue,passed});
  };

  const prompt = observing
    ? observed?.question?.prompt ?? (observingError ? "Unable to refresh the live question" : "Waiting for the active player’s question…")
    : question?.prompt ?? fallback;
  const promptLoading = observing ? observingPending : loading;
  const levelName = ["Easy","Medium","Hard","Expert"][difficulty-1];
  const borderAccent = accentClass.replace("text-", "border-");
  return (
    <div className={`game-card relative mt-4 overflow-hidden border-t-4 ${borderAccent} p-4 sm:p-5`}>
      <div className="pointer-events-none absolute -right-12 -top-16 size-36 rounded-full bg-gradient-to-br from-primary/10 to-gold/10 blur-3xl" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={`text-[0.62rem] font-black uppercase tracking-[0.16em] ${clue ? "text-gold" : accentClass}`}
        >
          {!observing && levelName && <span className="mr-2 inline-flex rounded-lg bg-primary/10 px-2 py-1 text-xs tracking-normal text-primary">{levelName}</span>}
          {observing ? "Live question · read-only" : rewardLabel(clue)}
        </p>
        {(question || (observing && observed?.question)) && (
          <span className="inline-flex items-center gap-1 text-[0.58rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            <ShieldCheck className="size-3 text-primary" /> Verified · server-checked
          </span>
        )}
      </div>
      <p
        className={`relative mt-4 break-words text-balance font-display text-2xl leading-tight sm:text-4xl ${promptLoading ? "text-muted-foreground" : "text-foreground"}`}
        aria-live="polite"
      >
        {promptLoading ? (
          <span className="inline-flex items-center gap-2">
            <LoaderCircle className="size-5 motion-safe:animate-spin text-primary" />
            {observing ? "Loading the live question…" : "Picking a fair question…"}
          </span>
        ) : (
          prompt
        )}
      </p>
      {loadError && !loading && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-xs text-amber-100">
          <WifiOff className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{loadError}</span>
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-bold text-amber-200 active:scale-95"
          >
            <RefreshCw className="size-3.5" /> Retry
          </button>
        </div>
      )}
      {clue && (
        <p className="mt-2 flex items-center gap-2 text-xs text-gold">
          <Lightbulb className="size-3.5" />
          {clueText ?? (question ? "No verified hint is available." : "Ask another player for a hint. This is human-checked practice.")}
        </p>
      )}

      {reveal ? (
        <div
          className={`game-feedback mt-5 w-full flex-wrap justify-center ${
            reveal.correct ? "game-feedback-success" : "game-feedback-error"
          }`}
        >
          {reveal.correct ? (
            <Check className="size-5 text-primary-foreground" />
          ) : (
            <X className="size-5 text-destructive-foreground" />
          )}
          <div>
            <p role="status" className="text-sm font-black uppercase tracking-[0.1em]">
              {reveal.correct ? "Correct" : "Not this time"}
            </p>
            <p className="text-xs opacity-90">Answer: {reveal.answer}</p>
          </div>
          {!reveal.correct && submittedAnswer && user && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={challenged || challengeBusy}
              className="ml-auto min-h-11 border-current/30 bg-background/20"
              onClick={async () => {
                if (!question || challengePending.current || challenged) return;
                const challengeKey = loadKey;
                challengePending.current = true;
                setChallengeBusy(true);
                try {
                  await challengeArcadeAnswer({
                    data: { questionId: question.id, answer: submittedAnswer },
                  });
                  if (mounted.current && loadedFor.current === challengeKey) setChallenged(true);
                  toast.success("Answer sent for review");
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not send challenge");
                } finally {
                  if (mounted.current && loadedFor.current === challengeKey) {
                    challengePending.current = false;
                    setChallengeBusy(false);
                  }
                }
              }}
            >
              <Flag className="size-3.5" /> {challenged ? "Sent" : challengeBusy ? "Sending…" : "Challenge"}
            </Button>
          )}
          {!reveal.correct && (
            <Button type="button" className="ml-auto min-h-11" size="sm" onClick={advanceTurn}>
              Continue
            </Button>
          )}
        </div>
      ) : !canAnswer ? (
        <div role="status" className="mt-4 text-xs text-muted-foreground">
          {observingError && (
            <p className="mb-2 text-gold">Couldn&apos;t refresh the live question. We&apos;ll try again automatically.</p>
          )}
          <p>Only the active player can answer. The room question is read-only for everyone else.</p>
        </div>
      ) : question ? (
        <>
          {!clue && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4 min-h-11"
              onClick={() => void requestClue()}
              disabled={busy || clueBusy || checkingSavedResult || incompleteReceipt}
            >
              <Lightbulb className="size-4" /> {clueBusy ? "Checking clue…" : "Get clue"}
            </Button>
          )}
          {clueError && <p role="alert" className="mt-2 text-xs text-destructive">{clueError}</p>}
          {question.options && question.options.length >= 2 ? (
            <div className="mt-4">
              <p className="text-xs font-bold text-muted-foreground">
                {question.options.length === 2 &&
                question.options.some((option) => option.toLowerCase() === "true")
                  ? "True or false?"
                  : "Choose the correct answer"}
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2" role="group" aria-label="Answer choices">
                {question.options.map((option, index) => (
                  <Button
                    key={option}
                    type="button"
                    variant="outline"
                    disabled={busy || clueBusy || checkingSavedResult || incompleteReceipt}
                    className="group h-auto min-h-16 justify-start whitespace-normal rounded-2xl border-border bg-background/50 px-3 py-3 text-left text-base leading-snug hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                    onClick={() => void resolveServer({ text: option, method: "typed", confidence: null })}
                  >
                    <span className="mr-2 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 font-black text-primary group-hover:bg-primary group-hover:text-primary-foreground">{String.fromCharCode(65 + index)}</span>
                    {option}
                  </Button>
                ))}
              </div>
              <Button className="mt-3 min-h-11" type="button" variant="ghost" size="sm" disabled={busy || clueBusy || checkingSavedResult || incompleteReceipt}
                onClick={() => void resolveServer(null)}>
                Pass this question
              </Button>
            </div>
          ) : (
            <AnswerComposer
              key={loadKey}
              retainOnSubmit
              disabled={loading || (humanPractice && !fallback)}
              busy={busy || clueBusy || checkingSavedResult || incompleteReceipt}
              onSubmit={(a) => void resolveServer(a)}
              onPass={() => void resolveServer(null)}
            />
          )}
          {submitError && (
            <div role="alert" className="mt-3 space-y-2">
              <p className="text-sm text-destructive">{submitError}</p>
              {roomId && question.roomQuestionId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || checkingSavedResult}
                  onClick={() => void checkSavedAnswer(true)}
                >
                  <RefreshCw className={`size-4 ${checkingSavedResult ? "animate-spin" : ""}`} />
                  {checkingSavedResult ? "Checking saved result…" : "Check saved result"}
                </Button>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mt-3 text-xs text-muted-foreground">
            {user
              ? loading
                ? "Matching a verified question to your sport, category and difficulty…"
                : "This round is paused because no verified question matches the exact sport, category and difficulty. Retry or change the setup."
              : roomId
                ? "Sign in to take a seat and see your room’s live questions."
                : humanPractice
                  ? "Shared-device practice · players judge answers themselves. No account XP or ranked scores are recorded."
                  : "Guest practice · say your answer and mark it yourself or with another player. Sign in for server-checked questions; no account points are recorded here."}
          </p>
          {!user && !roomId && !waitingForAccount && (
            <div className="mt-4 flex flex-wrap gap-2">
              {!clue && (
                <Button variant="outline" onClick={() => setClue(true)} disabled={!localReady}>
                  <Lightbulb className="size-4" /> Ask table for a hint
                </Button>
              )}
              <Button
                variant="destructive"
                disabled={!localReady}
                onClick={() => resolveLocal(false)}
              >
                <X className="size-4" /> Wrong
              </Button>
              <Button
                className="flex-1"
                disabled={!localReady}
                onClick={() => resolveLocal(true)}
              >
                <Check className="size-4" /> Correct
              </Button>
              <Button variant="ghost" disabled={!localReady} onClick={()=>resolveLocal(false,true)}>Pass</Button>
            </div>
          )}
        </>
      )}
      {onUnavailableCancel&&!roomId&&!question&&!fallback&&!loading&&loadError&&!busy&&!reveal&&
        <Button variant="outline" className="mt-3 min-h-11 w-full" onClick={()=>{
          if(loadedFor.current===loadKey&&attemptedKey.current===null&&!submitting.current&&!cluePending.current&&!checkingSaved.current)onUnavailableCancel();
        }}>Return to board · choose another setup</Button>}
    </div>
  );
}
