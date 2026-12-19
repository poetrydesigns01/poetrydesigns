/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { sortAttention, tierOf, waitedDaysOf, type AttentionItem } from "./desk";
import type { DrawingWaitRow } from "./drawings";
import type { Firm } from "./firm";
import type { PersonId, ProjectId, StaffRole } from "./firm-data";
import { urgentWords, waitingHeadline } from "./words";
import { PROJECT_HREF } from "./project-routes";
import { ARCHITECT_PLACE_HREF, SITE_PLACE_HREF } from "./staff-routes";
import { today } from "./clock";

// What each staff Today lists, worked out once, so the board and the rail always agree: the
// board shows `todayItems` as its "Waiting on you" rows and the rail's Today figure is their
// number. A list place in the rail counts the Today rows that open on it (`placeItems`).

export type TodayScope = ProjectId | "all";

/** Where a senior architect answers a junior's work to review, beside the team's other tasks. */
const ARCHITECT_TEAM_HREF = "/staff/architect/team";

/** True when `href` (query and hash aside) is `place` or lies under it. */
function opensOn(href: string, place: string): boolean {
  const path = href.split(/[?#]/)[0];
  return path === place || path.startsWith(`${place}/`);
}

/**
 * Whether a "Mark stage complete" row is for a stage that is not the site's open one (locked by
 * its instalment or by the stage before, or already complete), so not the site's to mark. The
 * stage board's own test (`firm.stageOf`), as `stageLock` in components/site/site-kit.tsx.
 */
function lockedStageRow(firm: Firm, item: AttentionItem): boolean {
  const m = /^stage:([^:]+):(\d+)$/.exec(item.id);
  if (!m) return false;
  const stage = firm.stageOf(m[1] as ProjectId, Number(m[2]));
  return !!stage && stage.state !== "open";
}

/** "Generate the plan" for every opened project that has none yet: the admin's to do. */
function planRows(firm: Firm): AttentionItem[] {
  return firm.projects
    .filter((p) => p.phase !== "draft" && firm.plan(p.id) === null)
    .map((p): AttentionItem => {
      const since = p.invitedAt ?? today();
      const waitedDays = waitedDaysOf(since);
      return {
        id: `no-plan:${p.id}`,
        kind: "exception",
        what: "Generate the plan",
        projectId: p.id,
        projectName: p.name,
        projectCode: p.code || undefined,
        since,
        waitedDays,
        overdueDays: 0,
        tier: tierOf(waitedDays),
        href: PROJECT_HREF.project(p.id),
        action: "Generate",
        approval: false,
      };
    });
}

/**
 * Whether a row may count for a person: it has no project, or it is on a project they hold, or
 * it is what brings them onto one (an invite to join, a draft being onboarded). A row left on a
 * project someone was taken off (their own task there, say) is not theirs to see any more, so it
 * is not counted either: otherwise the badges say 1 over an empty screen.
 */
function heldRow(firm: Firm, held: Set<ProjectId>, x: AttentionItem): boolean {
  if (!x.projectId || held.has(x.projectId)) return true;
  if (x.kind === "invite" || x.kind === "draft") return true;
  return firm.project(x.projectId)?.phase === "draft";
}

/** Every row a role's Today can show for a person, before the project switch. Urgent first. */
function allRows(firm: Firm, role: StaffRole, person: PersonId): AttentionItem[] {
  const held = new Set(firm.assignedProjects(role, person).map((p) => p.id));
  const mine = firm.attentionFor(person).filter((x) => heldRow(firm, held, x));
  switch (role) {
    case "architect": {
      // A senior answers a junior's work to review on the Team page.
      if (!firm.person(person)?.senior) return mine;
      return mine.map((x) => (x.kind === "review" ? { ...x, href: ARCHITECT_TEAM_HREF } : x));
    }
    case "site":
      return mine.filter((x) => !lockedStageRow(firm, x));
    case "admin":
      return sortAttention([...planRows(firm), ...mine]);
    default:
      return mine;
  }
}

/**
 * The rows of a person's Today, urgent first: the board lists exactly these and the rail's
 * Today figure is their number. In a one-project view only that project's rows show, for every
 * role (step 1, D1): so the badge on the project's card, the scoped Today and the rail's Today
 * badge on it are one number. A row with no project (a lead, a draft, a personal task) shows
 * under all projects only, where the "All projects" badge counts it.
 */
export function todayItems(firm: Firm, role: StaffRole, person: PersonId, scope: TodayScope): AttentionItem[] {
  const rows = allRows(firm, role, person);
  return scope === "all" ? rows : rows.filter((x) => x.projectId === scope);
}

/** How many of a list's rows are urgent: what an "urgent" chip beside that list says. */
export function urgentCount(items: AttentionItem[]): number {
  return items.filter((x) => x.tier === "urgent").length;
}

/** A Today's board, worked out once: the rows, their count, the urgent ones and the headline words. */
export type TodayBoard = {
  items: AttentionItem[];
  count: number;
  urgent: number;
  /** The signed-in person's first name, from data ("Shalini"). */
  first: string;
  /** "5 waiting on you, Suresh", or "All clear, Suresh". */
  headline: string;
  /** "2 urgent", or "". */
  state: string;
};

/**
 * Everything a Today's top needs, for every role: the headline counts exactly the rows the
 * "Waiting on you" list shows (and the rail's Today badge counts the same rows), and the urgent
 * chip counts the urgent ones among them. Never hard-codes a name.
 */
export function todayBoard(firm: Firm, role: StaffRole, person: PersonId, scope: TodayScope): TodayBoard {
  const items = todayItems(firm, role, person, scope);
  const urgent = urgentCount(items);
  const first = firm.person(person)?.first ?? "";
  return { items, count: items.length, urgent, first, headline: waitingHeadline(items.length, first), state: urgentWords(urgent) };
}

/**
 * The drawing a "Receive" row is about (`drawing-receive:<drawing id>:<rev>`), or null for any
 * other row. Site Today lists these rows in "Waiting on you" with their Received button
 * (components/site/drawings.tsx ReceiveButton takes this id); the Drawings panel no longer
 * counts them on its own.
 */
export function receiveDrawingId(item: Pick<AttentionItem, "id">): string | null {
  if (!item.id.startsWith("drawing-receive:")) return null;
  const rest = item.id.slice("drawing-receive:".length);
  const cut = rest.lastIndexOf(":");
  return cut > 0 ? rest.slice(0, cut) : rest || null;
}

/**
 * The rows of a person's Today that belong to one project: the badge on its card on the
 * Projects page (projects-home.ts). The same rows as todayItems(..., projectId); a row with no
 * project is on no card and shows under all projects.
 */
export function projectItems(firm: Firm, role: StaffRole, person: PersonId, projectId: ProjectId): AttentionItem[] {
  return allRows(firm, role, person).filter((x) => x.projectId === projectId);
}

/** The architect's rows by section of his Tasks page: his tasks, the client requests, the drawings to do. */
export const ARCHITECT_TASK_PREFIXES = ["task:"];
export const ARCHITECT_REQUEST_PREFIXES = ["change:", "change-msg:", "req:"];
export const ARCHITECT_DRAWING_PREFIXES = ["drawing:", "drawing-fix:", "drawing-flag:", "drawing-query:", "drawing-answer:", "design:"];

/**
 * The row ids each list place also counts (Poetry, 12 Dec, D19): the site's and the architect's
 * rows open where the work is (a stage screen, a change page), so a place counts its rows by the
 * start of their id as well as by where they open. Keyed by the place's address.
 */
export const PLACE_ROW_PREFIXES: Record<string, string[]> = {
  // Poetry, 19 Dec: the site's Tasks takes in its material requests (each row opens the stage's
  // Order material tab); drawing rows count on Today only, since Drawings left the site's rail.
  [SITE_PLACE_HREF.tasks]: ["instruction:", "hold:", "mr:", "mr-check:", "mr-back:", "mr-esc:", "mr-esc-ready:"],
  // Poetry, 19 Dec: the architect's Tasks takes in the drawings to do and the client requests
  // (Drawings and My requests left his rail).
  [ARCHITECT_PLACE_HREF.tasks]: [...ARCHITECT_TASK_PREFIXES, ...ARCHITECT_REQUEST_PREFIXES, ...ARCHITECT_DRAWING_PREFIXES],
  // No prefix of its own: listed so a row that opens on Team (a senior architect's review of a
  // junior's task) counts there only, not under Tasks too.
  "/staff/architect/team": [],
};

/** Every place a prefix table names: a row that opens on one of them belongs to it, not to another place by its id. */
const PREFIX_PLACES = Object.keys(PLACE_ROW_PREFIXES);

/**
 * The rows a list place in the rail counts: the Today rows that open on it (`hrefs`: the
 * place, and any page that belongs to it such as a draft's estimate), and the rows whose id
 * starts with one of its prefixes (PLACE_ROW_PREFIXES) unless they open on another place. Pass
 * the project its page shows, or "all" for a page that lists every project whatever the switch says.
 */
export function placeItems(
  firm: Firm,
  role: StaffRole,
  person: PersonId,
  scope: TodayScope,
  hrefs: string[],
): AttentionItem[] {
  const prefixes = hrefs.flatMap((h) => PLACE_ROW_PREFIXES[h] ?? []);
  const others = PREFIX_PLACES.filter((place) => !hrefs.includes(place));
  return todayItems(firm, role, person, scope).filter(
    (x) =>
      hrefs.some((h) => opensOn(x.href, h)) ||
      (prefixes.some((p) => x.id.startsWith(p)) && !others.some((place) => opensOn(x.href, place))),
  );
}

/**
 * The Head Architect's "Waiting on you" in three columns (2 Dec board), as a split of his Today
 * rows, so the three column counts add up to his Today figure and the urgent chips to its
 * urgent count: client requests (rows of kind "request"), engineer requests (flags to answer,
 * revisions to receive) and team tasks (every other row of his: reviews, his own drawings and
 * tasks, notes). `watch` holds what the team strip shows without counting it as his: his
 * team's drawings late or due and engineers' revisions not yet received (firm.headWaiting).
 * For anyone but the Head Architect, `watch` is empty.
 */
export type HeadColumns = {
  client: AttentionItem[];
  engineer: AttentionItem[];
  team: AttentionItem[];
  /** client + engineer + team: the Today figure. */
  count: number;
  urgent: { client: number; engineer: number; team: number; all: number };
  watch: { engineer: DrawingWaitRow[]; team: DrawingWaitRow[] };
};

/** The rows the engineer and Project Manager column holds: flags to answer, revisions to accept, questions, change messages. */
const ENGINEER_ROW_PREFIXES = ["drawing-flag:", "drawing-receive:", "drawing-query:", "drawing-answer:", "change-msg:"];

export function headColumns(firm: Firm, person: PersonId, scope: TodayScope): HeadColumns {
  const rows = todayItems(firm, "architect", person, scope);
  // Client requests and client changes; then the site's (Project Manager and engineers); then the rest.
  const client = rows.filter((x) => x.kind === "request" || x.id.startsWith("change:"));
  const engineer = rows.filter((x) => !client.includes(x) && ENGINEER_ROW_PREFIXES.some((p) => x.id.startsWith(p)));
  const team = rows.filter((x) => !client.includes(x) && !engineer.includes(x));
  const here = <T extends { projectId: ProjectId }>(list: T[]) => (scope === "all" ? list : list.filter((r) => r.projectId === scope));
  const all = firm.headWaiting(person);
  // Rows already his own (a flag to answer) are counted above; the strip keeps the rest.
  const mine = new Set(rows.map((x) => x.id));
  const watchEngineer = here(all.engineer).filter((r) => !mine.has(`drawing-flag:${r.flag?.id ?? ""}`));
  return {
    client,
    engineer,
    team,
    count: rows.length,
    urgent: { client: urgentCount(client), engineer: urgentCount(engineer), team: urgentCount(team), all: urgentCount(rows) },
    watch: { engineer: watchEngineer, team: here(all.team) },
  };
}

/** One line of the architect dashboard's task summary. */
type SummaryLine = { key: "tasks" | "requests" | "drawings" | "reviews"; label: string; count: number; urgent: number };

/**
 * The architect dashboard's task summary (Poetry, 12 Dec, D22; 19 Dec): the total of his Today
 * and the same rows by the section of Tasks that lists them (his tasks, the client requests, the
 * drawings to do), each line opening that section, plus a lead's reviews on Team.
 */
export function architectTaskSummary(
  firm: Firm,
  person: PersonId,
  scope: TodayScope,
): { client: number; engineer: number; team: number; total: number; urgent: number; lines: SummaryLine[]; words: string } {
  const cols = headColumns(firm, person, scope);
  const all = [...cols.client, ...cols.engineer, ...cols.team];
  const count = (test: (x: AttentionItem) => boolean) => {
    const mine = all.filter(test);
    return { count: mine.length, urgent: urgentCount(mine) };
  };
  // The lines that open a place count what that place's badge counts (every project, as the
  // place lists them): the summary never says 2 beside a Tasks badge of 10.
  const place = (hrefs: string[]) => {
    const rows = placeItems(firm, "architect", person, "all", hrefs);
    return { rows, count: rows.length, urgent: urgentCount(rows) };
  };
  const senior = !!firm.person(person)?.senior;
  const onTasks = place([ARCHITECT_PLACE_HREF.tasks]).rows;
  const section = (prefixes: string[]) => {
    const rows = onTasks.filter((x) => prefixes.some((p) => x.id.startsWith(p)));
    return { count: rows.length, urgent: urgentCount(rows) };
  };
  const review = senior ? place([ARCHITECT_TEAM_HREF]) : count((x) => x.kind === "review");
  const lines: SummaryLine[] = [
    { key: "tasks", label: "Tasks", ...section(ARCHITECT_TASK_PREFIXES) },
    { key: "requests", label: "Client requests", ...section(ARCHITECT_REQUEST_PREFIXES) },
    { key: "drawings", label: "Drawings to do", ...section(ARCHITECT_DRAWING_PREFIXES) },
    { key: "reviews", label: "Reviews", count: review.count, urgent: review.urgent },
  ];
  const parts = [
    { n: cols.client.length, label: "client requests" },
    { n: cols.engineer.length, label: "requests from site" },
    { n: cols.team.length, label: "team tasks" },
  ];
  const words = cols.count === 0 ? "Nothing waiting" : parts.filter((l) => l.n > 0).map((l) => `${l.n} ${l.label}`).join(" · ");
  return { client: cols.client.length, engineer: cols.engineer.length, team: cols.team.length, total: cols.count, urgent: cols.urgent.all, lines, words };
}
