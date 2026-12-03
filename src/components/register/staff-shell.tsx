/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Settle } from "@/components/settle";
import { SignOutButton } from "@/components/sign-out";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { StaffRole } from "@/lib/firm-data";
import { countWord } from "@/lib/format";
import { placeItems, todayItems } from "@/lib/today-count";
import { PersonMenu } from "./person-menu";
import { scopeFor, viewerIdOf } from "./project-switch";
import { PauseBar, PauseProvider } from "./recording-pause";

// Poetry's site office. From 1024 px a rail of places at the left: the wordmark, the person,
// the places and a foot. On a phone the rail goes; each page's board is the top of the
// screen and a tab bar of at most four places runs along the bottom. The shell also holds
// the one pause provider for every staff screen.

/**
 * `short` is the tab bar's word on phones under 430 px, where four tabs share the width.
 * `everyProject`: the page lists every project whatever the project switch says, so its
 * count does too.
 */
export type Place = { label: string; href: string; leads?: boolean; short?: string; everyProject?: boolean };

const ROOT: Record<StaffRole, string> = {
  bd: "/staff/bd",
  architect: "/staff/architect",
  site: "/staff/site",
  finance: "/staff/finance",
  admin: "/staff/admin",
};

/** The places in each role's rail, in order. `leads` places show to seniors only. */
export const PLACES: Record<StaffRole, Place[]> = {
  bd: [
    { label: "Today", href: "/staff/bd" },
    { label: "Under discussion", short: "Leads", href: "/staff/bd/prospects", everyProject: true },
    { label: "Onboarding", short: "Onboard", href: "/staff/bd/onboard", everyProject: true },
    { label: "Projects", href: "/staff/bd/projects", everyProject: true },
    { label: "Escalations", href: "/staff/bd/hours" },
  ],
  architect: [
    { label: "Today", href: "/staff/architect" },
    { label: "Designs", href: "/staff/architect/designs", everyProject: true },
    { label: "Tasks", href: "/staff/architect/tasks" },
    { label: "Team", href: "/staff/architect/team", leads: true, everyProject: true },
  ],
  site: [
    { label: "Today", href: "/staff/site" },
    { label: "Request", href: "/staff/site/request" },
    { label: "Tasks", href: "/staff/site/tasks" },
    { label: "Drawings", href: "/staff/site/drawings" },
    { label: "My requests", href: "/staff/site/requests", everyProject: true },
  ],
  finance: [
    { label: "Today", href: "/staff/finance" },
    { label: "Requests", href: "/staff/finance/requests" },
    { label: "Money in", href: "/staff/finance/money" },
    { label: "Money out", href: "/staff/finance/costs" },
    { label: "Vendors", href: "/staff/finance/vendors", everyProject: true },
    { label: "Team", href: "/staff/finance/team", leads: true, everyProject: true },
  ],
  admin: [
    { label: "Today", href: "/staff/admin" },
    { label: "Projects", href: "/staff/admin/projects", everyProject: true },
    { label: "People", href: "/staff/admin/people", everyProject: true },
    { label: "Leads", href: "/staff/admin/leads", everyProject: true },
    { label: "Setup", href: "/staff/admin/setup", everyProject: true },
    { label: "Log", href: "/staff/admin/log", everyProject: true },
    { label: "Performance", href: "/staff/admin/performance", everyProject: true },
  ],
};

const ROLES = Object.keys(ROOT) as StaffRole[];

/** True when `path` is `href` or lies under it. */
function under(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

/** The role a path belongs to, or null for shared staff routes such as a project record. */
export function roleOfPath(pathname: string): StaffRole | null {
  return ROLES.find((role) => under(pathname, ROOT[role])) ?? null;
}

const StaffRoleContext = createContext<StaffRole | null>(null);

/**
 * The role the current staff screen is seen as: from the path on a role's own routes, and
 * the last role used on shared routes such as `/staff/projects/[id]`.
 */
export function useStaffRole(): StaffRole {
  const fromShell = useContext(StaffRoleContext);
  const pathname = usePathname();
  const { lastRole } = useDemo();
  return fromShell ?? roleOfPath(pathname) ?? lastRole;
}

/** Pages that belong to a list place without lying under it, such as a draft's estimate. */
const ALIASES: { prefix: string; href: string }[] = [{ prefix: "/staff/bd/estimate", href: "/staff/bd/onboard" }];

/**
 * The active place: a list place the path lies under (or is an alias of), else Today for the
 * role's own routes. A shared project record lights the role's Projects place, or its first.
 */
function activeHref(pathname: string, role: StaffRole, places: Place[]): string | null {
  const alias = ALIASES.find((a) => under(pathname, a.prefix));
  if (alias && places.some((place) => place.href === alias.href)) return alias.href;
  const list = places.slice(1).find((place) => under(pathname, place.href));
  if (list) return list.href;
  if (under(pathname, ROOT[role])) return ROOT[role];
  if (under(pathname, "/staff/projects")) return (places.find((place) => place.label === "Projects") ?? places[0])?.href ?? null;
  return null;
}

/** "Requests, four waiting" for the screen reader; the ring shows the figure. */
function Count({ n, ring }: { n: number; ring: "rail-count" | "tab-count" }) {
  if (n <= 0) return null;
  return (
    <>
      <span className={ring} aria-hidden="true">
        {n}
      </span>
      <span className="sr-only">, {countWord(n)} waiting</span>
    </>
  );
}

/** The "More" tab on a phone: the places that did not fit, the guide and signing out. */
function MoreSheet({ places, role, active }: { places: Place[]; role: StaffRole; active: string | null }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const holds = places.some((place) => place.href === active);

  useLayoutEffect(() => {
    const details = ref.current;
    return () => {
      if (details) details.open = false;
    };
  }, []);

  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  const item = "flex min-h-12 items-center rounded-xl px-3 text-17 hover:bg-white/70";

  return (
    <details
      ref={ref}
      className="flex min-w-0"
      onKeyDown={(event) => {
        if (event.key === "Escape" && ref.current?.open) {
          // Closing the sheet is all Escape does here: a pause that is running keeps running.
          event.stopPropagation();
          close();
          summaryRef.current?.focus();
        }
      }}
    >
      <summary
        ref={summaryRef}
        className="staff-tab flex-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden"
        aria-current={holds ? "page" : undefined}
      >
        More
      </summary>
      <div className="glass-pop fixed inset-x-2 bottom-[calc(var(--tab-h)+env(safe-area-inset-bottom)+8px)] z-20 p-1.5">
        <ul>
          {places.map((place) => (
            <li key={place.href}>
              <Link
                href={place.href}
                className={`${item} aria-[current=page]:font-semibold`}
                aria-current={place.href === active ? "page" : undefined}
                onNavigate={close}
              >
                {place.label}
              </Link>
            </li>
          ))}
          <li className={places.length > 0 ? "mt-1 border-t border-ink/10 pt-1" : undefined}>
            <Link href={`/help/${role}`} className={item} onNavigate={close}>
              Guide
            </Link>
          </li>
          <li>
            <SignOutButton className={`${item} w-full text-left`} onDone={close} />
          </li>
        </ul>
      </div>
    </details>
  );
}

export function StaffShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const demo = useDemo();
  const firm = useFirm();
  const own = roleOfPath(pathname);
  const role = own ?? demo.lastRole;

  // The shell remembers the last role used, so a shared route such as a project record
  // keeps that role's places.
  const { setLastRole } = demo;
  useEffect(() => {
    if (own) setLastRole(own);
  }, [own, setLastRole]);

  // "See it as" outlines one row for the visit it starts. The shell stays mounted between
  // staff screens, so it clears the choice once the path is no longer the one it points to.
  // It runs on a change of path only and reads the latest choice through a ref, so setting a
  // new one before the navigation lands does not clear it.
  const focus = useRef({ row: demo.focusRow, clear: () => demo.setFocusRow(null) });
  useLayoutEffect(() => {
    focus.current = { row: demo.focusRow, clear: () => demo.setFocusRow(null) };
  });
  useEffect(() => {
    const { row, clear } = focus.current;
    if (row && row.href.split(/[?#]/)[0] !== pathname) clear();
  }, [pathname]);

  const personId = viewerIdOf(role, demo.viewers, demo.session);
  const person = firm.person(personId);
  const places = PLACES[role].filter((place) => !place.leads || person?.senior);
  const active = activeHref(pathname, role, places);
  const scope = scopeFor(role, personId, demo.scope, firm);
  const today = todayItems(firm, role, personId, scope);

  // Today counts the rows its board lists. A list place counts the Today rows that open on it
  // or on a page that belongs to it, for the project its page shows.
  const countOf = (place: Place, index: number) =>
    index === 0
      ? today.length
      : placeItems(firm, role, personId, place.everyProject ? "all" : scope, [
          place.href,
          ...ALIASES.filter((a) => a.href === place.href).map((a) => a.prefix),
        ]).length;

  const tabs = places.length === 4 ? places : places.slice(0, 3);
  const more = places.length === 4 ? [] : places.slice(3);
  const siteBar = pathname === "/staff/site";

  return (
    <StaffRoleContext value={role}>
      <PauseProvider>
        {/* The server draws the starting state; a tab that holds events takes them up as it
            wakes, and nothing fills or moves for that. */}
        <Settle>
          <div
            className="staff-shell glass-world"
            data-site-bar={siteBar ? "" : undefined}
            data-site={role === "site" ? "" : undefined}
          >
            <aside className="staff-rail">
              {/* One left edge, 24 px in, for the mark, the avatar, the places and the foot.
                  The role is said once, under the person's name. */}
              <p className="flex px-6">
                <Brand size="rail" />
              </p>
              <div className="mt-6 px-2.5">
                <PersonMenu role={role} variant="rail" />
              </div>
              <nav aria-label="Places" className="mt-4">
                <ul>
                  {places.map((place, index) => (
                    <li key={place.href}>
                      <Link
                        href={place.href}
                        className="rail-place"
                        aria-current={place.href === active ? "page" : undefined}
                      >
                        <span>{place.label}</span>
                        <Count n={countOf(place, index)} ring="rail-count" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <ul className="rail-foot text-15">
                <li>
                  <Link href={`/help/${role}`} className="link inline-flex min-h-11 items-center text-ink-soft">
                    Guide
                  </Link>
                </li>
                <li>
                  <SignOutButton className="link inline-flex min-h-11 items-center text-ink-soft" />
                </li>
                <li>
                  <Link href="/privacy" className="link inline-flex min-h-11 items-center text-13 text-ink-soft">
                    Privacy
                  </Link>
                </li>
              </ul>
            </aside>

            <main className="staff-main">{children}</main>

            {siteBar && (
              <Link href="/staff/site/request" className="site-bar no-print">
                Request material
              </Link>
            )}

            <nav aria-label="Places" className="staff-tabs no-print">
              {tabs.map((place) => (
                <Link
                  key={place.href}
                  href={place.href}
                  className="staff-tab"
                  aria-current={place.href === active ? "page" : undefined}
                >
                  {place.short ? (
                    <>
                      <span className="truncate max-[429px]:hidden">{place.label}</span>
                      <span className="truncate min-[430px]:hidden">{place.short}</span>
                    </>
                  ) : (
                    <span className="truncate">{place.label}</span>
                  )}
                  <Count n={countOf(place, places.indexOf(place))} ring="tab-count" />
                </Link>
              ))}
              {/* The guide and signing out are in the person menu at the top of the board, so a
                  "More" tab is only spent on places that did not fit. */}
              {more.length > 0 ? <MoreSheet places={more} role={role} active={active} /> : null}
            </nav>

            <PauseBar />
          </div>
        </Settle>
      </PauseProvider>
    </StaffRoleContext>
  );
}
