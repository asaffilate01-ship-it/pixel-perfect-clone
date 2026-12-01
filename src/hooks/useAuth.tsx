import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isStaff: boolean;
  displayName: string | null;
  /** null until the profile has loaded; false means the four-step setup has not been completed. */
  onboarded: boolean | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  loading: true,
  isStaff: false,
  displayName: null,
  onboarded: null,
  refresh: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const currentUser = useRef<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    let generation = 0;
    const hydrate = async (next: Session | null) => {
      if (cancelled) return;
      const request = ++generation;
      const isCurrent = () => !cancelled && request === generation;
      const id = next?.user.id ?? null;
      if (id !== currentUser.current) {
        currentUser.current = id;
        setIsStaff(false);
        setDisplayName(null);
        setOnboarded(null);
        setLoading(!!id);
      }
      setSession(next);
      if (!next?.user) {
        setLoading(false);
        return;
      }
      const [roles, profileResult] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", next.user.id),
        supabase
          .from("profiles")
          .select("display_name, onboarded_at")
          .eq("id", next.user.id)
          .maybeSingle(),
      ]);
      if (!isCurrent()) return;
      setIsStaff(
        (roles.data ?? []).some((r) =>
          ["moderator", "content_editor", "admin", "owner"].includes(r.role),
        ),
      );
      setLoading(false);
      if (profileResult.error) return;
      const profile = profileResult.data;
      const fallback =
        (next.user.user_metadata?.["display_name"] as string | undefined) ??
        next.user.email?.split("@")[0] ??
        "Fan";

      if (!profile) {
        const { error } = await supabase
          .from("profiles")
          .upsert(
            { id: next.user.id, display_name: fallback },
            { onConflict: "id", ignoreDuplicates: true },
          );
        if (!isCurrent() || error) return;
        setDisplayName(fallback);
        setOnboarded(false);
      } else {
        setDisplayName(profile.display_name ?? fallback);
        setOnboarded(Boolean(profile.onboarded_at));
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (generation === 0) void hydrate(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      void hydrate(next);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [tick]);

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isStaff,
      displayName,
      onboarded,
      refresh: async () => setTick((t) => t + 1),
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [session, loading, isStaff, displayName, onboarded],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
