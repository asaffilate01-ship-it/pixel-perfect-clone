import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AuthSearch = { next?: string | undefined };

const safeNext = (value: unknown) =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !/[\\\s]/.test(value) ? value : undefined;

export const Route = createFileRoute("/auth")({
  validateSearch: (raw: Record<string, unknown>): AuthSearch => ({ next: safeNext(raw["next"]) }),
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
        if (!data.session) { toast("Check your email to confirm your account and continue."); return; }
        toast.success("Account created.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await navigate({ href: next || "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: returnUrl(),
    });
    if (result.error) {
      toast.error("Google sign-in failed.");
      return;
    }
    if (result.redirected) return;
    await navigate({ href: next || "/", replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-14">
      <p className="eyebrow">Fanzeno account</p>
      <h1 className="mt-3 text-4xl">{mode === "signin" ? "Welcome back" : "Join the grid"}</h1>

      <div className="panel mt-7 p-6">
        <Button variant="outline" className="w-full" onClick={() => void google()}>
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
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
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
          className="mt-4 w-full text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "No account? Sign up" : "Already play here? Sign in"}
        </button>
      </div>
    </div>
  );
}
