import { useState } from "react";
import { FileCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DRAFT_MAX_CHARS, QUESTION_DRAFT_TEMPLATE, CHOICE_DRAFT_TEMPLATE, preflightQuestionBatch } from "@/lib/editorialDraft";

export function QuestionDraftPreflight() {
  const [draft, setDraft] = useState(QUESTION_DRAFT_TEMPLATE);
  const [result, setResult] = useState<ReturnType<typeof preflightQuestionBatch> | null>(null);
  return <details className="panel mt-5 p-4 sm:p-5">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-bold"><FileCheck className="size-5 text-primary" aria-hidden /> AI-assisted question draft preflight</summary>
    <p className="mt-2 text-sm text-muted-foreground">Paste typed or single-choice English question drafts or a JSON array of up to 20 drafts from an editor or LLM. The check runs locally; it does not contact a model, fetch sources, create a question or publish anything.</p>
    <label htmlFor="question-draft" className="mt-4 block text-sm font-semibold">Draft JSON</label>
    <textarea id="question-draft" spellCheck={false} maxLength={DRAFT_MAX_CHARS} rows={12} value={draft} onChange={event => { setDraft(event.target.value); setResult(null); }} className="mt-2 w-full resize-y rounded-xl border border-border bg-background p-3 font-mono text-xs" />
    <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => setResult(preflightQuestionBatch(draft))}>Check draft or batch</Button><Button variant="outline" onClick={() => { setDraft(QUESTION_DRAFT_TEMPLATE); setResult(null); }}>Typed template</Button><Button variant="outline" onClick={()=>{setDraft(CHOICE_DRAFT_TEMPLATE);setResult(null);}}>Choice template</Button></div>
    {result && <div role="status" className="mt-4 rounded-xl border border-border p-3 text-sm">
      <p className="font-bold">{result.readyForHumanReview ? "Structure passed — awaiting human verification" : "Draft requires corrections"}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">{result.issues.map((issue,i) => <li key={`issue-${i}`} className="text-destructive">{issue}</li>)}{result.warnings.map((warning,i) => <li key={`warning-${i}`} className="text-muted-foreground">{warning}</li>)}</ul>
    </div>}
  </details>;
}
