import { Link } from "@tanstack/react-router";
import { Gamepad2, Menu, Home, Radio, Trophy } from "lucide-react";

import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const tabs = [
  { to: "/", label: "Home", icon: Home },
  { to: "/arcade", label: "Arcade", icon: Gamepad2 },
  { to: "/arcade/rooms", label: "Rooms", icon: Radio },
  { to: "/leaderboard", label: "Ranks", icon: Trophy },
] as const;

const moreLinks = [
  { to: "/compete", label: "Grid challenges" },
  { to: "/competitions", label: "Monthly competitions" },
  { to: "/arcade/rules", label: "Game rules" },
  { to: "/filters", label: "Sports and leagues" },
  { to: "/upgrade", label: "Fanzeno Pro" },
] as const;

/** Thumb-friendly mobile navigation with native safe-area spacing. */
export function MobileTabBar() {
  return (
    <nav className="mobile-tab-bar lg:hidden" aria-label="Primary mobile navigation">
      {tabs.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className="mobile-tab"
          activeProps={{ className: "mobile-tab mobile-tab-active" }}
          activeOptions={{ exact: to === "/" || to === "/arcade" }}
        >
          <Icon className="size-5" aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
      <Sheet>
        <SheetTrigger className="mobile-tab">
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
          </nav>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
