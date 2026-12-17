/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Settle } from "@/components/settle";
import { SignOutButton } from "@/components/sign-out";
import { Icon } from "@/components/admin/glass-kit";
import { sessionAccount, useDemo, useFirm, useStoreReady, type DemoSession } from "@/lib/demo-store";
import type { Person, StaffRole } from "@/lib/firm-data";
import { countWord } from "@/lib/format";
import { financeThirdPlace } from "@/lib/posts";
import { ARCHITECT_PLACE_HREF, HOME_HREF, HOME_LABEL, SITE_PLACE_HREF, STAFF_ROOT, TODAY_HREF, TODAY_LABEL } from "@/lib/staff-routes";
import { placeItems, todayItems } from "@/lib/today-count";
import { PersonMenu } from "./person-menu";
import { scopeFor, viewerIdOf } from "./project-switch";
import { PauseBar, PauseProvider } from "./recording-pause";

// Poetry's site office. From 1024 px a rail of places at the left: the wordmark, the person,
// the places and a foot. On a phone the rail goes; each page's board is the top of the
// screen and a tab bar of five tabs with icons runs along the bottom (14 Dec): the first four
// places and More, or all five when a role has five. The shell also holds the one pause
// provider for every staff screen.
//
// Every role's first place is Projects (the page signing in opens: the projects the person
// holds, as pictures) and its second is Today. The addresses are lib/staff-routes.ts'. Never read
// a place by its position: use homePlace and todayPlace.
//
// The site (project engineers and the Project Manager) and the architects have the same places
// since Poetry's 12 Dec asks, each with its own tasks: Projects, Today, Tasks, Drawings and My
// requests (and Team for a senior architect). The site's places list every house the person
// holds at once, so they count every house too; the architect's Today and Tasks follow the
// project switch.

/** The tab bar's line icons (20 px grid, drawn in the tab's colour). */
type TabIcon =
  | "home"
  | "today"
  | "tasks"
  | "drawings"
  | "requests"
  | "team"
  | "talk"
  | "onboard"
  | "alert"
  | "box"
  | "rupee"
  | "truck"
  | "users"
  | "phone"
  | "setup"
  | "log"
  | "chart"
  | "more"
  | "signout"
  | "privacy"
  | "shut"
  | "open";

const TAB_PATHS: Record<TabIcon, string> = {
  home: "M3 9 10 3.5 17 9v8H3zM8 17v-5h4v5",
  today: "M3.5 5h13v12h-13zM3.5 8.5h13M7 3v4M13 3v4",
  tasks: "M9 5.5h8M9 10h8M9 14.5h8M3 5.5l1.2 1.2L6.5 4.5M3 10l1.2 1.2L6.5 9M3 14.5l1.2 1.2 2.3-2.2",
  drawings: "M3.5 16.5V3.5l13 13zM7 13v-3l3 3z",
  requests: "M4 7h11.5M12.5 4l3 3-3 3M16 13H4.5M7.5 10l-3 3 3 3",
  team: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 3.5a3 3 0 0 1 0 5.5M15 12c2 .6 3 2.4 3 5",
  talk: "M3.5 4.5h13v9H8l-4.5 3.5z",
  onboard: "M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15M10 9v5M7.5 11.5h5",
  alert: "M10 3 18 17H2zM10 8v4M10 14.5v.01",
  box: "M3 7.5 10 4l7 3.5v7L10 18l-7-3.5zM3 7.5l7 3.5 7-3.5M10 11v7",
  rupee: "M6 4h8M6 7.5h8M6 4h2.5a3.5 3.5 0 0 1 0 7H6l6 6",
  truck: "M2 5h10v8H2zM12 8h3.5L18 10.5V13h-6M5 15.5a1.5 1.5 0 1 0 0-.01M14.5 15.5a1.5 1.5 0 1 0 0-.01",
  users: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 3.5a3 3 0 0 1 0 5.5M15 12c2 .6 3 2.4 3 5",
  phone: "M5 3h3l1.5 4-2 1.2a9 9 0 0 0 4.3 4.3L13 10.5l4 1.5v3a2 2 0 0 1-2 2A12 12 0 0 1 3 5a2 2 0 0 1 2-2z",
  setup: "M4 6h12M4 14h12M8 4v4M13 12v4",
  log: "M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15M7.5 10h5M7.5 13h5",
  chart: "M3 17h14M5.5 14V9M10 14V5M14.5 14v-6",
  more: "M5 10h.01M10 10h.01M15 10h.01",
  signout: "M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H7.5",
  privacy: "M10 2.5 16 5v5c0 4-2.7 6.5-6 7.5-3.3-1-6-3.5-6-7.5V5zM7.5 10l1.8 1.8 3.2-3.3",
  shut: "M3.5 3.5h13v13h-13zM8 3.5v13M13.5 8l-2 2 2 2",
  open: "M3.5 3.5h13v13h-13zM8 3.5v13M11.5 8l2 2-2 2",
};

// The rail folds to its icons and opens again (17 Dec). The choice is the browser's own, kept
// between visits; the server and the hydrating pass draw it open.
const RAIL_KEY = "poetry-rail";
const railListeners = new Set<() => void>();

function readRailShut(): boolean {
  try {
    return window.localStorage.getItem(RAIL_KEY) === "shut";
  } catch {
    return false;
  }
}

function subscribeRail(listener: () => void) {
  railListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    railListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function setRailShut(shut: boolean) {
  try {
    if (shut) window.localStorage.setItem(RAIL_KEY, "shut");
    else window.localStorage.removeItem(RAIL_KEY);
  } catch {
    // Storage switched off: the rail still folds for this page.
  }
  railShutNow = shut;
  railListeners.forEach((listener) => listener());
}

/** Kept in memory too, so the rail folds even where storage is switched off. */
let railShutNow: boolean | null = null;

function useRailShut(): boolean {
  return useSyncExternalStore(
    subscribeRail,
    () => railShutNow ?? readRailShut(),
    () => false,
  );
}

/** A place's icon, the same drawing in the rail and on the phone's tab bar. */
function PlaceIcon({ icon }: { icon: TabIcon }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={icon === "more" ? 2.6 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TAB_PATHS[icon]} />
    </svg>
  );
}

/** A tab's icon, with its count on its corner so the word keeps the tab's width. */
function TabMark({ icon, n }: { icon: TabIcon; n: number }) {
  return (
    <span className="relative inline-grid">
      <PlaceIcon icon={icon} />
      {n > 0 && (
        <span className="tab-count absolute -top-1.5 left-[calc(100%-6px)]" aria-hidden="true">
          {n}
        </span>
      )}
    </span>
  );
}

/** What a tab's count says to a screen reader, after the tab's word: ", four waiting". */
function SaidCount({ n }: { n: number }) {
  return n > 0 ? <span className="sr-only">, {countWord(n)} waiting</span> : null;
}

/**
 * `short` is the tab bar's word on phones under 430 px, where five tabs share the width.
 * `everyProject`: the page lists every project whatever the project switch says, so its
 * count does too. `home` marks the role's Projects page (it carries no count) and `today` its
 * Today (it counts the rows its board lists).
 */
type Place = {
  label: string;
  href: string;
  icon: TabIcon;
  leads?: boolean;
  short?: string;
  everyProject?: boolean;
  home?: boolean;
  today?: boolean;
};

const ROOT = STAFF_ROOT;

const home = (role: StaffRole): Place => ({ label: HOME_LABEL, href: HOME_HREF[role], icon: "home", everyProject: true, home: true });
const today = (role: StaffRole): Place => ({ label: TODAY_LABEL, href: TODAY_HREF[role], icon: "today", today: true });

/** The places in each role's rail, in order: Projects, Today, then the role's lists. `leads` places show to seniors only. */
const PLACES: Record<StaffRole, Place[]> = {
  bd: [
    home("bd"),
    today("bd"),
    { label: "Under discussion", short: "Discussion", href: "/staff/bd/prospects", icon: "talk", everyProject: true },
    { label: "Onboarding", href: "/staff/bd/onboard", icon: "onboard", everyProject: true },
    { label: "Escalations", href: "/staff/bd/hours", icon: "alert" },
  ],
  architect: [
    home("architect"),
    today("architect"),
    { label: "Tasks", href: ARCHITECT_PLACE_HREF.tasks, icon: "tasks" },
    // Drawings to upload, flags and questions to answer; the design drawing shelf belongs to it.
    { label: "Drawings", href: ARCHITECT_PLACE_HREF.drawings, icon: "drawings", everyProject: true },
    { label: "My requests", short: "Requests", href: ARCHITECT_PLACE_HREF.requests, icon: "requests", everyProject: true },
    { label: "Team", href: "/staff/architect/team", icon: "team", leads: true, everyProject: true },
  ],
  site: [
    home("site"),
    today("site"),
    // Material is ordered inside the open stage, on the stage's own screen; My requests follows it.
    { label: "Tasks", href: SITE_PLACE_HREF.tasks, icon: "tasks", everyProject: true },
    { label: "Drawings", href: SITE_PLACE_HREF.drawings, icon: "drawings", everyProject: true },
    { label: "My requests", short: "Requests", href: SITE_PLACE_HREF.requests, icon: "requests", everyProject: true },
  ],
  finance: [
    home("finance"),
    today("finance"),
    { label: "Requests", href: "/staff/finance/requests", icon: "box" },
    { label: "Money in", href: "/staff/finance/money", icon: "rupee" },
    { label: "Money out", href: "/staff/finance/costs", icon: "rupee" },
    { label: "Vendors", href: "/staff/finance/vendors", icon: "truck", everyProject: true },
    { label: "Team", href: "/staff/finance/team", icon: "team", leads: true, everyProject: true },
  ],
  admin: [
    home("admin"),
    today("admin"),
    { label: "People", href: "/staff/admin/people", icon: "users", everyProject: true },
    { label: "Leads", href: "/staff/admin/leads", icon: "phone", everyProject: true },
    { label: "Setup", href: "/staff/admin/setup", icon: "setup", everyProject: true },
    { label: "Log", href: "/staff/admin/log", icon: "log", everyProject: true },
    { label: "Performance", short: "Scores", href: "/staff/admin/performance", icon: "chart", everyProject: true },
  ],
};

/** A role's Today: where a project record links back to for business development, finance and the admin (their cards open it). */
export function todayPlace(role: StaffRole): Place {
  return PLACES[role].find((place) => place.today) ?? today(role);
}

const ROLES = Object.keys(ROOT) as StaffRole[];

/** True when `path` is `href` or lies under it. */
function under(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

/** The role a path belongs to, or null for shared staff routes such as a project record. */
function roleOfPath(pathname: string): StaffRole | null {
  return ROLES.find((role) => under(pathname, ROOT[role])) ?? null;
}

/**
 * The role a signed-in person always sees the staff screens as: their own. Only the admin may
 * open every role's screens, so for the admin (and with nobody signed in) this is null and the
 * role comes from the path or the last role used. A Project Manager who types a finance or
 * admin address therefore never sees that role's screens, nor its money.
 */
function sessionStaffRole(session: DemoSession | null): StaffRole | null {
  if (!session || session.role === "client" || session.role === "admin") return null;
  return session.role;
}

const StaffRoleContext = createContext<StaffRole | null>(null);

/**
 * The role the current staff screen is seen as: the signed-in person's own role; for the admin,
 * the path's on a role's own routes and the last role used on shared routes such as
 * `/staff/projects/[id]`.
 */
export function useStaffRole(): StaffRole {
  const fromShell = useContext(StaffRoleContext);
  const pathname = usePathname();
  const { lastRole, session } = useDemo();
  return fromShell ?? sessionStaffRole(session) ?? roleOfPath(pathname) ?? lastRole;
}

/**
 * Pages that belong to a list place without lying under it, such as a draft's estimate, or the
 * architect's design drawing shelf (it lights Drawings, and its rows count there).
 */
const ALIASES: { prefix: string; href: string }[] = [
  { prefix: "/staff/bd/estimate", href: "/staff/bd/onboard" },
  { prefix: ARCHITECT_PLACE_HREF.designs, href: ARCHITECT_PLACE_HREF.drawings },
];

/**
 * The active place: a place the path lies under (Projects, a list, or the place a page is an
 * alias of), else Today for the rest of the role's own routes. A shared project record lights
 * the role's Projects place.
 */
function activeHref(pathname: string, role: StaffRole, places: Place[]): string | null {
  const alias = ALIASES.find((a) => under(pathname, a.prefix));
  if (alias && places.some((place) => place.href === alias.href)) return alias.href;
  // Today's address is the role's whole area, so it is tried last.
  const list = places.find((place) => !place.today && under(pathname, place.href));
  if (list) return list.href;
  if (under(pathname, ROOT[role])) return places.find((place) => place.today)?.href ?? null;
  if (under(pathname, "/staff/projects")) return (places.find((place) => place.home) ?? places[0])?.href ?? null;
  return null;
}

/**
 * The phone's tab bar, five tabs (14 Dec): Projects, Today and the next two places, then More
 * for the rest, in rail order; so the architect's and the site's read Projects, Today, Tasks,
 * Drawings and More (or their fifth place when a role has only five). In finance the third place
 * follows the person's side (step 1, D7): Money in for the accountant, Requests for procurement.
 */
function phoneTabs(role: StaffRole, places: Place[], person: Pick<Person, "role" | "access"> | null): { tabs: Place[]; more: Place[] } {
  if (places.length <= 5) return { tabs: places, more: [] };
  let order = places;
  if (role === "finance") {
    const third = financeThirdPlace(person);
    const at = places.findIndex((place) => place.href === third);
    if (at > 2) order = [...places.slice(0, 2), places[at], ...places.filter((_, i) => i >= 2 && i !== at)];
  }
  return { tabs: order.slice(0, 4), more: order.slice(4) };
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

/**
 * The "More" tab on a phone: the places that did not fit, the guide and signing out. The tab
 * carries the sum of their counts, and each place its own, so a drawing to accept or a
 * delivery to mark is not hidden behind it.
 */
function MoreSheet({ places, role, active, countOf }: { places: Place[]; role: StaffRole; active: string | null; countOf: (place: Place) => number }) {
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
        className="staff-tab flex-1 cursor-pointer list-none flex-col [&::-webkit-details-marker]:hidden"
        aria-current={holds ? "page" : undefined}
      >
        <TabMark icon="more" n={places.reduce((sum, place) => sum + countOf(place), 0)} />
        <span className="max-w-full truncate">More</span>
        <SaidCount n={places.reduce((sum, place) => sum + countOf(place), 0)} />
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
                <span className="flex-1">{place.label}</span>
                <Count n={countOf(place)} ring="rail-count" />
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
  // Everyone but the admin sees the screens as their own role, wherever they are; an address
  // under another role's area is not theirs (a card, then their own Projects page).
  const fixed = sessionStaffRole(demo.session);
  const foreign = fixed !== null && own !== null && own !== fixed;
  const role = fixed ?? own ?? demo.lastRole;

  // The shell remembers the last role used, so a shared route such as a project record
  // keeps that role's places. An area that is not the person's own never sets it.
  const { setLastRole } = demo;
  useEffect(() => {
    if (own && !foreign) setLastRole(own);
  }, [own, foreign, setLastRole]);
  // Their own Projects page (an account may name its own home; read when leaving, not while drawing).
  const router = useRouter();
  const { session } = demo;
  useEffect(() => {
    if (foreign && fixed) router.replace(sessionAccount(session)?.home ?? HOME_HREF[fixed]);
  }, [foreign, fixed, session, router]);

  // A link that picks a row (the architect desk's, to the design shelf) outlines it for the visit it
  // starts. The shell stays mounted between staff screens, so it clears the choice once the
  // path is no longer the one it points to. It runs on a change of path only and reads the
  // latest choice through a ref, so setting a new one before the navigation lands does not
  // clear it.
  const focus = useRef({ row: demo.focusRow, clear: () => demo.setFocusRow(null) });
  useLayoutEffect(() => {
    focus.current = { row: demo.focusRow, clear: () => demo.setFocusRow(null) };
  });
  useEffect(() => {
    const { row, clear } = focus.current;
    if (row && row.href.split(/[?#]/)[0] !== pathname) clear();
  }, [pathname]);

  // The Projects page is where no project is chosen yet: arriving on it puts the choice back to
  // every project, so the rail's figures there and the pages they open read the same projects
  // (a Tasks badge of 1 never opens "Nothing waiting"). A card picked there chooses again. The
  // site's screens always choose a house, so theirs stays. Runs on a change of path only.
  const scopeReset = useRef(() => {});
  useLayoutEffect(() => {
    scopeReset.current = () => {
      const chosen = demo.scope[role];
      if (role !== "site" && chosen && chosen !== "all") demo.setScope(role, "all");
    };
  });
  useEffect(() => {
    if (pathname === HOME_HREF[role]) scopeReset.current();
  }, [pathname, role]);

  const personId = viewerIdOf(role, demo.session);
  const person = firm.person(personId);
  const places = PLACES[role].filter((place) => !place.leads || person?.senior);
  const active = activeHref(pathname, role, places);
  const chosen = scopeFor(role, personId, demo.scope, firm);
  // On the Projects page no project is chosen yet, so the rail counts every project the
  // person holds: its Today figure is then the sum of the badges on the cards (plus the rows
  // with no project), not the figure of whichever project was opened last. The site's Today
  // lists every house at once, so its figure always counts them all.
  const scope = pathname === HOME_HREF[role] || role === "site" ? "all" : chosen;
  const waiting = todayItems(firm, role, personId, scope);
  const ready = useStoreReady();
  const railShut = useRailShut();

  // Today counts the rows its board lists. Projects carries no count: each card says its own.
  // A list place counts the Today rows that open on it or on a page that belongs to it, for
  // the project its page shows. Every badge is a part of Today (audit F17): the drawings the
  // site may chase wait on the architect, so its Drawings page shows them uncounted.
  // The figures wait for the tab's own state: the server and the hydrating pass draw the seed
  // state, whose rows hang on the tab's clock, so a figure drawn before then can differ from
  // the server's by a row and break hydration.
  const countOf = (place: Place) =>
    !ready
      ? 0
      : place.today
      ? waiting.length
      : place.home
        ? 0
        : // A place that follows the project switch counts the project its page will show (F18).
          placeItems(firm, role, personId, place.everyProject ? "all" : role === "site" ? scope : chosen, [
            place.href,
            ...ALIASES.filter((a) => a.href === place.href).map((a) => a.prefix),
          ]).length;

  // The phone's tab bar holds five: Projects, Today and the next two places, then More for the
  // rest (or the fifth place itself when a role has only five). In finance the third tab is the
  // person's own side: Money in for the accountant, Requests for procurement.
  const { tabs, more } = phoneTabs(role, places, person ?? null);

  return (
    <StaffRoleContext value={role}>
      <PauseProvider>
        {/* The server draws the starting state; a tab that holds events takes them up as it
            wakes, and nothing fills or moves for that. */}
        <Settle>
          <div
            className="staff-shell glass-world"
            data-site={role === "site" ? "" : undefined}
            data-rail={railShut ? "shut" : undefined}
          >
            {/* For a keyboard: straight past the places to the screen itself (F68). */}
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-rosewood focus:px-4 focus:py-3 focus:text-15 focus:text-lime">
              Skip to the screen
            </a>
            <aside id="staff-rail" className="staff-rail">
              {/* One left edge, 24 px in, for the mark, the avatar, the places and the foot.
                  The role is said once, under the person's name. Folded, the rail keeps the
                  mark, the avatar and the icons; each place's name stays for a screen reader
                  and shows on hover. */}
              <div className="rail-top">
                <p className="flex min-w-0">
                  <Brand size="rail" designs />
                </p>
                <button
                  type="button"
                  className="rail-toggle"
                  aria-controls="staff-rail"
                  aria-expanded={!railShut}
                  title={railShut ? "Open the sidebar" : "Fold the sidebar"}
                  onClick={() => setRailShut(!railShut)}
                >
                  <PlaceIcon icon={railShut ? "open" : "shut"} />
                  <span className="sr-only">{railShut ? "Open the sidebar" : "Fold the sidebar"}</span>
                </button>
              </div>
              <div className="mt-6 px-2.5">
                <PersonMenu role={role} variant="rail" />
              </div>
              <nav aria-label="Places" className="mt-4">
                <ul>
                  {places.map((place) => (
                    <li key={place.href}>
                      <Link
                        href={place.href}
                        className="rail-place"
                        aria-current={place.href === active ? "page" : undefined}
                        title={railShut ? place.label : undefined}
                      >
                        <span className="rail-place-name">
                          <PlaceIcon icon={place.icon} />
                          <span className="rail-label truncate">{place.label}</span>
                        </span>
                        <Count n={countOf(place)} ring="rail-count" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              {/* The guide is on the phone's More sheet and menu; the rail keeps the way out (17 Dec). */}
              <ul className="rail-foot text-15">
                <li>
                  <SignOutButton className="rail-foot-link w-full">
                    <span className="rail-place-name" title={railShut ? "Sign out" : undefined}>
                      <PlaceIcon icon="signout" />
                      <span className="rail-label">Sign out</span>
                    </span>
                  </SignOutButton>
                </li>
                <li>
                  <Link href="/privacy" className="rail-foot-link" title={railShut ? "Privacy" : undefined}>
                    <span className="rail-place-name">
                      <PlaceIcon icon="privacy" />
                      <span className="rail-label">Privacy</span>
                    </span>
                  </Link>
                </li>
              </ul>
            </aside>

            <main className="staff-main">
              {/* Where the skip link lands. */}
              <span id="main" tabIndex={-1} className="sr-only" />
              {foreign ? <NotYourArea home={HOME_HREF[role]} /> : children}
            </main>

            <nav aria-label="Places" className="staff-tabs no-print">
              {tabs.map((place) => (
                <Link
                  key={place.href}
                  href={place.href}
                  className="staff-tab flex-col"
                  aria-current={place.href === active ? "page" : undefined}
                >
                  <TabMark icon={place.icon} n={countOf(place)} />
                  {place.short ? (
                    <>
                      <span className="max-w-full truncate max-[429px]:hidden">{place.label}</span>
                      <span className="max-w-full truncate min-[430px]:hidden">{place.short}</span>
                    </>
                  ) : (
                    // The tab says the place's own name (D5: the same words as the page title)
                    // under its icon, on one line.
                    <span className="max-w-full truncate">{place.label}</span>
                  )}
                  <SaidCount n={countOf(place)} />
                </Link>
              ))}
              {/* The guide and signing out are in the person menu at the top of the board, so a
                  "More" tab is only spent on places that did not fit. */}
              {more.length > 0 ? <MoreSheet places={more} role={role} active={active} countOf={countOf} /> : null}
            </nav>

            <PauseBar />
          </div>
        </Settle>
      </PauseProvider>
    </StaffRoleContext>
  );
}
/**
 * What a signed-in person reads at an address of another role's area (a finance or admin page
 * typed by a Project Manager): one plain card and the way to their own Projects page, never the
 * page underneath. The shell sends them there straight away.
 */
function NotYourArea({ home }: { home: string }) {
  return (
    <section className="glass mt-6 grid justify-items-center gap-3 px-4 py-10 text-center lg:mt-8" role="status">
      <span className="grid size-12 place-items-center rounded-full bg-ink/10 text-ink-soft" aria-hidden="true">
        <Icon name="lock" className="size-6" />
      </span>
      <h2 className="max-w-sm text-17 font-semibold text-ink">Not on your screens</h2>
      <p className="max-w-sm text-15 text-ink-soft">This part of the portal belongs to another team.</p>
      <Link href={home} className="btn btn-primary min-h-11 px-5 text-15">
        {HOME_LABEL}
      </Link>
    </section>
  );
}
