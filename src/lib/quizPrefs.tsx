import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { canApplyRemotePreference, preferenceSaveStatus, preferenceStorageKey, type PreferenceSave } from "@/lib/preferenceStorage";

/** Era buckets shared by every quiz mode (mirrors the v0.4 mobile filter). */
export const ERAS = [
  { id: "all", label: "All time", start: null, end: null },
  { id: "current", label: "Current season", start: 2026, end: null },
  { id: "2020", label: "2020s", start: 2020, end: 2029 },
  { id: "2010", label: "2010s", start: 2010, end: 2019 },
  { id: "2000", label: "2000s", start: 2000, end: 2009 },
  { id: "classic", label: "Before 2000", start: null, end: 1999 },
] as const;

export type EraId = (typeof ERAS)[number]["id"];

/** Question focus buckets (v0.10). */
export const QUESTION_FOCUS = [
  "Mixed",
  "Players & careers",
  "Teams & titles",
  "Stats & records",
  "Awards & honours",
  "Venues & events",
  "Images & badges",
] as const;
export type QuestionFocus = (typeof QUESTION_FOCUS)[number];

export type ScopePick = { id: string; name: string } | null;

export type QuizPrefs = {
  sport: string;
  /** null = whole sport. Otherwise a competitions.id */
  competitionId: string | null;
  competitionName: string | null;
  era: EraId;
  /** Optional drill-down to a team-like or person-like scope entity (v0.10). */
  team?: ScopePick;
  person?: ScopePick;
  focus?: QuestionFocus;
};

export const DEFAULT_PREFS: QuizPrefs = {
  sport: "football",
  competitionId: null,
  competitionName: null,
  era: "all",
  team: null,
  person: null,
  focus: "Mixed",
};

function readLocal(key: string): QuizPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<QuizPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeLocal(key: string, next: QuizPrefs): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

type Ctx = {
  prefs: QuizPrefs;
  hydrated: boolean;
  setPrefs: (next: QuizPrefs) => Promise<PreferenceSave>;
};
const QuizPrefsContext = createContext<Ctx | null>(null);

export function QuizPrefsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const key = preferenceStorageKey(userId);
  const [local, setLocal] = useState<{ key: string; prefs: QuizPrefs } | null>(null);
  const revision = useRef(0);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const currentKey = useRef(key);
  // An old account's preferences never render after an identity transition.
  const prefs = local?.key === key ? local.prefs : DEFAULT_PREFS;
  const hydrated = local?.key === key;

  useEffect(() => {
    currentKey.current = key;
    let cancelled = false;
    const initialRevision = ++revision.current;
    setLocal({ key, prefs: readLocal(key) });
    if (userId) {
      void supabase.from("profiles").select("quiz_preferences").eq("id", userId).maybeSingle()
        .then(({ data, error }) => {
          if (error || !data?.quiz_preferences || !canApplyRemotePreference(initialRevision, revision.current, cancelled)) return;
          const p = data.quiz_preferences as Partial<QuizPrefs>;
          if (!p.sport && !p.competitionId && (!p.era || p.era === "all")) return;
          const next = { ...DEFAULT_PREFS, ...p };
          setLocal({ key, prefs: next });
          writeLocal(key, next);
        }, () => {});
    }
    return () => { cancelled = true; };
  }, [key, userId]);

  const setPrefs = useCallback(async (next: QuizPrefs): Promise<PreferenceSave> => {
    revision.current++;
    setLocal({ key, prefs: next });
    const stored = writeLocal(key, next);
    if (!userId) return preferenceSaveStatus(stored, false);
    // Serialize writes so rapid filter changes cannot save in reverse order.
    const save = pending.current.catch(() => undefined).then(async () => {
      if (currentKey.current !== key) return false;
      const { data, error } = await supabase.from("profiles").update({
        quiz_preferences: { scope: next.competitionId ? "competition" : "all", ...next },
      }).eq("id", userId).select("id").maybeSingle();
      return !error && data?.id === userId;
    }).catch(() => false);
    pending.current = save;
    return preferenceSaveStatus(stored, await save);
  }, [key, userId]);

  const value = useMemo(() => ({ prefs, hydrated, setPrefs }), [prefs, hydrated, setPrefs]);
  return <QuizPrefsContext.Provider value={value}>{children}</QuizPrefsContext.Provider>;
}

export function useQuizPrefs() {
  const ctx = useContext(QuizPrefsContext);
  if (!ctx) throw new Error("useQuizPrefs must be used inside QuizPrefsProvider");
  return ctx;
}

/** Short human label for the active scope, e.g. "EPL · 2010s". */
export function scopeLabel(prefs: QuizPrefs, sportName?: string) {
  const parts = [prefs.competitionName ?? (sportName ? `All ${sportName}` : "All")];
  if (prefs.team) parts.push(prefs.team.name);
  if (prefs.person) parts.push(prefs.person.name);
  const era = ERAS.find((e) => e.id === prefs.era);
  if (era && era.id !== "all") parts.push(era.label);
  return parts.join(" · ");
}
