import { Link, useRouterState } from "@tanstack/react-router";
import { Gamepad2, Home, Swords, Trophy, LogOut, User, Bell, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { mobileSection } from "@/lib/playerJourney";

import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const tabs = [
  { to: "/", hash: "", label: "Home", icon: Home, section: "home" },
  { to: "/arcade", hash: "", label: "Games", icon: Gamepad2, section: "arcade" },
  { to: "/compete", hash: "", label: "Arena", icon: Swords, section: "compete" },
  { to: "/compete", hash: "private-clubs", label: "Clubs", icon: Users, section: "clubs" },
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
  const hash = useRouterState({ select: (state) => state.location.hash });
  const current = mobileSection(pathname, hash);
  const { user, isStaff, signOut } = useAuth();
  return (
    <nav className="mobile-tab-bar lg:hidden" aria-label="Primary mobile navigation">
      {tabs.map(({ to, hash, label, icon: Icon, section }) => (
        <Link
          key={section}
          to={to}
          hash={hash}
          className={`mobile-tab${current === section ? " mobile-tab-active" : ""}`}
          aria-current={current === section ? "location" : undefined}
          activeOptions={{ exact: true, includeSearch: false, includeHash: true }}
        >
          <Icon className="size-5" aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
      <Sheet>
        <SheetTrigger className={`mobile-tab${current === "more" ? " mobile-tab-active" : ""}`}>
          <User className="size-5" aria-hidden />
          <span>You</span>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="z-[70] max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle>Your Fanzeno</SheetTitle>
          <nav aria-label="More destinations" className="mt-4 grid gap-2 sm:grid-cols-2">
            {user ? (
              <>
                <SheetClose asChild><Link className="play-lane" to="/profile"><User className="size-4" aria-hidden /> <span>Your dashboard</span></Link></SheetClose>
                <SheetClose asChild><Link className="play-lane" to="/notifications"><Bell className="size-4" aria-hidden /> <span>Notifications</span></Link></SheetClose>
              </>
            ) : (
              <SheetClose asChild><Link className="play-lane" to="/auth"><User className="size-4" aria-hidden /> <span>Sign in</span></Link></SheetClose>
            )}
            <SheetClose asChild><Link className="play-lane" to="/leaderboard"><Trophy className="size-4" aria-hidden /> <span>Rankings</span></Link></SheetClose>
            <SheetClose asChild><Link className="play-lane" to="/compete" hash="private-connections"><Users className="size-4" aria-hidden /> <span>Friends and rivals</span></Link></SheetClose>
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
