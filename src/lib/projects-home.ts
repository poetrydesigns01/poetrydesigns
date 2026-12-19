/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { AttentionItem, LeadInbox, ProjectThumbnail } from "./desk";
import type { Firm, ProjectView } from "./firm";
import type { PersonId, ProjectId, StaffRole } from "./firm-data";
import { listWords } from "./format";
import { LINE_WORDS, lineOfRole, type Line, type LinePerson } from "./hierarchy";
import type { Tone } from "./portal";
import { projectTitle } from "./project-label";
import { PROJECT_HREF } from "./project-routes";
import { HOME_HREF, TODAY_HREF } from "./staff-routes";
import { emptyProjects, type EmptyWork } from "./empty-words";
import { financeSide } from "./posts";
import { projectItems, todayItems, urgentCount } from "./today-count";
import { completeWords, leadsHeadline, leadsSplitWords, urgentWords, waitingHeadline } from "./words";

// The staff's first page (Poetry, 7 Dec): the projects a person holds, as cards to pick from.
// Each card is the project's picture, its name (business development reads the code), its
// stage in a few words, how far the whole job has got, the number of the viewer's Today rows on
// it, and a few small markers. Picking a card sets the role's project scope and opens the project
// (Poetry, 19 Dec: one project structure for every role, projects list then project).
// This module works the cards out from the finished firm: the list is hierarchy.ts'
// assignedProjects, the count is today-count.ts' rows, the progress and the site markers are
// the stage board's (site-stages.ts). Pure; no clock.

type CardMarkerKind =
  /** The week's photos: "Photos due Sat", "Photos 4 days late". */
  | "photos"
  /** The open stage is past its days: "Stage 4 · 3 days late". */
  | "stage"
  /** A stage has just unlocked and work has not begun: "Stage 5 open". */
  | "stage-open"
  /** An instalment is with the client: "Payment due", "Payment overdue". */
  | "payment"
  /** The client says she has paid: "Payment to confirm". */
  | "confirm"
  /** Drawings late or to correct: "2 drawings late". */
  | "drawing"
  /** A client request waits on the Project Head: "Client request". */
  | "request"
  /** A request was escalated to business development: "Escalated". */
  | "escalation"
  /** The client's latest score is low: "Scored 5". */
  | "feedback"
  /** The client has not signed in yet: "Not signed in". */
  | "invite"
  /** An instalment is in full and its stage waits for procurement's green signal (Poetry, 19 Dec): "Green signal to give". */
  | "signal"
  /** A site chased a material request procurement has not ordered (Poetry, 19 Dec): "Request escalated". */
  | "material-escalation"
  /** Nobody of the viewer's line is on a project being built (the head of a line's cards only): "No site engineer yet". */
  | "unassigned";

export type CardMarker = { kind: CardMarkerKind; words: string; tone: Tone };

/** The markers each role's cards carry, most pressing first. Everything else is left off that role's cards. The site's never name a payment (12 Dec). */
const CARD_MARKERS: Record<StaffRole, CardMarkerKind[]> = {
  site: ["photos", "stage", "stage-open", "unassigned"],
  bd: ["payment", "escalation", "feedback", "invite", "stage"],
  architect: ["drawing", "request", "stage"],
  // The accountant's: money with the client. Procurement's are FINANCE_PROCUREMENT_MARKERS.
  finance: ["confirm", "payment", "unassigned"],
  admin: ["stage", "photos", "payment", "confirm", "drawing", "escalation", "feedback", "invite"],
};

/**
 * Procurement's cards (the procurement lead and his staff): a stage just open (its materials to
 * order) and, for the lead, nobody of his line on a site. Never the accountant's payment
 * markers, which are not theirs to act on (step 1, D6).
 */
const FINANCE_PROCUREMENT_MARKERS: CardMarkerKind[] = ["material-escalation", "signal", "stage-open", "unassigned"];

/** One project on the first page. */
export type ProjectCard = {
  projectId: ProjectId;
  project: ProjectView;
  /** What the card is called for this role (projectTitle): the code for business development, the name for everyone else. */
  title: string;
  /** The small second name: the code under the name; "" for business development and for a project with no code. */
  sub: string;
  name: string;
  code: string;
  /** The picture: the one uploaded (the 3D elevation), else the drawn house of its category. */
  picture: ProjectThumbnail;
  phase: ProjectView["phase"];
  /** The stage in a few words: "Stage 4 · First floor block work", "Stage 5 · Payment due", "In design", "Handed over". */
  stageWords: string;
  /** How far the whole job has got, 0 to 100 (firm.projectProgressView): the card's bar. */
  percent: number;
  /** The whole project in words, the same for staff and client: "42% complete". */
  completeWords: string;
  /** The stage's own figure, always with its stage: "Stage 4: 55%", "Design: 68%", "Handed over". */
  progressWords: string;
  /** The viewer's Today rows on this project: the round badge. */
  count: number;
  /** How many of them are urgent: the badge is brick when this is above 0. */
  urgent: number;
  /** Those rows, urgent first: exactly what Today lists once the card is picked (todayItems for this project). */
  items: AttentionItem[];
  /** Small markers for this role, most pressing first; show one or two. */
  markers: CardMarker[];
  /** Who of the viewer's line is on it (the admin: the Project Head and the client contact). */
  line: LinePerson[];
  /** Them in a few words: "Manjunath", "Lakshmi, with Karan", "No site engineer yet". */
  lineWords: string;
  /** The viewer may hand it down (the head of a line or the admin). Show the Assign control only when demo.mayDelegate agrees. */
  canDelegate: boolean;
  /** Where the card opens, after demo.setScope(role, projectId): the project's own page, for every role (19 Dec). */
  href: string;
};

/** The quieter card that opens Today across every project the person holds. No role but the site has it. */
export type AllProjectsCard = {
  /** How many projects it stands for. */
  projects: number;
  /** Every Today row the person has, with or without a project: the rail's Today figure under "all". */
  count: number;
  urgent: number;
  /** The role's Today, after demo.setScope(role, "all"). */
  href: string;
};

type ProjectsHome = {
  role: StaffRole;
  personId: PersonId;
  /** "Rohan". */
  first: string;
  /** The page itself. */
  href: string;
  /** Sees every opened project: the head of a line, accounts or the admin. */
  everyProject: boolean;
  /** May hand projects down: the head of a line or the admin. */
  delegates: boolean;
  /** The line the person works in; null for the admin. */
  line: Line | null;
  cards: ProjectCard[];
  /** Null for the site (a site is always looked at one at a time). */
  all: AllProjectsCard | null;
  /** Every Today row the person has, and how many are urgent. */
  waiting: number;
  urgent: number;
  /** Rows on no card: with no project (a lead, a draft, a personal task) or on a project outside the list. They show under all projects. */
  loose: number;
  /** Business development only: the new leads and follow-ups that head the page. */
  leads: LeadInbox | null;
  /**
   * The page's top line. Business development counts new leads and follow-ups, so it never says
   * "waiting on you": "7 leads and follow-ups, Rohan". Everyone else: every Today row waiting on
   * them, the same number as the "All projects" badge and the rail's Today badge on this page:
   * "11 waiting on you, Vikram". "All clear, Suresh" with none.
   */
  headline: string;
  /** "3 urgent" under the headline (the urgent rows of what the headline counts), or "". */
  state: string;
  /** Business development only: "5 new · 2 follow-ups"; "" for everyone else. */
  leadsLine: string;
  /** The card to show instead of the cards when the person holds no project; null when they hold some. */
  empty: EmptyWork | null;
};

/** The cards, merged into \`useFirm()\`. */
export type HomeApi = {
  /** The projects a person holds, as cards, in the firm's order (handed-over ones last). */
  projectCards: (role: StaffRole, person: PersonId) => ProjectCard[];
  /** One card. */
  projectCard: (role: StaffRole, person: PersonId, projectId: ProjectId) => ProjectCard | null;
  /** The whole first page for a person: the cards, the "All projects" figures, the leads (BD) and the headline. */
  projectsHome: (role: StaffRole, person: PersonId) => ProjectsHome;
};

/** A project's stage in a few words, for a card. The site's never name a payment: "Stage 5 · Waiting on the office". */
function cardStageWords(firm: Firm, p: ProjectView, role: StaffRole): string {
  if (p.phase === "handed-over") return "Handed over";
  if (p.phase === "draft") return "Onboarding";
  const board = firm.stageBoard(p.id);
  if (p.phase === "building" && board) {
    if (board.open) return `Stage ${board.open.n} · ${role === "site" && board.open.onHold ? "On hold" : board.open.label}`;
    if (board.next) return `Stage ${board.next.n} · ${role === "site" ? board.next.siteStatusWords : board.next.statusWords}`;
    return "All stages complete";
  }
  return p.phase === "invited" ? "Invited" : "In design";
}

/** Every marker a project has, whoever is looking; cardMarkers keeps a role's own. */
function allMarkers(firm: Firm, p: ProjectView): CardMarker[] {
  const out: CardMarker[] = [];
  if (p.phase === "draft" || p.phase === "handed-over") return out;
  const board = firm.stageBoard(p.id);
  // The weekly photos and a late stage, as the stage board says them.
  for (const m of firm.siteMarkers(p.id)) if (m.kind !== "payment") out.push({ kind: m.kind, words: m.words, tone: m.tone });
  const open = p.phase === "building" ? (board?.open ?? null) : null;
  if (open && !open.begun && !open.late) out.push({ kind: "stage-open", words: `Stage ${open.n} open`, tone: "progress" });
  // Money with the client, and money she says she has sent.
  const pays = firm.payments(p.id);
  const due = pays.filter((s) => s.state === "due");
  if (due.length > 0) {
    const overdue = due.some((s) => s.overdueDays > 0);
    out.push({ kind: "payment", words: overdue ? "Payment overdue" : "Payment due", tone: overdue ? "late" : "waiting" });
  }
  if (pays.some((s) => s.state === "client-paid")) out.push({ kind: "confirm", words: "Payment to confirm", tone: "waiting" });
  // Procurement's (Poetry, 19 Dec): a green signal to give, and a request the site chased.
  if (pays.some((s) => s.awaitingSignal)) out.push({ kind: "signal", words: "Green signal to give", tone: "waiting" });
  const chased = firm.requests.some(
    (r) => r.projectId === p.id && r.escalations.length > 0 && r.approval === "approved" && (r.status === "New" || r.status === "Seen" || r.status === "PO in part"),
  );
  if (chased) out.push({ kind: "material-escalation", words: "Request escalated", tone: "late" });
  const late = firm.drawings.filter((d) => d.projectId === p.id && (d.overdue || d.correcting)).length;
  if (late > 0) out.push({ kind: "drawing", words: late === 1 ? "1 drawing late" : `${late} drawings late`, tone: "late" });
  const requests = firm.clientRequests.filter((r) => r.projectId === p.id);
  if (requests.some((r) => r.waitingOn === "head" && !r.escalation?.open)) out.push({ kind: "request", words: "Client request", tone: "waiting" });
  if (requests.some((r) => r.escalation?.open)) out.push({ kind: "escalation", words: "Escalated", tone: "late" });
  const latest = firm.npsForProject(p.id).latest;
  if (latest?.band === "detractor") out.push({ kind: "feedback", words: `Scored ${latest.score}`, tone: "late" });
  if (p.phase === "invited" && !p.clientSignedInOn) out.push({ kind: "invite", words: "Not signed in", tone: "waiting" });
  return out;
}

/** The markers a role's card carries for a project, most pressing first. */
function cardMarkers(firm: Firm, role: StaffRole, person: PersonId, p: ProjectView): CardMarker[] {
  const all = allMarkers(firm, p);
  // The site never sees a payment marker (12 Dec): CARD_MARKERS.site leaves it out.
  // The head of a line with nobody of his line on a project being built (he himself counts:
  // the procurement lead buys for a project he has not handed down).
  const line = lineOfRole(firm.person(person)?.role);
  if (line && (line === "site" || line === "finance") && firm.isLineHead(person) && p.phase === "building") {
    if (firm.lineOn(p.id, line).length === 0) all.push({ kind: "unassigned", words: LINE_WORDS[line].none, tone: "waiting" });
  }
  const order = role === "finance" && financeSide(firm.person(person)) === "procurement" ? FINANCE_PROCUREMENT_MARKERS : CARD_MARKERS[role];
  return all.filter((m) => order.includes(m.kind)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

function lineWordsOf(line: Line | null, on: LinePerson[]): string {
  if (!line) return on.map((x) => x.first).join(" · ");
  if (on.length === 0) return LINE_WORDS[line].none;
  if (line === "architect") {
    const head = on.find((x) => x.slot === "head");
    const members = on.filter((x) => x.slot === "member").map((x) => x.first);
    return `${head?.first ?? LINE_WORDS.architect.none}${members.length > 0 ? `, with ${listWords(members)}` : ""}`;
  }
  return listWords(on.map((x) => x.first));
}

export function deriveHome(firmOf: () => Firm): HomeApi {
  const cache = new Map<string, ProjectCard[]>();
  const homes = new Map<string, ProjectsHome>();

  const cards = (role: StaffRole, person: PersonId): ProjectCard[] => {
    const key = `${role}:${person}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const firm = firmOf();
    const line = lineOfRole(firm.person(person)?.role);
    const mine = firm.assignedProjects(role, person);
    const ordered = [...mine.filter((p) => p.phase !== "handed-over"), ...mine.filter((p) => p.phase === "handed-over")];
    const list = ordered.map((p): ProjectCard => {
      const items = projectItems(firm, role, person, p.id);
      const progress = firm.projectProgressView(p.id);
      const title = projectTitle(p, role);
      // The admin has no line: the Project Head and the client's contact stand for the team.
      const on = line ? firm.lineOn(p.id, line) : [...firm.lineOn(p.id, "architect").filter((x) => x.slot === "head"), ...firm.lineOn(p.id, "bd")];
      return {
        projectId: p.id,
        project: p,
        title,
        sub: title === p.name ? p.code : "",
        name: p.name,
        code: p.code,
        picture: firm.thumbnail(p.id),
        phase: p.phase,
        stageWords: cardStageWords(firm, p, role),
        percent: progress.percent,
        completeWords: completeWords(progress.percent),
        progressWords: role === "site" ? progress.siteWords : progress.words,
        count: items.length,
        urgent: urgentCount(items),
        items,
        markers: cardMarkers(firm, role, person, p),
        line: on,
        lineWords: lineWordsOf(line, on),
        canDelegate: firm.canDelegate(person, p.id),
        href: PROJECT_HREF.project(p.id),
      };
    });
    cache.set(key, list);
    return list;
  };

  const home = (role: StaffRole, person: PersonId): ProjectsHome => {
    const key = `${role}:${person}`;
    const cached = homes.get(key);
    if (cached) return cached;
    const firm = firmOf();
    const me = firm.person(person);
    const first = me?.first ?? "";
    const list = cards(role, person);
    const rows = todayItems(firm, role, person, "all");
    const urgent = urgentCount(rows);
    const onCards = list.reduce((sum, c) => sum + c.count, 0);
    const leads = role === "bd" ? firm.leadInbox(person) : null;
    const result: ProjectsHome = {
      role,
      personId: person,
      first,
      href: HOME_HREF[role],
      everyProject: firm.seesEveryProject(person),
      delegates: me?.role === "admin" || firm.isLineHead(person),
      line: lineOfRole(me?.role),
      cards: list,
      all: role === "site" ? null : { projects: list.length, count: rows.length, urgent, href: TODAY_HREF[role] },
      waiting: rows.length,
      urgent,
      loose: rows.length - onCards,
      leads,
      headline: leads
        ? leadsHeadline(leads.newLeads.length, leads.followUps.length, first)
        : list.length === 0 && rows.length === 0
          ? `No projects yet${first ? `, ${first}` : ""}`
          : waitingHeadline(rows.length, first),
      state: leads ? urgentWords(leads.urgent) : urgentWords(urgent),
      leadsLine: leads ? leadsSplitWords(leads.newLeads.length, leads.followUps.length) : "",
      empty: list.length === 0 ? emptyProjects(firm, role, person) : null,
    };
    homes.set(key, result);
    return result;
  };

  return {
    projectCards: cards,
    projectCard: (role, person, projectId) => cards(role, person).find((c) => c.projectId === projectId) ?? null,
    projectsHome: home,
  };
}
