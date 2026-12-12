import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, Languages, LogOut, Shield, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useInboxBell } from "@/lib/notifications";
import { mobileSection } from "@/lib/playerJourney";
import wordmark from "@/assets/fanzeno-wordmark.png";

const nav = [
  { to: "/", hash: "", label: "Home", section: "home" },
  { to: "/arcade", hash: "", label: "Games", section: "arcade" },
  { to: "/compete", hash: "", label: "Arena", section: "compete" },
  { to: "/compete", hash: "private-clubs", label: "Clubs", section: "clubs" },
  { to: "/leaderboard", hash: "", label: "Ranks", section: "ranks" },
  { to: "/upgrade", hash: "", label: "Pro", section: "pro" },
] as const;

export function SiteHeader() {
  const { user, isStaff, displayName, signOut } = useAuth();
  const { unread } = useInboxBell();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hash = useRouterState({ select: (state) => state.location.hash });
  const current = pathname.replace(/\/+$/, "") === "/leaderboard" ? "ranks" : pathname.replace(/\/+$/, "") === "/upgrade" ? "pro" : mobileSection(pathname, hash);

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
              key={item.section}
              to={item.to}
              hash={item.hash}
              className={"inline-flex min-h-11 items-center rounded-md px-1.5 py-2 text-xs font-bold uppercase tracking-[0.08em] xl:px-2 xl:tracking-[0.14em] transition-colors hover:text-foreground " + (current === item.section ? "text-primary" : "text-muted-foreground")}
              aria-current={current === item.section ? "location" : undefined}
              activeOptions={{ exact: true, includeSearch: false, includeHash: true }}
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
