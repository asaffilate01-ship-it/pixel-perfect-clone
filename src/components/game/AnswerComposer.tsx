import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";

export type AnswerInput = { text: string; method: "typed" | "voice"; confidence: number | null };

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((e: {
        results: ArrayLike<
          ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

/**
 * Private answer entry: type it or speak it. The composer never judges the answer —
 * it hands the text to the caller, who sends it to the server for checking.
 */
export function AnswerComposer({
  onSubmit,
  onPass,
  disabled = false,
  busy = false,
  placeholder = "Type player, team or answer…",
  retainOnSubmit = false,
}: {
  onSubmit: (answer: AnswerInput) => void;
  onPass?: (() => void) | undefined;
  disabled?: boolean;
  busy?: boolean;
  placeholder?: string;
  /** Keep the draft for a retry until the parent replaces this question. */
  retainOnSubmit?: boolean;
}) {
  const [value, setValue] = useState("");
  const [method, setMethod] = useState<"typed" | "voice">("typed");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Ignore callbacks from a stopped or superseded recognition session.
  const stopRecognition = () => {
    const active = rec.current;
    rec.current = null;
    if (!active) return;
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    try { active.stop(); } catch { /* Already stopped or unavailable. */ }
  };

  useEffect(() => {
    setVoiceSupported(!!getRecognition());
    return stopRecognition;
  }, []);

  useEffect(() => {
    if (disabled || busy) {
      stopRecognition();
      setListening(false);
    }
  }, [disabled, busy]);

  const speak = () => {
    if (disabled || busy) return;
    if (listening) {
      stopRecognition();
      setListening(false);
      return;
    }
    const r = getRecognition();
    if (!r) {
      setNotice("Voice entry isn’t available in this browser — type your answer instead.");
      input.current?.focus();
      return;
    }
    stopRecognition();
    rec.current = r;
    setConfidence(null);
    r.lang = navigator.language || "en-GB";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      if (rec.current !== r) return;
      const last = e.results[e.results.length - 1];
      if (!last) return;
      const alt = last[0];
      if (!alt) return;
      setValue(alt.transcript);
      setMethod("voice");
      if (last.isFinal) {
        setConfidence(Number.isFinite(alt.confidence) && alt.confidence >= 0 && alt.confidence <= 1 ? alt.confidence : null);
        stopRecognition();
        setListening(false);
      }
    };
    r.onerror = () => {
      if (rec.current !== r) return;
      stopRecognition();
      setListening(false);
      setNotice("Voice unavailable — type your answer instead.");
    };
    r.onend = () => {
      if (rec.current !== r) return;
      stopRecognition();
      setListening(false);
    };
    setNotice("");
    setListening(true);
    try {
      r.start();
    } catch {
      stopRecognition();
      setListening(false);
      setNotice("Voice entry could not start. You can still type your answer.");
      input.current?.focus();
    }
  };

  const send = () => {
    const clean = value.trim();
    if (!clean || disabled || busy || listening || rec.current) return;
    onSubmit({ text: clean, method, confidence: method === "voice" ? confidence : null });
    if (!retainOnSubmit) {
      setValue("");
      setMethod("typed");
      setConfidence(null);
    }
  };

  return (
    <div
      aria-busy={busy}
      className={`game-card mt-4 p-3 sm:p-4 transition-colors ${listening ? "border-t-4 border-primary" : ""}`}
    >
      <p className="text-[0.58rem] font-black uppercase tracking-[0.18em] text-muted-foreground">
        Your private answer
      </p>
      <div
        className={`mt-3 flex items-center gap-2 rounded-full border bg-background/80 p-1.5 pl-4 transition-all shadow-inner ${
          listening ? "border-primary/60 shadow-[0_0_18px_-4px] shadow-primary/30" : "border-border"
        }`}
      >
        <input
          ref={input}
          value={value}
          disabled={disabled || busy}
          onChange={(e) => {
            stopRecognition();
            setListening(false);
            setValue(e.target.value);
            setMethod("typed");
            setConfidence(null);
            setNotice("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={listening ? "Listening…" : placeholder}
          aria-label="Your answer"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="button"
          size="icon"
          variant={listening ? "default" : "outline"}
          className={`size-11 shrink-0 rounded-full ${listening ? "" : "border-gold/50 text-gold hover:bg-gold/10 hover:text-gold"}`}
          aria-label={listening ? "Stop listening" : "Speak answer"}
          onClick={speak}
          disabled={disabled || busy}
          title={voiceSupported ? "Speak your answer" : "Voice not supported here"}
        >
          {voiceSupported ? <Mic className="size-4" /> : <MicOff className="size-4" />}
        </Button>
        <Button
          type="button"
          size="icon"
          className="size-11 shrink-0 rounded-full"
          aria-label="Submit answer"
          onClick={send}
          disabled={disabled || busy || listening || !value.trim()}
        >
          <Send className="size-4" />
        </Button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span role="status" aria-live="polite">
          {notice || (busy ? "Checking your answer…" : listening ? "Listening. Stop or finish speaking, then review your answer before sending." : "Type from memory or review your voice transcript. Accepted spelling and name variants depend on the verified answer key.")}
        </span>
        {onPass && (
          <button
            type="button"
            onClick={() => { stopRecognition(); setListening(false); onPass(); }}
            disabled={disabled || busy || listening}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <SkipForward className="size-3.5" /> Pass
          </button>
        )}
      </div>
    </div>
  );
}
