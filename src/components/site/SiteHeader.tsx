import { Link } from "@tanstack/react-router";
import { Bell, Languages, LogOut, Shield, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useInboxBell } from "@/lib/notifications";
import { useQuizPrefs } from "@/lib/quizPrefs";
import wordmark from "@/assets/fanzeno-wordmark.png";

const nav = [
  { to: "/", label: "Play" },
  { to: "/arcade", label: "Arcade" },
  { to: "/compete", label: "Compete" },
  { to: "/clue/$sport", label: "Clue" },
  { to: "/arcade/rooms", label: "Rooms" },
  { to: "/competitions", label: "Events" },
  { to: "/leaderboard", label: "Ranks" },
  { to: "/upgrade", label: "Pro" },
] as const;

export function SiteHeader() {
  const { user, isStaff, displayName, signOut } = useAuth();
  const { unread } = useInboxBell();
  const { prefs } = useQuizPrefs();

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-3 sm:px-4">
        <Link to="/" className="flex items-center" aria-label="Fanzeno home">
          <img
            src={wordmark}
            alt="Fanzeno"
            className="h-7 w-auto lg:h-9"
            width={1820}
            height={512}
          />
        </Link>

        <nav className="ml-2 hidden min-w-0 items-center gap-0 lg:flex xl:ml-4 xl:gap-1">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              params={(item.to === "/clue/$sport" ? { sport: prefs.sport } : undefined) as never}
              className="inline-flex min-h-11 items-center rounded-md px-1.5 py-2 text-xs font-bold uppercase tracking-[0.08em] xl:px-2 xl:tracking-[0.14em] text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "text-primary" }}
              activeOptions={{ exact: item.to === "/" || item.to === "/arcade" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-2">
          <span className="hidden items-center gap-1 text-[0.62rem] font-bold uppercase tracking-[0.2em] text-muted-foreground xl:flex">
            <Languages className="size-3.5" /> EN
          </span>
          {isStaff && (
            <Button asChild variant="outline" size="sm">
              <Link to="/admin">
                <Shield className="size-4" />
                <span className="sr-only sm:not-sr-only">Ops</span>
              </Link>
            </Button>
          )}
          {user ? (
            <div className="flex items-center gap-1">
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
              >
                <Link to="/notifications" className="relative">
                  <Bell className="size-4" />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.55rem] font-black text-destructive-foreground">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/profile" className="min-h-11 min-w-11" aria-label="Your dashboard">
                  <User className="size-4" />
                  <span className="hidden max-w-28 truncate xl:inline">{displayName}</span>
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="hidden size-11 lg:inline-flex"
                aria-label="Sign out"
                onClick={() => void signOut()}
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          ) : (
            <Button asChild size="sm">
              <Link to="/auth">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
