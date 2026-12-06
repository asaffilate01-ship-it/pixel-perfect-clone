import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnPath } from "@/lib/authReturn";
import { createActionGate } from "@/lib/resumePlay";
import { MailCheck } from "lucide-react";

type AuthSearch = { next?: string | undefined };

export const Route = createFileRoute("/auth")({
  validateSearch: (raw: Record<string, unknown>): AuthSearch => ({ next: safeReturnPath(raw["next"]) }),
  head: () => ({
    meta: [
      { title: "Sign in — Fanzeno" },
      {
        name: "description",
        content: "Sign in to save your Fanzeno streaks, ranked rating and grid history.",
      },
      { property: "og:title", content: "Sign in — Fanzeno" },
      {
        property: "og:description",
        content: "Save your streaks and climb the Fanzeno ranks.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const { user } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [gate] = useState(createActionGate);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (user) void navigate({ href: next || "/", replace: true });
  }, [user, navigate, next]);

  const returnUrl = () => {
    const url = new URL("/auth", window.location.origin);
    if (next) url.searchParams.set("next", next);
    return url.href;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gate.acquire()) return;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: returnUrl(),
            data: { display_name: name || email.split("@")[0] },
          },
        });
        if (error) throw error;
        if (!data.session) { setConfirmation(email.trim()); setPassword(""); return; }
        toast.success("Account created.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await navigate({ href: next || "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      gate.release();
      setBusy(false);
    }
  };

  const google = async () => {
    if (!gate.acquire()) return;
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: returnUrl() });
      if (result.error) throw new Error("Google sign-in failed.");
      if (result.redirected) return;
      await navigate({ href: next || "/", replace: true });
    } catch {
      toast.error("Google sign-in failed. Please try again.");
    } finally {
      gate.release();
      setBusy(false);
    }
  };

  if (confirmation) return (
    <div className="mx-auto w-full max-w-md px-4 py-14">
      <p className="eyebrow">Fanzeno account</p>
      <section className="panel mt-5 p-6" aria-labelledby="confirmation-heading">
        <MailCheck className="size-10 text-primary" aria-hidden />
        <h1 id="confirmation-heading" className="mt-4 text-3xl">Check your email</h1>
        <p role="status" className="mt-3 break-words text-sm text-muted-foreground">If confirmation is required for {confirmation}, follow the link sent to that address. Then sign in to continue to your game.</p>
        <p className="mt-3 text-xs text-muted-foreground">Check spam or junk if the message has not arrived. Your password is not retained on this screen.</p>
        <Button className="mt-5 w-full min-h-11" onClick={() => { setConfirmation(null); setMode("signin"); }}>Back to sign in</Button>
        <Button variant="outline" className="mt-2 w-full min-h-11" onClick={() => { setConfirmation(null); setMode("signup"); setEmail(""); }}>Use another email</Button>
      </section>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-md px-4 py-14">
      <p className="eyebrow">Fanzeno account</p>
      <h1 className="mt-3 text-4xl">{mode === "signin" ? "Welcome back" : "Join the grid"}</h1>

      <div className="panel mt-7 p-6">
        <Button variant="outline" className="w-full min-h-11" disabled={busy} onClick={() => void google()}>
          Continue with Google
        </Button>
        <div className="my-5 flex items-center gap-3 text-[0.62rem] font-bold uppercase tracking-[0.2em] text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or email{" "}
          <span className="h-px flex-1 bg-border" />
        </div>
        <form className="space-y-4" onSubmit={submit}>
          {mode === "signup" && (
            <div className="space-y-2">
              <Label htmlFor="name">Display name</Label>
              <Input id="name" autoComplete="nickname" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              disabled={busy}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              disabled={busy}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <button
          type="button"
          className="mt-4 min-h-11 w-full text-xs text-muted-foreground hover:text-foreground"
          disabled={busy}
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "No account? Sign up" : "Already play here? Sign in"}
        </button>
      </div>
    </div>
  );
}
