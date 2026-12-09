import { Link, useRouterState } from "@tanstack/react-router";
import { Gamepad2, Menu, Home, Swords, Trophy, LogOut, User, Bell } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { mobileSection } from "@/lib/playerJourney";

import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const tabs = [
  { to: "/", label: "Play", icon: Home, section: "home" },
  { to: "/arcade", label: "Arcade", icon: Gamepad2, section: "arcade" },
  { to: "/compete", label: "Compete", icon: Swords, section: "compete" },
  { to: "/leaderboard", label: "Ranks", icon: Trophy, section: "ranks" },
] as const;

const moreLinks = [
  { to: "/arcade/rooms", label: "Live rooms" },
  { to: "/compete", label: "Grid challenges" },
  { to: "/competitions", label: "Monthly competitions" },
  { to: "/arcade/rules", label: "Game rules" },
  { to: "/filters", label: "Sports and leagues" },
  { to: "/upgrade", label: "Fanzeno Pro" },
] as const;

/** Thumb-friendly mobile navigation with native safe-area spacing. */
export function MobileTabBar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const current = mobileSection(pathname);
  const { user, isStaff, signOut } = useAuth();
  return (
    <nav className="mobile-tab-bar lg:hidden" aria-label="Primary mobile navigation">
      {tabs.map(({ to, label, icon: Icon, section }) => (
        <Link
          key={to}
          to={to}
          className={`mobile-tab${current === section ? " mobile-tab-active" : ""}`}
          aria-current={current === section ? "location" : undefined}
          activeOptions={{ exact: true, includeSearch: false }}
        >
          <Icon className="size-5" aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
      <Sheet>
        <SheetTrigger className={`mobile-tab${current === "more" ? " mobile-tab-active" : ""}`}>
          <Menu className="size-5" />
          <span>More</span>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="z-[70] max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle>More from Fanzeno</SheetTitle>
          <nav aria-label="More destinations" className="mt-4 grid gap-2 sm:grid-cols-2">
            {user ? (
              <>
                <SheetClose asChild><Link className="play-lane" to="/profile"><User className="size-4" aria-hidden /> <span>Your dashboard</span></Link></SheetClose>
                <SheetClose asChild><Link className="play-lane" to="/notifications"><Bell className="size-4" aria-hidden /> <span>Notifications</span></Link></SheetClose>
              </>
            ) : (
              <SheetClose asChild><Link className="play-lane" to="/auth"><User className="size-4" aria-hidden /> <span>Sign in</span></Link></SheetClose>
            )}
            {isStaff && <SheetClose asChild><Link className="play-lane" to="/admin">Staff operations</Link></SheetClose>}
            {moreLinks.map((item) => (
              <SheetClose key={item.to} asChild>
                <Link className="play-lane" to={item.to}>
                  {item.label}
                </Link>
              </SheetClose>
            ))}
            <SheetClose asChild>
              <a className="play-lane" href="/practice/index.html">
                Offline practice
              </a>
            </SheetClose>
            {user && (
              <SheetClose asChild>
                <button type="button" className="play-lane text-left" onClick={() => void signOut()}>
                  <LogOut className="size-4" aria-hidden /> <span>Sign out</span>
                </button>
              </SheetClose>
            )}
          </nav>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
