/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  DUPLICATE_MONTHS,
  NPS_DESIGN,
  NPS_HANDOVER,
  type ClientRequestType,
  type FeeQuote,
  type FeeRule,
  type LeadSource,
  type ProspectLevel,
} from "./bd-data";
import {
  chargedHours,
  deriveClientRequests,
  deskEvents,
  feeRuleOf,
  nextFeeInvoiceNo,
  quoteFee,
  type ClientRequestView,
  type DeskEvent,
  type FeeView,
} from "./fees";
import type { FirmCore, ProjectView } from "./firm";
import {
  isProcurementLead,
  postHolderId,
  type CategoryId,
  type FirmEvent,
  type Person,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { addDays, datePart, dayCount, daysBetween, formatShortDate, formatTime, inr } from "./format";
import { DUE_SOON_DAYS, RECTIFY_DAYS } from "./drawing-schedule";
import type { DrawingWaitRow } from "./drawings";
import { PRICING_HREF } from "./pricing";
import { designSheetLocks, type Tone } from "./portal";
import { CLIENT_CHANGES_HREF, PROJECT_HREF, STAGE_SECTION } from "./project-routes";
import { CLOSE_OUT_TASKS } from "./close-out";
import { SITE_HREF } from "./site-stages";
import { ARCHITECT_PLACE_HREF, instructionAnchor, moneyRowHref, SITE_PLACE_HREF, stageRequestHref, TODAY_HREF } from "./staff-routes";
import { drawingStageHref } from "./role-screen";
import {
  currentStageOf,
  groupRequestsByStage,
  isStageKey,
  stageOnDate,
  stageTakesRequests,
  type StageKey,
  type StageRequests,
} from "./stage-requests";
import { leadsHeadline, requestShortName, requestStatusWords, stageName, daysLateText, daysText, hoursText } from "./words";
import {
  addMonths,
  deriveProspects,
  findDuplicateIn,
  toCall,
  type ContactHolder,
  type DuplicateMatch,
  type ProspectView,
} from "./prospects";
import { clockTime, today as clockToday } from "./clock";
import { isClientOfHouse } from "./client-match";
import { seedRecords } from "./seed";
import type { SiteChangeView } from "./site-changes";

// Business development and architect refinement on top of the firm: prospects and the
// duplicate rule, client requests and architect fees, client feedback (NPS) and engagement,
// appraisals, what is waiting on each person (with how long it has waited), the projects that
// need attention, architects on a project, and project pictures. Pure: clockToday(), never the clock.

// ---- Where rows link (screens may move; change them here) ----


/** When a request reached procurement: the Project Manager's check when it came after the send (Poetry, 19 Dec), else the send. */
function reachedProcurementAt(r: { approvedAt?: string; sentAt: string; at: string }): string {
  const sent = r.sentAt || r.at;
  return r.approvedAt && r.approvedAt > sent ? r.approvedAt : sent;
}
export const DESK_HREF = {
  prospects: "/staff/bd/prospects",
  prospect: (id: string) => `/staff/bd/prospects/${id}`,
  onboard: (draftId: string) => `/staff/bd/onboard/${draftId}`,
  escalations: "/staff/bd/hours",
  project: (id: ProjectId) => `/staff/projects/${id}`,
  /** A client request inside its stage on the project's page (the Stages tab is gone, 19 Dec); the stages alone with no request. */
  projectRequests: (id: ProjectId, requestId?: string) => (requestId ? PROJECT_HREF.request(id, requestId) : PROJECT_HREF.stages(id)),
  /** The project's Team tab, where an invited architect joins or declines. */
  projectTeam: (id: ProjectId) => `/staff/projects/${id}/team`,
  /** One design sheet in the Design group of its project's Drawings tab, where its next version is uploaded (19 Dec: the design shelf is gone). */
  designItem: (projectId: ProjectId, templateId: string) => PROJECT_HREF.design(projectId, templateId),
  /** A house's architect fees, on its Money tab (Poetry, 19 Dec: money in and out moved into each project). */
  projectFees: (id: ProjectId) => `${PROJECT_HREF.money(id)}#fees`,
  /** Where a person's own work tasks are handed in (and set tasks reviewed). Admin, BD and finance answer them on Today. */
  tasks: (role: Person["role"]) =>
    role === "site"
      ? "/staff/site/tasks"
      : role === "architect"
        ? "/staff/architect/tasks"
        : role === "admin" || role === "bd" || role === "finance"
          ? TODAY_HREF[role]
          : "/client",
  siteStage: (id: ProjectId) => `/staff/site/stage?project=${id}`,
  client: "/client",
  clientRequests: "/client/hours",
  clientDesign: (id: string) => `/client/designs/${id}`,
  clientPayments: "/client/payments",
  clientChanges: "/client/changes",
};

// ---- Waiting time ----

/** under 2 days normal; 2 to 4 days waiting; 5+ days or past a due date urgent. */
export type WaitTier = "normal" | "waiting" | "urgent";

const WAIT_DAYS = { waiting: 2, urgent: 5 };
/** The plan's two close-out tasks: recorded by the Project Manager (close-out.ts), never a plan row. */
const CLOSE_OUT_TEMPLATES: string[] = Object.values(CLOSE_OUT_TASKS);

/** Whole days from `since` (a date or a stamp) to clockToday(), never below 0. */
export function waitedDaysOf(since: string, today: string = clockToday()): number {
  return Math.max(0, daysBetween(datePart(since), today));
}

/** The tier of a wait: urgent at 5+ days or once a due date has passed. */
export function tierOf(waitedDays: number, due?: string | null, today: string = clockToday()): WaitTier {
  if (due && datePart(due) < today) return "urgent";
  if (waitedDays >= WAIT_DAYS.urgent) return "urgent";
  if (waitedDays >= WAIT_DAYS.waiting) return "waiting";
  return "normal";
}

type AttentionKind =
  | "approval"
  | "task"
  | "review"
  | "request"
  | "fee"
  | "material"
  | "payment"
  | "design"
  | "drawing"
  | "site"
  | "prospect"
  | "message"
  | "escalation"
  | "invite"
  | "draft"
  | "nps"
  | "exception"
  /** A client change on site (site-changes.ts): to review, talk over, send the link for, confirm, revise, approve or pay. */
  | "change"
  /** An instruction, an order or a client change's hold for the site (instructions.ts). */
  | "instruction";

export type AttentionItem = {
  /** Stable; matches the TurnItem id where the same row exists there ("task:t3", "pay:iyer:5"). */
  id: string;
  kind: AttentionKind;
  /** A few words: "Approve 4 more hours", "Call Farah Siddiqui". */
  what: string;
  /** One short line under it, or none. */
  detail?: string;
  projectId?: ProjectId;
  projectName?: string;
  projectCode?: string;
  /** When the event that created it happened ("YYYY-MM-DD" or a stamp). */
  since: string;
  waitedDays: number;
  /** Its due date, if it has one. */
  due?: string;
  /** Days past `due`, else 0. */
  overdueDays: number;
  tier: WaitTier;
  href: string;
  /** The button word: "Approve", "Call", "Bill". */
  action?: string;
  figure?: string;
  /** An approval (someone waits on this person's yes or no): its wait counts in appraisals. */
  approval: boolean;
};

const TIER_RANK: Record<WaitTier, number> = { urgent: 0, waiting: 1, normal: 2 };

/** Urgent first, then the oldest. */
export function sortAttention(items: AttentionItem[]): AttentionItem[] {
  // A chased material request stands at the very top (Poetry, 19 Dec), then by tier and age.
  // Then procurement's green signals to give, then by tier and age.
  const chased = (x: AttentionItem) => (x.id.startsWith("mr-esc:") ? 0 : x.id.startsWith("green:") ? 1 : 2);
  return [...items].sort((a, b) => chased(a) - chased(b) || TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.since.localeCompare(b.since) || a.id.localeCompare(b.id));
}

type ProjectAttention = {
  projectId: ProjectId;
  project: ProjectView;
  reasons: { kind: "held" | "late" | "overdue" | "nps" | "escalation" | "waiting"; words: string; tone: Tone }[];
  tier: WaitTier;
  /** The longest wait among the reasons, in days. */
  worstDays: number;
};

// ---- NPS ----

export type NpsBand = "promoter" | "passive" | "detractor";

type NpsAnswer = {
  id: string;
  projectId: ProjectId;
  score: number;
  comment?: string;
  milestone: number;
  /** "Stage 3", "Design approved", "Handover". */
  point: string;
  at: string;
  by: PersonId;
  band: NpsBand;
};

type NpsSummary = {
  /** Promoters % minus detractors %, -100 to 100; null with no answers. */
  nps: number | null;
  count: number;
  promoters: number;
  passives: number;
  detractors: number;
};

type NpsTrendPoint = { month: string; nps: number | null; count: number };

/**
 * One project's answers. A project has one client, so it has no NPS of its own: show the latest
 * score (what the measure counts) and the earlier ones as history.
 */
type ProjectNps = {
  projectId: ProjectId;
  latest: NpsAnswer | null;
  /** Newest first. */
  answers: NpsAnswer[];
};

type PersonNps = NpsSummary & {
  personId: PersonId;
  /** The latest answer of each of their clients, newest first. */
  latest: NpsAnswer[];
  /** Month by month (latest answers as they stood at each month's end), oldest first. */
  trend: NpsTrendPoint[];
};

type NpsAsk = { projectId: ProjectId; milestone: number; point: string; since: string };

function bandOf(score: number): NpsBand {
  return score >= 9 ? "promoter" : score <= 6 ? "detractor" : "passive";
}

/** Promoters % minus detractors %, rounded; null when there are no scores. */
function npsOf(scores: number[]): NpsSummary {
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  const count = scores.length;
  return {
    nps: count === 0 ? null : Math.round(((promoters - detractors) / count) * 100),
    count,
    promoters,
    passives: count - promoters - detractors,
    detractors,
  };
}

function npsPointWords(milestone: number): string {
  return milestone === NPS_DESIGN ? "Design approved" : milestone === NPS_HANDOVER ? "Handover" : `Stage ${milestone}`;
}

// ---- Engagement and appraisals ----

/** A median reply time in words: "12.1 hours", or "2 days" from two days; "–" with none. */
export function replyWords(hours: number | null): string {
  if (hours === null) return "–";
  return hours >= 48 ? daysText(Math.round(hours / 24)) : hoursText(Math.round(hours * 10) / 10);
}

type ReplyPair = { projectId: ProjectId; from: string; at: string; repliedBy: PersonId | null; repliedAt: string | null };

type Engagement = {
  personId: PersonId;
  /** Client messages this person answered. */
  replies: number;
  /** Median hours from a client message to this person's reply; null with none. */
  medianReplyHours: number | null;
  /** Client messages on their projects nobody has answered yet. */
  unanswered: number;
  oldestUnansweredAt: string | null;
  /** Requests escalated to them and not settled. */
  escalationsOpen: number;
  /** Clients they hold (BD) or head (architect). */
  clients: number;
};

export type ApprovalRecord = {
  id: string;
  personId: PersonId;
  kind: "request" | "fee" | "escalation" | "letter" | "material" | "receipt" | "review" | "invite";
  what: string;
  projectId?: ProjectId;
  /** When it reached them. */
  since: string;
  /** When they answered. */
  doneAt: string;
  delayDays: number;
};

export type Appraisal = {
  personId: PersonId;
  name: string;
  role: Person["role"];
  period: { from: string; to: string; label?: string };
  approvals: {
    handled: number;
    avgDelayDays: number | null;
    worst: ApprovalRecord | null;
    records: ApprovalRecord[];
  };
  /** Waiting on them now. */
  pending: { count: number; approvals: number; urgent: number; oldestDays: number };
  /** Urgent items now (5+ days or past due). */
  overdueNow: number;
  /** BD: client feedback over their clients. */
  nps?: PersonNps;
  engagement?: Engagement;
  /** BD: prospects in the period. */
  prospects?: { registered: number; converted: number; dropped: number; active: number; followUpsDue: number };
  /** Project Heads: client requests decided in the period. */
  requests?: { decided: number; avgTurnaroundDays: number | null; open: number };
  /** Architects and site engineers: tasks, from the performance record. */
  tasks?: { count: number; onTimePercent: number; avgDays: number };
};

// ---- Architects on a project ----

export type ArchitectMember = {
  personId: PersonId;
  state: "assigned" | "invited";
  since: string;
  by: PersonId;
  note?: string;
};

type ArchitectTeam = { projectId: ProjectId; head: PersonId; members: ArchitectMember[] };

type ArchitectInvite = { projectId: ProjectId; personId: PersonId; by: PersonId; at: string; note?: string };

export type ArchitectStrengths = {
  personId: PersonId;
  /** Projects worked on, by category (head or architect). */
  categories: Partial<Record<CategoryId, number>>;
  liveProjects: number;
  /** Client design items they prepared that are approved. */
  designsApproved: number;
  /** Work accepted first time (no revision), 0 to 100: their recent task blocks, else their design items; null with none. */
  firstTimePercent: number | null;
  /** Average days from a task given to it accepted; null with none. */
  avgTurnaroundDays: number | null;
  /** Tasks on time, 0 to 100; null with none. */
  onTimePercent: number | null;
};

export type ArchitectSuggestion = {
  personId: PersonId;
  name: string;
  senior: boolean;
  score: number;
  /** Short chips: "3 city villas", "80% first time", "2 live". */
  reasons: string[];
  state: "assigned" | "invited" | null;
};

// ---- Pictures ----

export type ProjectThumbnail =
  | { kind: "upload"; src: string; setAt: string; setBy: PersonId }
  | { kind: "drawing"; category: CategoryId };

/** A project's stage as one chip: "Stage 4", "Design", "Held", "Handed over", "Onboarding". */
export function projectStageChip(p: ProjectView): { words: string; tone: Tone } {
  if (p.phase === "handed-over") return { words: "Handed over", tone: "done" };
  if (p.phase === "draft") return { words: "Onboarding", tone: "locked" };
  const held = p.plan?.stages.find((s) => s.state === "held");
  if (held) return { words: "Held", tone: "late" };
  if (p.currentMilestone) return { words: `Stage ${p.currentMilestone}`, tone: "progress" };
  if (p.phase === "invited") return { words: "Invited", tone: "waiting" };
  return { words: "Design", tone: "progress" };
}

// ---- Leads: the top of business development's first page ----

/** One row of the lead strip: a new lead nobody has called, or a follow-up that has fallen due. */
export type LeadRow = {
  /** The prospect's id ("pr-15"). */
  id: string;
  /** The Today row its holder has for it: "prospect:pr-15". */
  attentionId: string;
  kind: "new" | "follow-up";
  /** The plot owner: "Mohammed Faisal". */
  name: string;
  source: LeadSource;
  /** The source chip's word: "Facebook". */
  sourceWords: string;
  /** "Kengeri". */
  place: string;
  /** One short line. New: "Villa · 30 x 40 ft · Kengeri". Follow-up: "Level 2 · 27 days quiet". */
  detail: string;
  phone: string;
  level: ProspectLevel;
  /** "Level 2". */
  levelLabel: string;
  /** New: when it came in. Follow-up: the day the follow-up fell due. */
  since: string;
  waitedDays: number;
  /** New: "Today, 8:05 am", "Yesterday, 9:14 pm", "9 Nov, 7:05 pm". Follow-up: "Due today", "4 days overdue". */
  whenWords: string;
  tier: WaitTier;
  /** The BD person who holds it. */
  advisor: PersonId;
  advisorName: string;
  advisorFirst: string;
  /** The viewer holds it: theirs to call. False for an executive's lead on the Business Head's list. */
  own: boolean;
  /** The viewer may log a contact with it (demo.logLeadContact): its holder, or the Business Head. */
  canContact: boolean;
  /** Who the Business Head may give this new lead to (demo.assignLead); empty for anyone else and for a follow-up. */
  assignTo: { personId: PersonId; name: string; first: string; title: string }[];
  /** Its page in Under discussion. */
  href: string;
};

/**
 * What heads business development's first page (Poetry, 7 Dec): only new leads and prospect
 * follow-ups. A new lead is active, at level 0, with no contact logged and no level move; it
 * stops being new at the first contact logged or the first level move (ProspectView.isNew).
 * A follow-up is due after PROSPECT_IDLE_DAYS with no level change and no contact. The Business
 * Head sees every new lead (his own first) and may give one to an executive; an executive sees
 * her own. Follow-ups are always the person's own.
 */
export type LeadInbox = {
  personId: PersonId;
  /** The Business Head: sees every new lead and may assign. */
  head: boolean;
  /** New leads, the viewer's own first, then the longest waiting first. */
  newLeads: LeadRow[];
  /** Follow-ups due, the longest overdue first. */
  followUps: LeadRow[];
  /** newLeads + followUps: the headline's figure. */
  count: number;
  /** How many of them the viewer holds (the rest are executives' new leads the Business Head sees). */
  own: number;
  urgent: number;
  /** "7 leads and follow-ups, Rohan", "5 new leads, Kavya", or "No new leads, Rohan". Never "waiting on you": Today owns those words. */
  headline: string;
};

/** When a lead came in, against the demo's day: "Today, 8:05 am", "Yesterday, 9:14 pm", "9 Nov, 7:05 pm". */
export function arrivedWords(at: string, today: string = clockToday()): string {
  const days = daysBetween(datePart(at), today);
  const day = days === 0 ? "Today" : days === 1 ? "Yesterday" : formatShortDate(datePart(at));
  const time = formatTime(at);
  return time ? `${day}, ${time}` : day;
}

// ---- The API ----

export type DuplicateView = DuplicateMatch & { holderName: string; until: string };

export type DeskApi = {
  /** Every prospect, newest registration first. */
  prospects: ProspectView[];
  prospect: (id: string) => ProspectView | undefined;
  /** A BD person's prospects (as advisor), newest first. */
  prospectsFor: (person: PersonId) => ProspectView[];
  /** New leads and follow-ups due for a BD person: the top of BD's first page, and its headline's count. Empty for anyone else. */
  leadInbox: (person: PersonId) => LeadInbox;
  /** May `by` give this lead to `to`: the Business Head, a new lead, someone else in business development. */
  canAssignLead: (prospectId: string, to: PersonId, by: PersonId) => boolean;
  /** May `by` log a contact with this lead: its holder or the Business Head, while it is under discussion. */
  canContactLead: (prospectId: string, by: PersonId) => boolean;
  /** Per the duplicate rule: who holds this phone or email, and since when; null when free. */
  findDuplicate: (phone: string, email: string, at?: string, except?: string | string[]) => DuplicateView | null;
  nextProspectId: string;
  /** The BD person who holds a client: the enquiry's advisor, and the client's contact (`team.poc`). */
  advisorOf: (projectId: ProjectId) => PersonId;
  feeRule: FeeRule & { setAt?: string; setBy?: PersonId };
  /** The fee an approval would generate now: hours (at least the minimum for a design change) x rate, plus GST. */
  quoteFee: (type: ClientRequestType, hours: number) => FeeQuote;
  clientRequests: ClientRequestView[];
  clientRequest: (id: string) => ClientRequestView | undefined;
  requestsFor: (projectId: ProjectId) => ClientRequestView[];
  /**
   * Every stage of a project (sign-up to handover, the project's stage rows and the client's stage
   * list), each with the requests raised inside it as `viewer` sees them: business development
   * sees only escalations, the client and the rest of the staff all of them. `canRequest` is
   * true only for the project's client, on a stage not finished.
   */
  requestsByStage: (projectId: ProjectId, viewer: PersonId) => StageRequests[];
  /** Is this person a client of the project (role client, named on it or with its client email)? */
  isClientOf: (projectId: ProjectId, person: PersonId) => boolean;
  /** May this person raise a request now: the project's client, inside a stage not finished (the stage in hand when none is named). */
  canRaiseRequest: (projectId: ProjectId, person: PersonId, stage?: StageKey) => boolean;
  /** The stage a new request goes into when none is named: the plan's stage in hand. */
  requestStageNow: (projectId: ProjectId) => StageKey;
  /** Requests escalated to this person (BD), open first. */
  escalationsFor: (person: PersonId) => ClientRequestView[];
  feesFor: (projectId: ProjectId) => FeeView[];
  nextFeeInvoiceNo: string;
  npsAnswers: NpsAnswer[];
  npsForProject: (projectId: ProjectId) => ProjectNps;
  npsForPerson: (person: PersonId) => PersonNps;
  /** The question waiting for the client on a project, or null. */
  npsAsk: (projectId: ProjectId) => NpsAsk | null;
  /** The whole firm, over every client's latest answer. */
  npsFirm: NpsSummary;
  engagement: (person: PersonId) => Engagement;
  appraisal: (person: PersonId, period?: { from: string; to: string; label?: string }) => Appraisal;
  /** Everything waiting on a person, urgent first then oldest. */
  attentionFor: (person: PersonId) => AttentionItem[];
  /** Their projects that need attention, worst first. */
  projectsNeedingAttention: (person: PersonId) => ProjectAttention[];
  architectTeam: (projectId: ProjectId) => ArchitectTeam;
  architectStrengths: (person: PersonId) => ArchitectStrengths;
  /** Junior architects ranked for a project, best fit first (seniors and the head left out). */
  suggestArchitects: (projectId: ProjectId) => ArchitectSuggestion[];
  thumbnail: (projectId: ProjectId) => ProjectThumbnail;
  /**
   * The Head Architect's "Waiting on you" in three columns: client requests the Project Head
   * answers (their Today rows of kind "request"), engineer requests (flags to answer, revisions
   * the site has not received) and team tasks (the team's drawings overdue or due within a
   * week, and corrections). Every person gets the first column; the other two are the Head
   * Architect's (empty for anyone else).
   */
  headWaiting: (person: PersonId) => { client: AttentionItem[]; engineer: DrawingWaitRow[]; team: DrawingWaitRow[] };
};


function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Hours between two stamps "YYYY-MM-DDTHH:mm" (a plain date counts as midnight). */
function hoursBetween(from: string, to: string): number {
  const t = (s: string) => Date.parse(`${s.length === 10 ? `${s}T00:00` : s}:00Z`);
  return Math.max(0, Math.round(((t(to) - t(from)) / 3600000) * 10) / 10);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function deriveDesk(core: FirmCore, events: FirmEvent[]): DeskApi {
  const all: DeskEvent[] = deskEvents(events);
  const projectOf = (id: ProjectId) => core.project(id);
  const personOf = (id: PersonId) => core.person(id);
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const live = core.projects.filter((p) => p.phase !== "draft");
  // One BD person per client: the point of contact the client sees (as set when the project is
  // opened) is the one measured on their feedback and sent their escalations.
  const advisorOf = (id: ProjectId): PersonId => projectOf(id)?.team.poc ?? seedRecords().projectAdvisors[id] ?? postHolderId("businessHead") ?? "";

  // ---- Prospects ----
  const prospects = deriveProspects(events);
  const holders: ContactHolder[] = [
    ...prospects.map(
      (p): ContactHolder => ({
        kind: "prospect",
        ref: p.id,
        name: p.owner,
        phone: p.phone,
        email: p.email,
        holder: p.advisor,
        since: p.registeredOn,
      }),
    ),
    // A client holds every owner's phone and email, wherever the house came in from.
    ...core.projects
      .filter((p) => p.phase !== "draft" || core.drafts.some((d) => d.projectId === p.id))
      .flatMap((p): ContactHolder[] => {
        const base = { kind: "customer" as const, ref: p.id, holder: advisorOf(p.id), since: datePart(p.onboardedOn ?? p.signedOn ?? clockToday()) };
        const owners = (p.owners ?? []).map((o) => ({ ...base, name: o.name, phone: o.phone, email: o.email }));
        return [{ ...base, name: p.clients[0] ?? p.name, phone: seedRecords().projectPhones[p.id] ?? "", email: p.clientEmail }, ...owners];
      }),
    // An onboarding draft holds its clients too, from the day it was started.
    ...core.drafts
      .filter((d) => !d.opened && d.step1 && (d.step1.email || d.step1.phone || d.step1.owners?.length))
      .flatMap((d): ContactHolder[] => {
        const base = { kind: "customer" as const, ref: `draft:${d.id}`, holder: d.by, since: datePart(d.startedAt || clockToday()) };
        const owners = (d.step1?.owners ?? []).map((o) => ({ ...base, name: o.name, phone: o.phone, email: o.email }));
        return [{ ...base, name: d.step1?.clients[0] ?? "Client", phone: d.step1?.phone ?? "", email: d.step1?.email ?? "" }, ...owners];
      }),
  ];
  const findDuplicate = (phone: string, email: string, at: string = clockToday(), except?: string | string[]): DuplicateView | null => {
    const skip = new Set([except ?? []].flat());
    const match = findDuplicateIn(skip.size > 0 ? holders.filter((h) => !skip.has(h.ref)) : holders, phone, email, at);
    return match ? { ...match, holderName: nameOf(match.holder), until: addMonths(match.since, DUPLICATE_MONTHS) } : null;
  };
  const nextProspectId = `pr-${String(
    prospects.reduce((max, p) => Math.max(max, Number(p.id.replace(/\D/g, "")) || 0), 0) + 1,
  ).padStart(2, "0")}`;

  // ---- Leads: new ones nobody has called, and follow-ups due ----
  const bdPeople = core.people.filter((p) => p.role === "bd" && p.active);
  const canAssignLead = (prospectId: string, to: PersonId, by: PersonId): boolean => {
    const p = prospects.find((x) => x.id === prospectId);
    return !!p && p.isNew && core.isBusinessHead(by) && p.advisor !== to && bdPeople.some((x) => x.id === to);
  };
  const canContactLead = (prospectId: string, by: PersonId): boolean => {
    const p = prospects.find((x) => x.id === prospectId);
    return !!p && p.status === "active" && personOf(by)?.role === "bd" && (p.advisor === by || core.isBusinessHead(by));
  };
  const ASSET_SHORT = { villa: "Villa", farmhouse: "Farmhouse", commercial: "Commercial", resort: "Resort" } as const;
  const leadRow = (p: ProspectView, viewer: PersonId, kind: LeadRow["kind"]): LeadRow => {
    const since = kind === "new" ? p.registeredAt : p.followUpOn;
    const waitedDays = waitedDaysOf(since);
    const head = core.isBusinessHead(viewer);
    return {
      id: p.id,
      attentionId: `prospect:${p.id}`,
      kind,
      name: p.owner,
      source: p.source,
      sourceWords: p.sourceWords,
      place: p.locality,
      detail:
        kind === "new"
          ? [ASSET_SHORT[p.assetClass], p.plotDimensions, p.locality].filter(Boolean).join(" · ")
          : `${p.levelLabel} · ${p.quietDays} days quiet`,
      phone: p.phone,
      level: p.level,
      levelLabel: p.levelLabel,
      since,
      waitedDays,
      whenWords: kind === "new" ? arrivedWords(p.registeredAt) : waitedDays === 0 ? "Due today" : `${waitedDays} ${waitedDays === 1 ? "day" : "days"} overdue`,
      tier: tierOf(waitedDays),
      advisor: p.advisor,
      advisorName: nameOf(p.advisor),
      advisorFirst: firstOf(p.advisor),
      own: p.advisor === viewer,
      canContact: canContactLead(p.id, viewer),
      assignTo:
        kind === "new" && head
          ? bdPeople.filter((x) => x.id !== p.advisor).map((x) => ({ personId: x.id, name: x.name, first: x.first, title: x.title }))
          : [],
      href: DESK_HREF.prospect(p.id),
    };
  };
  const leadInbox = (person: PersonId): LeadInbox => {
    const me = personOf(person);
    const head = core.isBusinessHead(person);
    const first = me?.first ?? "";
    if (me?.role !== "bd") return { personId: person, head: false, newLeads: [], followUps: [], count: 0, own: 0, urgent: 0, headline: leadsHeadline(0, 0, first) };
    const active = prospects.filter((p) => p.status === "active");
    const newLeads = active
      .filter((p) => p.isNew && (head || p.advisor === person))
      .map((p) => leadRow(p, person, "new"))
      .sort((a, b) => Number(b.own) - Number(a.own) || a.since.localeCompare(b.since) || a.id.localeCompare(b.id));
    const followUps = active
      .filter((p) => p.followUpDue && p.advisor === person)
      .map((p) => leadRow(p, person, "follow-up"))
      .sort((a, b) => a.since.localeCompare(b.since) || a.id.localeCompare(b.id));
    const rows = [...newLeads, ...followUps];
    return {
      personId: person,
      head,
      newLeads,
      followUps,
      count: rows.length,
      own: rows.filter((r) => r.own).length,
      urgent: rows.filter((r) => r.tier === "urgent").length,
      headline: leadsHeadline(newLeads.length, followUps.length, first),
    };
  };

  // ---- Client requests and fees ----
  const feeRule = feeRuleOf(events);
  const clientRequests = deriveClientRequests(all, (id) => {
    const p = projectOf(id);
    const plan = core.plan(id);
    return p ? { head: p.team.head, client: p.clients[0] ?? "Client", stageAt: (date: string) => stageOnDate(plan, date) } : undefined;
  }).map((r) =>
    // An escalation sent to someone since deactivated is with the house's client contact now
    // (the one who took their houses), so it is on an active person's Today and theirs to settle.
    r.escalation?.open && !personOf(r.escalation.to)?.active ? { ...r, escalation: { ...r.escalation, to: advisorOf(r.projectId) } } : r,
  );
  const openFirst = (list: ClientRequestView[]) =>
    [...list].sort((a, b) => Number(b.open) - Number(a.open) || b.raisedAt.localeCompare(a.raisedAt));
  // Only the client raises a request, on a project under way, inside a stage not finished.
  // Her houses are decided by who she is, not her name (client-match.ts).
  const isClientOf = (projectId: ProjectId, person: PersonId): boolean => {
    const p = projectOf(projectId);
    return !!p && isClientOfHouse(p, personOf(person));
  };
  const requestStageNow = (projectId: ProjectId): StageKey => currentStageOf(core.plan(projectId));
  const canRaiseRequest = (projectId: ProjectId, person: PersonId, stage?: StageKey): boolean => {
    const p = projectOf(projectId);
    if (!p || !isClientOf(projectId, person)) return false;
    const key = stage ?? requestStageNow(projectId);
    if (!isStageKey(key)) return false;
    return stageTakesRequests(p.phase, core.plan(projectId)?.stages.find((s) => s.id === key)?.state);
  };

  // ---- NPS ----
  const npsAnswers: NpsAnswer[] = all
    .filter((e): e is Extract<DeskEvent, { kind: "nps.answered" }> => e.kind === "nps.answered")
    .map((e) => ({
      id: e.id,
      projectId: e.projectId,
      score: Math.max(0, Math.min(10, Math.round(e.score))),
      comment: e.comment,
      milestone: e.milestone,
      point: npsPointWords(e.milestone),
      at: e.at,
      by: e.by,
      band: bandOf(e.score),
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const latestAnswer = (projectId: ProjectId, asOf?: string) =>
    npsAnswers.find((a) => a.projectId === projectId && (!asOf || a.at <= asOf)) ?? null;
  const npsForProject = (projectId: ProjectId): ProjectNps => {
    const answers = npsAnswers.filter((a) => a.projectId === projectId);
    return { projectId, latest: answers[0] ?? null, answers };
  };
  // A person's clients: BD holds them as advisor; an architect as Project Head.
  const clientProjectsOf = (person: PersonId): ProjectView[] => {
    const me = personOf(person);
    return live.filter((p) => (me?.role === "architect" ? p.team.head === person : advisorOf(p.id) === person));
  };
  // One client, however many projects (Meera has the residence and the farm cottage): known by
  // their email, so they count once in "clients" and in an NPS.
  const clientsOf = (projects: ProjectView[]): ProjectView[][] => {
    const groups = new Map<string, ProjectView[]>();
    for (const p of projects) {
      const key = p.clientEmail.trim().toLowerCase() || p.id;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    return [...groups.values()];
  };
  /** Each client's newest answer across their projects (as it stood at `asOf`). */
  const latestOfClients = (projects: ProjectView[], asOf?: string): NpsAnswer[] =>
    clientsOf(projects)
      .map((group) =>
        group
          .map((p) => latestAnswer(p.id, asOf))
          .filter((a): a is NpsAnswer => !!a)
          .sort((a, b) => b.at.localeCompare(a.at))[0],
      )
      .filter((a): a is NpsAnswer => !!a)
      .sort((a, b) => b.at.localeCompare(a.at));
  const npsForPerson = (person: PersonId): PersonNps => {
    const projects = clientProjectsOf(person);
    const latest = latestOfClients(projects);
    const trend: NpsTrendPoint[] = [];
    const [ty, tm] = clockToday().split("-").map(Number);
    for (let back = 5; back >= 0; back--) {
      const total = ty * 12 + (tm - 1) - back;
      const year = Math.floor(total / 12);
      const month = (total % 12) + 1;
      const end = `${year}-${String(month).padStart(2, "0")}-31T23:59`;
      const summary = npsOf(latestOfClients(projects, end).map((a) => a.score));
      trend.push({ month: `${MONTHS[month - 1]} ${year}`, nps: summary.nps, count: summary.count });
    }
    return { ...npsOf(latest.map((a) => a.score)), personId: person, latest, trend };
  };
  const npsFirm = npsOf(latestOfClients(live).map((a) => a.score));
  const npsAsk = (projectId: ProjectId): NpsAsk | null => {
    const plan = core.plan(projectId);
    if (!plan) return null;
    let point: { milestone: number; since: string } | null = null;
    for (const s of plan.stages) {
      if (s.state !== "done") continue;
      const since = s.doneOn ?? s.plannedEnd;
      if (s.id === "final-approval") point = { milestone: NPS_DESIGN, since };
      else if (s.milestone) point = { milestone: s.milestone, since };
      else if (s.id === "handover") point = { milestone: NPS_HANDOVER, since };
    }
    // The site marking a milestone finished asks at once, before the plan's other tasks close.
    for (const e of events)
      if (e.kind === "stage.done" && e.projectId === projectId && (!point || (point.milestone !== NPS_HANDOVER && e.n > point.milestone)))
        point = { milestone: e.n, since: e.at };
    if (!point) return null;
    const answered = npsAnswers.some((a) => a.projectId === projectId && a.milestone >= point.milestone);
    return answered ? null : { projectId, milestone: point.milestone, point: npsPointWords(point.milestone), since: point.since };
  };

  // ---- Engagement: client messages and replies ----
  const pairs: ReplyPair[] = [...seedRecords().contacts];
  for (const p of live) {
    const chat = core.chat(p.id);
    chat.forEach((post, i) => {
      if (post.side !== "client" || post.kind !== "post") return;
      const reply = chat.slice(i + 1).find((x) => x.side === "team");
      pairs.push({ projectId: p.id, from: post.name, at: post.at, repliedBy: reply?.by ?? null, repliedAt: reply?.at ?? null });
    });
  }
  const escalationsFor = (person: PersonId) => openFirst(clientRequests.filter((r) => r.escalation?.to === person));
  const engagement = (person: PersonId): Engagement => {
    const mine = pairs.filter((x) => x.repliedBy === person && x.repliedAt);
    const projects = new Set(
      live.filter((p) => advisorOf(p.id) === person || p.team.head === person).map((p) => p.id),
    );
    const waiting = pairs.filter((x) => !x.repliedAt && projects.has(x.projectId)).sort((a, b) => a.at.localeCompare(b.at));
    return {
      personId: person,
      replies: mine.length,
      medianReplyHours: median(mine.map((x) => hoursBetween(x.at, x.repliedAt ?? x.at))),
      unanswered: waiting.length,
      oldestUnansweredAt: waiting[0]?.at ?? null,
      escalationsOpen: escalationsFor(person).filter((r) => r.escalation?.open).length,
      clients: clientsOf(clientProjectsOf(person)).length,
    };
  };

  // ---- Architects on a project ----
  const inviteEvents = all.filter(
    (e): e is Extract<DeskEvent, { kind: "project.architect-invited" | "project.architect-assigned" | "project.architect-removed" }> =>
      e.kind === "project.architect-invited" || e.kind === "project.architect-assigned" || e.kind === "project.architect-removed",
  );
  const openInvites: ArchitectInvite[] = [];
  for (const e of inviteEvents) {
    const i = openInvites.findIndex((x) => x.projectId === e.projectId && x.personId === e.personId);
    if (i >= 0) openInvites.splice(i, 1);
    if (e.kind === "project.architect-invited") {
      const p = projectOf(e.projectId);
      if (p?.team.architects.includes(e.personId)) continue;
      openInvites.push({ projectId: e.projectId, personId: e.personId, by: e.by, at: e.at, note: e.note });
    }
  }
  const architectTeam = (projectId: ProjectId): ArchitectTeam => {
    const p = projectOf(projectId);
    const members: ArchitectMember[] = (p?.team.architects ?? []).map((personId) => {
      const added = [...inviteEvents].reverse().find((e) => e.kind === "project.architect-assigned" && e.projectId === projectId && e.personId === personId);
      return {
        personId,
        state: "assigned",
        since: added?.at ?? datePart(p?.onboardedOn ?? p?.signedOn ?? clockToday()),
        by: added?.by ?? (p?.team.head || postHolderId("headArchitect") || ""),
      };
    });
    for (const inv of openInvites)
      if (inv.projectId === projectId) members.push({ personId: inv.personId, state: "invited", since: inv.at, by: inv.by, note: inv.note });
    return { projectId, head: p?.team.head || postHolderId("headArchitect") || "", members };
  };
  const strengthsCache = new Map<PersonId, ArchitectStrengths>();
  const architectStrengths = (person: PersonId): ArchitectStrengths => {
    const cached = strengthsCache.get(person);
    if (cached) return cached;
    const worked = core.projects.filter((p) => p.phase !== "draft" && (p.team.head === person || p.team.architects.includes(person)));
    const categories: Partial<Record<CategoryId, number>> = {};
    for (const p of worked) categories[p.category] = (categories[p.category] ?? 0) + 1;
    const items = worked.flatMap((p) => core.designStages(p.id).flatMap((s) => s.items)).filter((d) => d.preparedBy === person);
    const approved = items.filter((d) => d.status === "approved");
    const blocks = seedRecords().courses[person] ?? [];
    // Accepted first time: the last 30 days' task blocks with no revision, else design items approved on version 1.
    const firstTime =
      blocks.length > 0
        ? Math.round((blocks.filter((b) => b.revisions === 0).length / blocks.length) * 100)
        : approved.length > 0
          ? Math.round((approved.filter((d) => d.versions.length <= 1 || d.versions[0]?.status === "approved").length / approved.length) * 100)
          : null;
    const accepted = core.tasks.filter((t) => t.person === person && t.acceptedAt && t.assignedOn);
    const turnaround = [
      ...blocks.map((b) => daysBetween(b.assigned, b.accepted)),
      ...accepted.map((t) => daysBetween(t.assignedOn, datePart(t.acceptedAt ?? t.assignedOn))),
    ];
    const row = seedRecords().performance.find((r) => r.person === person);
    const onTime = blocks.length > 0 ? Math.round((blocks.filter((b) => b.lateDays === 0).length / blocks.length) * 100) : null;
    const result: ArchitectStrengths = {
      personId: person,
      categories,
      liveProjects: worked.filter((p) => p.phase !== "handed-over").length,
      designsApproved: approved.length,
      firstTimePercent: firstTime,
      avgTurnaroundDays: average(turnaround) ?? row?.avgDays ?? null,
      onTimePercent: row?.onTimePercent ?? onTime,
    };
    strengthsCache.set(person, result);
    return result;
  };
  const CATEGORY_WORDS: Record<CategoryId, [string, string]> = {
    "city-villa": ["city villa", "city villas"],
    farmhouse: ["farmhouse", "farmhouses"],
    eco: ["eco home", "eco homes"],
    "cement-blocks": ["block home", "block homes"],
  };
  const suggestArchitects = (projectId: ProjectId): ArchitectSuggestion[] => {
    const p = projectOf(projectId);
    if (!p) return [];
    const team = architectTeam(projectId);
    return core.people
      .filter((x) => x.role === "architect" && x.active && !x.senior && x.id !== p.team.head)
      .map((x) => {
        const s = architectStrengths(x.id);
        const same = s.categories[p.category] ?? 0;
        const score =
          same * 2 +
          ((s.firstTimePercent ?? 50) / 100) * 3 +
          ((s.onTimePercent ?? 60) / 100) * 2 -
          s.liveProjects * 0.5 -
          (s.avgTurnaroundDays ?? 4) * 0.2;
        const reasons: string[] = [];
        if (same > 0) reasons.push(`${same} ${CATEGORY_WORDS[p.category][same === 1 ? 0 : 1]}`);
        if (s.firstTimePercent !== null) reasons.push(`${s.firstTimePercent}% first time`);
        if (s.onTimePercent !== null) reasons.push(`${s.onTimePercent}% on time`);
        reasons.push(`${s.liveProjects} live`);
        const member = team.members.find((m) => m.personId === x.id);
        return {
          personId: x.id,
          name: x.name,
          senior: x.senior,
          score: Math.round(score * 10) / 10,
          reasons,
          state: member?.state ?? null,
        };
      })
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  };

  // ---- Pictures ----
  const thumbnail = (projectId: ProjectId): ProjectThumbnail => {
    const set = [...events].reverse().find((e) => e.kind === "project.thumbnail-set" && e.projectId === projectId);
    if (set && set.kind === "project.thumbnail-set" && set.dataUrl) return { kind: "upload", src: set.dataUrl, setAt: set.at, setBy: set.by };
    return { kind: "drawing", category: projectOf(projectId)?.category ?? "city-villa" };
  };

  // ---- Approvals handled (for appraisals) ----
  const records: ApprovalRecord[] = [];
  const addRecord = (r: Omit<ApprovalRecord, "delayDays">) =>
    records.push({ ...r, delayDays: Math.max(0, daysBetween(datePart(r.since), datePart(r.doneAt))) });
  for (const r of clientRequests) {
    if (r.decidedAt && r.decidedBy)
      addRecord({ id: `req:${r.id}`, personId: r.decidedBy, kind: "request", what: r.title, projectId: r.projectId, since: r.raisedAt, doneAt: r.decidedAt });
    if (r.fee?.billedAt && r.fee.billedBy && r.fee.approvedAt)
      addRecord({ id: `fee:${r.id}`, personId: r.fee.billedBy, kind: "fee", what: `Bill ${r.title.toLowerCase()}`, projectId: r.projectId, since: r.fee.approvedAt, doneAt: r.fee.billedAt });
    if (r.escalation?.settledAt && r.escalation.settledBy)
      addRecord({ id: `esc:${r.id}`, personId: r.escalation.settledBy, kind: "escalation", what: r.title, projectId: r.projectId, since: r.escalation.at, doneAt: r.escalation.settledAt });
  }
  for (const p of live) {
    for (const m of p.milestones) {
      if (!m.raisedAt || m.n === 0) continue;
      const since = m.doneOn ?? m.dueOn;
      if (!since) continue;
      addRecord({ id: `letter:${p.id}:${m.n}`, personId: m.raisedBy ?? p.team.head, kind: "letter", what: `Letter, instalment ${m.n}`, projectId: p.id, since, doneAt: m.raisedAt });
    }
  }
  for (const s of core.paymentStages) {
    if (!s.clientPaidAt || !s.receivedAt) continue;
    const by = [...events].reverse().find((e) => e.kind === "receipt.recorded" && e.receipt.projectId === s.projectId && e.receipt.n === s.n)?.by ?? postHolderId("accountant") ?? "";
    addRecord({ id: `receipt:${s.projectId}:${s.n}`, personId: by, kind: "receipt", what: `Confirm ${s.instalmentLabel}`, projectId: s.projectId, since: s.clientPaidAt, doneAt: s.receivedAt });
  }
  for (const r of core.requests) {
    const seen = events.find((e) => e.kind === "request.seen" && e.no === r.no);
    const seenAt = seen?.at ?? r.seenAt;
    if (!seenAt || r.queued) continue;
    addRecord({ id: `mr:${r.no}`, personId: seen?.by ?? r.procurement[0] ?? postHolderId("procurementLead") ?? "", kind: "material", what: `See ${r.no}`, projectId: r.projectId, since: reachedProcurementAt(r), doneAt: seenAt });
  }
  for (const e of events) {
    if (e.kind !== "task.accepted" && e.kind !== "task.sent-back") continue;
    const task = core.tasks.find((t) => t.id === e.taskId);
    const submitted = [...events].reverse().find((x) => x.kind === "task.submitted" && x.taskId === e.taskId && x.at <= e.at)?.at ?? task?.submittedAt;
    if (!submitted) continue;
    addRecord({ id: `review:${e.id}`, personId: e.by, kind: "review", what: `Review ${task?.title.toLowerCase() ?? e.taskId}`, projectId: task?.projectId, since: submitted, doneAt: e.at });
  }
  for (const e of inviteEvents) {
    if (e.kind === "project.architect-invited") continue;
    const invite = inviteEvents.find((x) => x.kind === "project.architect-invited" && x.projectId === e.projectId && x.personId === e.personId && x.at <= e.at);
    if (!invite || e.by !== e.personId) continue;
    addRecord({ id: `invite:${e.id}`, personId: e.personId, kind: "invite", what: `Invite, ${projectOf(e.projectId)?.name ?? e.projectId}`, projectId: e.projectId, since: invite.at, doneAt: e.at });
  }
  const approvalRecords = (person: PersonId) =>
    records.filter((r) => r.personId === person).sort((a, b) => b.doneAt.localeCompare(a.doneAt));

  // ---- Attention ----
  const item = (base: Omit<AttentionItem, "waitedDays" | "overdueDays" | "tier" | "projectName" | "projectCode"> & { overdue?: boolean }): AttentionItem => {
    const p = base.projectId ? projectOf(base.projectId) : undefined;
    const waitedDays = waitedDaysOf(base.since);
    const overdueDays = base.due ? Math.max(0, daysBetween(datePart(base.due), clockToday())) : 0;
    const { overdue, ...rest } = base;
    return {
      ...rest,
      projectName: p?.name,
      projectCode: p?.code || undefined,
      waitedDays,
      overdueDays,
      tier: overdue ? "urgent" : tierOf(waitedDays, base.due),
    };
  };

  const attentionCache = new Map<PersonId, AttentionItem[]>();

  function buildAttention(person: PersonId): AttentionItem[] {
    const me = personOf(person);
    if (!me) return [];
    const out: AttentionItem[] = [];
    const has = (id: string) => out.some((x) => x.id === id);
    const push = (x: AttentionItem) => {
      if (!has(x.id)) out.push(x);
    };
    // After stage 10, for whoever records the close-out: the final inspection, then the
    // handover once the office has nothing left to wait for. No money word in either row.
    const closeOutRows = (p: ProjectView) => {
      const closing = core.closeOut(p.id);
      if (closing?.state === "to-inspect")
        push(item({ id: `close-out:${p.id}:inspection`, kind: "site", what: "Record the final inspection", detail: "All ten stages complete", projectId: p.id, since: closing.builtOn ?? clockToday(), href: closing.href, action: "Record", approval: false }));
      if (closing?.state === "to-hand-over" && closing.inspection && closing.officeClear)
        push(item({ id: `close-out:${p.id}:handover`, kind: "site", what: `Hand over ${p.name}`, detail: `Final inspection done ${formatShortDate(closing.inspection.on)}`, projectId: p.id, since: closing.inspection.at ?? closing.inspection.on, href: closing.href, action: "Hand over", approval: false }));
    };

    // ---- The client ----
    if (me.role === "client") {
      for (const id of live.filter((p) => isClientOf(p.id, person)).map((p) => p.id)) {
        for (const r of clientRequests) {
          if (r.projectId !== id || r.escalation?.open) continue;
          if (r.status === "fee-with-client" && r.fee)
            push(item({ id: `fee:${r.id}`, kind: "fee", what: `Approve the fee, ${r.title.toLowerCase()}`, projectId: id, since: r.waitingSince ?? r.fee.generatedAt, href: DESK_HREF.clientRequests, action: "Approve", figure: inr(r.fee.total), approval: true }));
        }
        for (const s of core.designStages(id))
          for (const d of s.items)
            if (d.status === "waiting" && d.uploadedAt)
              push(item({ id: `design:${id}:${d.id}`, kind: "design", what: `Review ${d.title.toLowerCase()}`, detail: d.version ? `Version ${d.version}` : undefined, projectId: id, since: d.uploadedAt, due: d.neededBy ?? undefined, href: DESK_HREF.clientDesign(d.id), action: "Review", approval: true }));
        for (const s of core.payments(id))
          if (s.state === "due" && s.letterRaisedAt)
            push(item({ id: `pay:${id}:${s.n}`, kind: "payment", what: `Pay ${s.instalmentLabel}`, projectId: id, since: s.letterRaisedAt, due: s.dueDate ?? undefined, href: DESK_HREF.clientPayments, action: "Pay", figure: inr(s.outstanding), approval: true }));
        for (const r of core.revisions)
          if (r.projectId === id && r.status === "with-client")
            push(item({ id: `rev:${r.id}`, kind: "approval", what: r.item, projectId: id, since: r.raisedAt, due: r.heldUntil, href: DESK_HREF.clientChanges, action: "Decide", approval: true }));
        const ask = npsAsk(id);
        if (ask) push(item({ id: `nps:${id}:${ask.milestone}`, kind: "nps", what: "Rate us", detail: ask.point, projectId: id, since: ask.since, href: DESK_HREF.client, action: "Rate", approval: false }));
        // Her changes on site: the cost to approve, then the payment once the link is sent.
        for (const c of core.siteChanges(id)) {
          if (c.state === "with-client" && c.costedAt)
            push(item({ id: `change:${c.id}:approve`, kind: "change", what: "Approve the change", detail: c.what, projectId: id, since: c.costedAt, href: CLIENT_CHANGES_HREF.change(c.id), action: "Review", figure: c.total ? inr(c.total) : undefined, approval: true }));
          else if (c.state === "to-pay" && c.link)
            push(item({ id: `change:${c.id}:pay`, kind: "change", what: "Pay for the change", detail: c.what, projectId: id, since: c.link.at, href: CLIENT_CHANGES_HREF.change(c.id), action: "Pay", figure: c.total ? inr(c.total) : undefined, approval: true }));
        }
        // Revised pricing to approve, then its new payment schedule.
        const priced = core.revisedPricingFor(id);
        if (priced?.state === "sent" && priced.sentAt)
          push(item({ id: `pricing:${priced.id}`, kind: "approval", what: "Approve revised pricing", detail: `Net cost ${inr(priced.netCost.total)} with GST`, projectId: id, since: priced.sentAt, due: priced.validUntil, href: PRICING_HREF.client, action: "Review", figure: inr(priced.next.total), approval: true }));
        else if (priced?.scheduleState === "waiting" && priced.approvedAt)
          push(item({ id: `pricing-schedule:${priced.id}`, kind: "approval", what: "Approve the new payment schedule", projectId: id, since: priced.approvedAt, href: PRICING_HREF.clientSchedule, action: "Approve", approval: true }));
      }
      return out;
    }

    // ---- Everyone on the staff: own tasks and reviews ----
    for (const t of core.tasks) {
      if (t.kind !== "work") continue;
      const open = t.status === "planned" || t.status === "in-progress" || t.status === "revision";
      if (t.person === person && open && t.dueAt && daysBetween(clockToday(), datePart(t.dueAt)) <= 2)
        push(item({ id: `task:${t.id}`, kind: "task", what: t.title, detail: t.status === "revision" ? (t.note ? `Sent back: ${t.note}` : "Sent back") : undefined, projectId: t.projectId, since: t.assignedOn, due: datePart(t.dueAt), href: DESK_HREF.tasks(me.role), action: t.status === "planned" ? "Start" : "Hand in", approval: false }));
      if (t.assignedBy === person && t.status === "submitted")
        push(item({ id: `task:${t.id}`, kind: "review", what: `Review ${firstOf(t.person)}'s ${t.short ?? t.title.toLowerCase()}`, projectId: t.projectId, since: t.submittedAt ?? t.assignedOn, href: DESK_HREF.tasks(me.role), action: "Review", approval: true }));
    }

    if (me.role === "architect") {
      // Client requests routed to this Project Head.
      for (const r of clientRequests) {
        if (r.waitingOn !== "head" || r.head !== person) continue;
        const asked = r.type === "hours" ? `${r.hours ?? 0} more hours, ${r.askedBy.split(" ")[0]}` : r.title;
        if (r.status === "fee-declined")
          push(item({ id: `req:${r.id}`, kind: "request", what: `Fee declined, ${asked}`, detail: "To BD or close", projectId: r.projectId, since: r.waitingSince ?? r.raisedAt, href: DESK_HREF.projectRequests(r.projectId, r.id), action: "Decide", approval: true }));
        else
          push(item({ id: `req:${r.id}`, kind: "request", what: asked, detail: `${r.feeWaived ? "Fee waived" : r.type === "hours" ? "Advisory hours" : "Change"} · ${r.stageName}`, projectId: r.projectId, since: r.raisedAt, href: DESK_HREF.projectRequests(r.projectId, r.id), action: "Decide", approval: true }));
      }
      for (const inv of openInvites)
        if (inv.personId === person)
          push(item({ id: `invite:${inv.projectId}:${inv.personId}`, kind: "invite", what: `Join ${projectOf(inv.projectId)?.name ?? inv.projectId}`, detail: `From ${firstOf(inv.by)}`, projectId: inv.projectId, since: inv.at, href: DESK_HREF.projectTeam(inv.projectId), action: "Accept", approval: true }));
      for (const p of live) {
        if (p.team.head !== person) continue;
        for (const m of p.milestones)
          if (m.state === "done")
            push(item({ id: `pay:${p.id}:${m.n}`, kind: "payment", what: `Raise letter, ${m.n === 0 ? "sign-up" : `instalment ${m.n}`}`, projectId: p.id, since: m.doneOn ?? m.dueOn, href: PROJECT_HREF.stages(p.id), action: "Raise", figure: inr(m.total), approval: true }));
      }
      for (const p of live) {
        if (p.team.head !== person && !p.team.architects.includes(person)) continue;
        for (const s of core.designStages(p.id))
          for (const d of s.items)
            if (d.status === "modify" && d.preparedBy === person)
              push(item({ id: `design:${p.id}:${d.id}`, kind: "design", what: `Revise ${d.title.toLowerCase()}`, detail: d.comment, projectId: p.id, since: d.decidedAt ?? clockToday(), href: DESK_HREF.designItem(p.id, d.id), action: "Upload", approval: false }));
      }
      // Their drawings (12 Dec): flags the Project Manager sent back to them (to correct, add the
      // detail, upload, or reply), then drawings late or due within a week by their timeline (the
      // clock started: the stage before is uploaded), each opening its stage screen at the drawing.
      // The Head Architect no longer answers flags: they are on his watch strip only.
      for (const f of core.drawingFlags) {
        if (f.state !== "with-architect" || f.architect !== person) continue;
        const d = core.drawing(f.drawingId);
        if (!d || projectOf(d.projectId)?.phase === "handed-over") continue;
        const asked = f.answer?.at ?? f.at;
        const what = f.kind === "missing" ? `Add the detail on ${d.sheet}` : f.kind === "late" ? `Upload ${d.sheet}` : `Correct ${d.sheet}`;
        push(item({ id: `drawing-flag:${f.id}`, kind: "drawing", what, detail: [f.note, `from ${firstOf(f.by)}`, d.chasedWords].filter(Boolean).join(" · "), projectId: d.projectId, since: asked, due: addDays(datePart(asked), RECTIFY_DAYS), href: drawingStageHref(d), action: "Answer", approval: true }));
      }
      for (const d of core.drawingTasksFor(person)) {
        if (d.openFlag?.state === "with-architect" && d.openFlag.architect === person) continue;
        if ((d.overdue || d.dueSoon) && d.dueOn) {
          // The timeline in the row: "Day 5 of 6 · due tomorrow", "5 days late"; and the site's chase.
          const when = d.clock === "running" ? `${d.clockWords} · ${d.dueWords.charAt(0).toLowerCase()}${d.dueWords.slice(1)}` : d.dueWords;
          push(item({ id: `drawing:${d.id}`, kind: "drawing", what: `Upload ${d.sheet}`, detail: [d.title, when, d.chasedWords].filter(Boolean).join(" · "), projectId: d.projectId, since: (d.overdue ? d.dueOn : d.startedOn) ?? addDays(d.dueOn, -DUE_SOON_DAYS), due: d.dueOn, href: drawingStageHref(d), action: "Upload", approval: false }));
        }
      }
      // Questions from the site on their drawings.
      for (const d of core.drawings)
        if (d.by === person && d.openQuery?.waitingOn === "architect" && projectOf(d.projectId)?.phase !== "handed-over")
          push(item({ id: `drawing-query:${d.openQuery.id}`, kind: "drawing", what: `Answer ${d.openQuery.first} on ${d.sheet}`, detail: d.openQuery.text, projectId: d.projectId, since: d.openQuery.at, href: drawingStageHref(d), action: "Reply", approval: true }));
      // A firm with no Project Manager: the house's Project Head accepts its drawings in the app.
      for (const d of core.drawings)
        if (d.state === "uploaded" && core.canReceiveDrawing(d.id, person) && projectOf(d.projectId)?.phase !== "handed-over")
          push(item({ id: `drawing-receive:${d.id}:${d.rev}`, kind: "drawing", what: `Accept ${d.sheet} revision ${d.rev}`, detail: "No Project Manager", projectId: d.projectId, since: d.uploadedAt ?? clockToday(), href: drawingStageHref(d), action: "Accept", approval: false }));
      // Client changes on their houses (the Project Head owns them): to review, then the revised drawing.
      for (const c of core.siteChanges()) {
        if (c.owner !== person) continue;
        if (c.state === "with-architect")
          push(item({ id: `change:${c.id}:review`, kind: "change", what: `Review ${c.raisedByFirst}'s change`, detail: `${c.what} · Stage ${c.n}`, projectId: c.projectId, since: c.raisedAt, href: c.href, action: "Review", approval: true }));
        else if (c.state === "to-revise")
          push(item({ id: `change:${c.id}:revise`, kind: "change", what: "Upload the revised drawing", detail: `${c.what} · Stage ${c.n}`, projectId: c.projectId, since: c.clearedAt ?? c.raisedAt, href: c.href, action: "Upload", approval: false }));
        // The site's latest question with no architect's message after it (BD or the office
        // writing in between does not answer it). A change done or closed lets an old one go.
        const ask = siteQuestionOf(c);
        if (ask && changeMessageLive(c, ask.at))
          push(item({ id: `change-msg:${c.id}:${ask.id}`, kind: "change", what: `Answer ${ask.first} on the change`, detail: `${ask.text} · ${c.what}`, projectId: c.projectId, since: ask.at, href: c.href, action: "Reply", approval: false }));
      }
    }

    if (me.role === "site") {
      // The Project Manager accepts the revisions uploaded for his houses (or checks an architect's
      // reply to his flag) before the work they open; each row opens the stage at the drawing.
      for (const d of core.drawings) {
        if (!core.canReceiveDrawing(d.id, person)) continue;
        // His flag answered by a reply (no new revision): the row says so, whether or not he had
        // accepted the revision before flagging it.
        const replied = d.openFlag?.state === "with-pm" && d.openFlag.rectifiedRev === undefined;
        push(
          item({
            id: `drawing-receive:${d.id}:${d.rev}`,
            kind: "drawing",
            what: replied ? `Check ${firstOf(d.openFlag?.reply?.by ?? d.by)}'s reply on ${d.sheet}` : `Accept ${d.sheet} revision ${d.rev}`,
            detail: replied ? (d.openFlag?.reply?.note ?? d.title) : d.title,
            projectId: d.projectId,
            since: (replied ? d.openFlag?.reply?.at : d.uploadedAt) ?? clockToday(),
            href: drawingStageHref(d),
            action: "Accept",
            approval: false,
          }),
        );
      }
      // An architect's question to the site on a drawing of their houses.
      for (const d of core.drawings)
        if (d.openQuery?.waitingOn === "site" && core.canCommentDrawing(d.id, person))
          push(item({ id: `drawing-query:${d.openQuery.id}`, kind: "drawing", what: `Answer ${d.openQuery.first} on ${d.sheet}`, detail: d.openQuery.text, projectId: d.projectId, since: d.openQuery.at, href: drawingStageHref(d), action: "Reply", approval: false }));
      // Instructions, orders and client-change holds sent to them (Tasks). A site engineer reads a
      // hold as "Stage 4 · On hold" alone, with no reason (Poetry, 19 Dec); the Project Manager keeps it.
      const engineer = !core.isProjectManager(person);
      for (const x of core.tasksInbox(person).items) {
        if (!x.to.includes(person) || !x.open) continue;
        const href = `${SITE_PLACE_HREF.tasks}#${instructionAnchor(x.id)}`;
        // A change on a stage still to come holds nothing yet ("Holds stage 5 when it opens"): its
        // card stays on Tasks as a notice, with no row waiting on the site (F52).
        if (x.kind === "change" && x.state === "on-hold" && core.stageOf(x.projectId, x.n)?.state !== "open") continue;
        if (x.kind === "change" && x.state === "on-hold" && engineer)
          push(item({ id: x.id, kind: "instruction", what: `Stage ${x.n} · On hold`, projectId: x.projectId, since: x.at, href, action: "Open", approval: false }));
        else if (x.kind === "change" && x.state === "on-hold")
          push(item({ id: x.id, kind: "instruction", what: `Stage ${x.n} on hold: client change`, detail: x.text, projectId: x.projectId, since: x.at, href, action: "Open", approval: false }));
        else if (x.inForce && engineer && (x.kind === "hold" || x.kind === "stop"))
          push(item({ id: `instruction:${x.id}`, kind: "instruction", what: `Stage ${x.n} · On hold`, projectId: x.projectId, since: x.at, href, action: "Open", approval: false }));
        else if (x.kind === "change" && x.state === "new")
          push(item({ id: `instruction:${x.id}`, kind: "instruction", what: `Work resumes at stage ${x.n}`, detail: x.text, projectId: x.projectId, since: x.since, href, action: "Start", approval: false }));
        else if (x.inForce)
          push(item({ id: `instruction:${x.id}`, kind: "instruction", what: `${x.kindWords} at stage ${x.n}`, detail: `${x.text} · from ${x.fromFirst}`, projectId: x.projectId, since: x.at, href, action: "Open", approval: false }));
        else if (x.state === "new")
          push(item({ id: `instruction:${x.id}`, kind: "instruction", what: x.kind === "material" ? `Material change at stage ${x.n}` : `New instruction for stage ${x.n}`, detail: `${x.text} · from ${x.fromFirst}`, projectId: x.projectId, since: x.at, href, action: "Start", approval: false }));
      }
      // An architect's answer on a client change they wrote on: an architect's message after
      // their own latest one, until they read it on the change page (or it is an old one on a
      // change done or closed).
      for (const c of core.siteChanges()) {
        const answer = architectAnswerFor(c, person);
        if (!answer || !changeMessageLive(c, answer.at)) continue;
        const read = c.reads.find((r) => r.by === person)?.at ?? "";
        if (read >= answer.at) continue;
        push(item({ id: `change-msg:${c.id}:${answer.id}`, kind: "change", what: `${answer.first} answered on the change`, detail: `${answer.text} · ${c.what}`, projectId: c.projectId, since: answer.at, href: c.href, action: "Open", approval: false }));
      }
      // The stage board and the weekly photos, for every site this person may act on: a site
      // engineer's own sites, and every site for the Project Manager (a row about a site he is not
      // on names its engineer). A stage just opened, a stage past its days, a stage at 100% still
      // to mark complete, and the Saturday photos once they are due or late.
      for (const p of core.sitesFor(person)) {
        const open = core.stageBoard(p.id)?.open ?? null;
        const who = p.team.engineers.includes(person) ? "" : p.team.engineers.map(firstOf).join(", ");
        const tag = (words: string) => (who ? `${who} · ${words}` : words);
        // Each row opens the stage's own screen (12 Dec); never a payment word on the site.
        const href = open ? PROJECT_HREF.stage(p.id, open.n, STAGE_SECTION.work) : PROJECT_HREF.project(p.id);
        if (open && !open.begun && open.startedOn)
          push(item({ id: `stage-open:${p.id}:${open.n}`, kind: "site", what: `Stage ${open.n} open`, detail: tag(open.work), projectId: p.id, since: open.startedOn, href, action: "Open", approval: false }));
        if (open?.late && open.dueOn)
          push(item({ id: `stage-late:${p.id}:${open.n}`, kind: "site", what: `Stage ${open.n}, ${open.clockWords}`, detail: tag(`${open.work} · due ${formatShortDate(open.dueOn)}`), projectId: p.id, since: open.dueOn, due: open.dueOn, href, action: "Open", approval: false, overdue: true }));
        // Only a stage the person can complete from its screen, as the store checks it
        // (role-screen completeStageProblem): not one on hold or paused, nor one whose work waits
        // on drawings. Posting its photos or a note is theirs to do there, so those still count.
        const siteTasks = open ? core.siteStage(p.id) : null;
        const waitsOnDrawings = !!open && siteTasks?.n === open.n && siteTasks.tasks.some((t) => t.track !== "design" && t.gated);
        if (open && open.percent >= 100 && !open.onHold && !open.paused && !waitsOnDrawings)
          push(item({ id: `stage:${p.id}:${open.n}`, kind: "site", what: `Mark stage ${open.n} complete`, detail: tag(open.work), projectId: p.id, since: open.dueOn && open.dueOn < clockToday() ? open.dueOn : clockToday(), href, action: "Complete", approval: false }));
        const weekly = core.weeklyProgress(p.id);
        if ((weekly.state === "due" || weekly.state === "late") && weekly.dueOn)
          push(item({ id: `photos:${p.id}:${weekly.dueOn}`, kind: "site", what: "Post the week's photos", detail: tag(weekly.dueWords), projectId: p.id, since: weekly.dueOn, due: weekly.dueOn, href: PROJECT_HREF.stage(p.id, open?.n ?? weekly.suggest?.stage ?? weekly.stages[0] ?? 1, STAGE_SECTION.photos), action: "Post", approval: false, overdue: weekly.state === "late" }));
        // After stage 10, for the house's Project Manager: the final inspection to record, then
        // the handover once the office has nothing left to wait for. No money word in either row.
        if (core.projectManagerOf(p.id) === person) closeOutRows(p);
      }
      // Poetry, 19 Dec: material requests. The house's Project Manager checks each site engineer's
      // request before procurement sees it; the engineer is told when one is sent back; the raiser
      // or the Project Manager may chase a checked one nobody has ordered (the time rule, firm.ts),
      // and the Project Manager is copied on a chase he did not make. Each row opens the request
      // on its stage's Order material tab. No vendor and no money word.
      for (const r of core.requests) {
        if (r.queued || projectOf(r.projectId)?.phase === "handed-over") continue;
        const href = stageRequestHref(r);
        const short = requestShortName(r.no);
        if (r.approval === "pending" && r.manager === person && r.by !== person)
          push(item({ id: `mr-check:${r.no}`, kind: "material", what: `Check quantities · ${short} · ${firstOf(r.by)} · ${stageName(r.n)}`, detail: r.lineWords.join("; "), projectId: r.projectId, since: r.sentAt || r.at, href, action: "Check", approval: true }));
        const newer = core.requests.some((x) => x.projectId === r.projectId && x.n === r.n && x.by === r.by && x.at > r.at);
        if (r.approval === "returned" && r.by === person && r.returnedAt && !newer && waitedDaysOf(r.returnedAt) <= 3)
          push(item({ id: `mr-back:${r.no}`, kind: "material", what: `${short} sent back · ${stageName(r.n)}`, detail: [r.returnNote, r.returnedBy ? `from ${firstOf(r.returnedBy)}` : ""].filter(Boolean).join(" · "), projectId: r.projectId, since: r.returnedAt, href, action: "Open", approval: false }));
        if (core.mayEscalate(r.no, person))
          push(item({ id: `mr-esc-ready:${r.no}`, kind: "material", what: "Not ordered yet · escalate?", detail: `${short} · ${r.lineWords[0]}${r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ""} · needed by ${formatShortDate(r.neededBy)}`, projectId: r.projectId, since: r.approvedAt ?? r.at, due: r.neededBy, href, action: "Escalate", approval: false }));
        const chase = r.escalations.at(-1);
        const stillToOrder = r.status === "New" || r.status === "Seen" || r.status === "PO in part";
        if (chase && stillToOrder && r.manager === person && chase.by !== person)
          push(item({ id: `mr-esc:${r.no}`, kind: "material", what: `${firstOf(chase.by)} escalated ${short}`, detail: [chase.note, `${stageName(r.n)} · needed by ${formatShortDate(r.neededBy)}`].filter(Boolean).join(" · "), projectId: r.projectId, since: chase.at, href, action: "Open", approval: false }));
      }
      // Logins tracked (19 Dec): after 10 in the morning on a working day, a quiet row for each of
      // the Project Manager's site engineers who has not signed in today.
      const sunday = new Date(`${clockToday()}T12:00:00Z`).getUTCDay() === 0;
      if (core.isProjectManager(person) && !sunday && clockTime() >= "10:00") {
        const asked = new Set<PersonId>();
        for (const p of core.projects) {
          if (p.phase === "draft" || p.phase === "handed-over" || !core.managesSite(person, p.id)) continue;
          for (const id of p.team.engineers) {
            const who = personOf(id);
            if (asked.has(id) || !who?.active || core.isProjectManager(id) || core.signedInToday(id)) continue;
            asked.add(id);
            const last = core.lastSignIn(id);
            push(item({ id: `signin:${id}`, kind: "site", what: `${who.first} has not signed in today`, detail: last ? `Last in ${formatShortDate(datePart(last))}, ${formatTime(last)}` : "Not signed in yet", projectId: p.id, since: clockToday(), href: PROJECT_HREF.project(p.id), approval: false }));
          }
        }
      }
    }
    // A house with no Project Manager (the post left empty): the admin records both acts, so the
    // same two rows are hers.
    if (me.role === "admin")
      for (const p of core.projects) if (p.phase === "building" && core.closeOut(p.id)?.manager === null) closeOutRows(p);
    // A house being built with nobody who may act on its site (no Project Manager in the post and
    // no active site engineer on it): no photos, no stage closed, so the admin is asked to fill
    // the post (audit F66).
    if (me.role === "admin")
      for (const p of core.projects)
        if (p.phase === "building" && core.projectManagerOf(p.id) === null && !p.team.engineers.some((id) => personOf(id)?.active))
          push(item({ id: `site-empty:${p.id}`, kind: "site", what: `Nobody on site at ${p.name}`, detail: "No Project Manager and no site engineer", projectId: p.id, since: clockToday(), href: `${PROJECT_HREF.project(p.id)}/team`, action: "Assign", approval: false }));

    // The answer to a question they asked on a drawing: the asker is told until they open the
    // drawing (drawing.seen) or write on it again. Both ways: the site's question answered by
    // the architect, the architect's answered by the site. Counted under Drawings.
    if (me.role === "architect" || me.role === "site" || me.role === "admin")
      for (const a of core.drawingAnswersFor(person)) {
        const d = core.drawing(a.drawingId);
        if (!d || projectOf(d.projectId)?.phase === "handed-over") continue;
        push(item({ id: `drawing-answer:${a.id}`, kind: "drawing", what: `${a.first} answered on ${d.sheet}`, detail: a.text, projectId: d.projectId, since: a.at, href: drawingStageHref(d), action: "Open", approval: false }));
      }

    // The instruction exchange, both ways. A recipient paused it with a reason (often a question,
    // "which sheet?"): its sender answers (audit F40), and the answer then waits on whoever
    // paused it, beside Resume. The site's question to the architect (F41): the architect
    // answers on the stage; the asker reads the answer there and closes it.
    if (me.role === "architect" || me.role === "site" || me.role === "admin")
      for (const x of core.instructions()) {
        if (!x.open && !(x.kind === "question" && x.state === "done")) continue;
        if (projectOf(x.projectId)?.phase === "handed-over") continue;
        const onStage = PROJECT_HREF.stage(x.projectId, x.n, instructionAnchor(x.id));
        if (x.kind === "question") {
          if (x.state === "new" && core.canAnswerInstruction(x.id, person) && x.to.includes(person))
            push(item({ id: `question:${x.id}`, kind: "instruction", what: `Answer ${x.fromFirst}'s question on stage ${x.n}`, detail: x.text, projectId: x.projectId, since: x.at, href: onStage, action: "Answer", approval: false }));
          else if (x.state === "done" && x.answer && x.from === person)
            push(item({ id: `question:${x.id}`, kind: "instruction", what: `${x.answer.byFirst} answered your question on stage ${x.n}`, detail: x.answer.note, projectId: x.projectId, since: x.answer.at, href: onStage, action: "Open", approval: false }));
          continue;
        }
        // Its sender answers, or, once the sender is off the house, its Project Head or Project Manager.
        if (x.awaitsAnswer && x.answerBy.includes(person)) {
          const own = x.from === person;
          const href = own && me.role === "architect" ? `${ARCHITECT_PLACE_HREF.tasks}#${instructionAnchor(x.id)}` : own && me.role === "site" ? `${SITE_PLACE_HREF.tasks}#${instructionAnchor(x.id)}` : onStage;
          const by = x.history.at(-1)?.byName.split(" ")[0] ?? "The site";
          const whose = own ? "your" : `${x.fromFirst}'s`;
          push(item({ id: `instruction-paused:${x.id}`, kind: "instruction", what: `${by} paused ${whose} instruction at stage ${x.n}`, detail: x.note ?? x.text, projectId: x.projectId, since: x.since, href, action: "Answer", approval: false }));
        } else if (x.state === "paused" && x.answer && x.to.includes(person) && x.history.at(-1)?.by === person)
          push(item({ id: `instruction:${x.id}`, kind: "instruction", what: `${x.answer.byFirst} answered at stage ${x.n}`, detail: x.answer.note, projectId: x.projectId, since: x.answer.at, href: `${SITE_PLACE_HREF.tasks}#${instructionAnchor(x.id)}`, action: "Resume", approval: false }));
      }

    if (me.role === "architect" || me.role === "site") {
      for (const t of core.planTasksFor(person)) {
        if (!t.late || t.state === "done" || t.state === "locked" || t.track === "payment") continue;
        // The final inspection and the handover are recorded by the Project Manager (his
        // close-out rows above), not by the engineer the plan names for them.
        if (CLOSE_OUT_TEMPLATES.includes(t.templateId)) continue;
        // On site a construction stage has its own clock and one row (above), not one a task.
        if (me.role === "site" && t.milestone !== null) continue;
        // An architect's task the client approves is its design sheet: while the sheet waits on
        // the client it is not his to do (nor late against him), a sheet sent back for changes
        // is his "Revise" row above, and otherwise the row opens the sheet in its project's Drawings tab.
        const stages = me.role === "architect" && t.clientApproves ? core.designStages(t.projectId) : [];
        const sheet = stages.flatMap((s) => s.items).find((x) => x.id === t.templateId);
        if (sheet?.status === "waiting" || (sheet?.status === "modify" && sheet.preparedBy === person)) continue;
        // A sheet the shelf keeps locked (its stage, or the draft or option before it not yet
        // approved) cannot be uploaded: no "Upload" row for it, so nothing counts a dead row (F22).
        if (sheet && designSheetLocks(stages).get(sheet.id)) continue;
        push(item({ id: `plan:${t.id}`, kind: "site", what: t.name, detail: daysLateText(t.daysLate), projectId: t.projectId, since: t.plannedStart, due: t.plannedEnd, href: sheet ? DESK_HREF.designItem(t.projectId, t.templateId) : DESK_HREF.project(t.projectId), action: sheet ? "Upload" : undefined, approval: false }));
      }
    }

    if (me.role === "finance" && me.access.includes("finance")) {
      for (const s of core.paymentStages)
        if (s.state === "client-paid" && s.clientPaidAt)
          push(item({ id: `confirm:${s.projectId}:${s.n}`, kind: "payment", what: `Confirm ${s.instalmentLabel}`, projectId: s.projectId, since: s.clientPaidAt, href: moneyRowHref(s.projectId, s.n), action: "Confirm", figure: inr(s.outstanding), approval: true }));
      for (const r of clientRequests)
        if (r.waitingOn === "finance" && r.fee)
          push(item({ id: `fee:${r.id}`, kind: "fee", what: `Bill ${r.title.toLowerCase()}`, projectId: r.projectId, since: r.fee.approvedAt ?? r.raisedAt, href: DESK_HREF.projectFees(r.projectId), action: "Bill", figure: inr(r.fee.total), approval: true }));
      // Money that waits on the office (14 Dec): an instalment whose work is done and whose letter
      // nobody has raised, and a letter out past its due date. Each row opens that instalment's
      // stage Money tab (Poetry, 19 Dec; the sign-up's on the project's Money tab). The Project Head can raise the letter too (his own "Raise letter" row): once
      // either of them has, the instalment is no longer one to raise and the row is gone for both.
      for (const s of core.paymentStages) {
        const p = projectOf(s.projectId);
        if (!p || p.phase === "draft") continue;
        if (s.canRaiseLetter) {
          const m = p.milestones.find((x) => x.n === s.n);
          // From the day the work was done; for money in with no letter (a booking token), the day it came in.
          const lastIn = core.receipts.filter((r) => r.projectId === s.projectId && r.n === s.n).map((r) => r.on).sort().pop();
          const from = m?.doneOn ?? lastIn ?? s.letterRequestedAt ?? s.expectedDueDate;
          const since = from && datePart(from) < clockToday() ? from : clockToday();
          push(item({ id: `raise:${s.projectId}:${s.n}`, kind: "payment", what: "Raise the letter", detail: s.instalmentLabel, projectId: s.projectId, since, href: moneyRowHref(s.projectId, s.n), action: "Raise", figure: inr(s.outstanding), approval: false }));
        } else if (s.state === "due" && s.overdueDays > 0) {
          push(item({ id: `overdue:${s.projectId}:${s.n}`, kind: "payment", what: "Overdue", detail: `${s.instalmentLabel} · ${dayCount(s.overdueDays)}`, projectId: s.projectId, since: s.dueDate ?? s.letterRaisedAt ?? clockToday(), due: s.dueDate ?? undefined, href: moneyRowHref(s.projectId, s.n), action: "Open", figure: inr(s.outstanding), approval: false, overdue: true }));
        }
      }
    }

    // Client changes approved with a cost: procurement (the house's and the lead) and accounts send
    // the payment link; procurement confirms the money once she has paid (the hold clears then).
    if (me.role === "finance") {
      const accounts = me.access.includes("finance");
      for (const c of core.siteChanges()) {
        const house = projectOf(c.projectId);
        const buyer = isProcurementLead(person) || !!house?.team.procurement.includes(person);
        if (c.state === "to-send-link" && (buyer || accounts))
          push(item({ id: `change:${c.id}:link`, kind: "change", what: "Send the payment link", detail: `${c.what} · ${c.raisedByFirst}`, projectId: c.projectId, since: c.decidedAt ?? c.raisedAt, href: c.href, action: "Link sent", figure: c.total ? inr(c.total) : undefined, approval: true }));
        else if (c.state === "to-confirm" && buyer)
          push(item({ id: `change:${c.id}:confirm`, kind: "change", what: "Confirm the change payment", detail: `${c.what} · ${c.raisedByFirst}${c.paid?.ref ? ` · ${c.paid.ref}` : ""}`, projectId: c.projectId, since: c.paid?.at ?? c.raisedAt, href: c.href, action: "Confirm", figure: c.total ? inr(c.total) : undefined, approval: true }));
      }
    }

    // Procurement's green signal (Poetry, 19 Dec): an instalment in full whose stage waits for it,
    // on a house the person buys for. It stands second on Today, under any escalation.
    if (me.role === "finance" && !me.access.includes("finance")) {
      for (const s of core.paymentStages) {
        if (!s.awaitingSignal || core.greenSignalProblem(s.projectId, s.n, person) !== null) continue;
        const p = projectOf(s.projectId);
        if (!p || p.phase === "draft") continue;
        const since = s.receivedAt ? datePart(s.receivedAt) : clockToday();
        push(item({ id: `green:${s.projectId}:${s.n}`, kind: "payment", what: `Green signal · Stage ${s.n}`, detail: `${s.instalmentLabel} in full`, projectId: s.projectId, since, href: moneyRowHref(s.projectId, s.n), action: "Give", approval: true }));
      }
    }

    // A new material request reaches the procurement lead as well as the site's own procurement
    // person (whose row, with its buttons, comes from the register below). Accounts do not get
    // request rows (step 1, D6): the accountant's Today is money in, letters and bills.
    if (me.role === "finance" && !me.access.includes("finance")) {
      for (const r of core.requestsReaching(person)) {
        // A chased request reaches the procurement lead and the house's buyers at the top (Poetry, 19 Dec).
        const chase = r.escalations.at(-1);
        const buyer = isProcurementLead(person) || r.procurement.includes(person) || (projectOf(r.projectId)?.team.procurement ?? []).includes(person);
        if (chase && buyer && (r.status === "New" || r.status === "Seen" || r.status === "PO in part"))
          push(item({ id: `mr-esc:${r.no}`, kind: "material", what: `Escalated · ${r.no}, ${r.lineWords[0]}${r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ""}`, detail: [`${firstOf(chase.by)} · ${stageName(r.n)} · needed by ${formatShortDate(r.neededBy)}`, chase.note].filter(Boolean).join(" · "), projectId: r.projectId, since: chase.at, href: SITE_HREF.financeRequest(r), action: "Open", approval: true, overdue: true }));
        if (r.status !== "New" || r.procurement.includes(person) || (projectOf(r.projectId)?.team.procurement ?? []).includes(person)) continue;
        push(item({ id: `mr:${r.no}`, kind: "material", what: `${r.no}, ${r.lineWords[0]}${r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ""}`, detail: `${requestStatusWords(r.status)} · ${stageName(r.n)} · ${firstOf(r.by)}`, projectId: r.projectId, since: reachedProcurementAt(r), href: SITE_HREF.financeRequest(r), action: "Open", approval: false }));
      }
    }

    if (me.role === "bd") {
      for (const p of prospects) {
        if (p.advisor !== person || p.status !== "active") continue;
        // The same two kinds the lead strip lists (leadInbox): a follow-up due, or a new lead nobody has called.
        if (p.followUpDue)
          push(item({ id: `prospect:${p.id}`, kind: "prospect", what: `Follow up ${p.owner}`, detail: `${p.levelLabel}, ${daysText(p.quietDays)} quiet`, since: p.followUpOn, href: DESK_HREF.prospect(p.id), action: "Call", approval: false }));
        else if (toCall(p))
          push(item({ id: `prospect:${p.id}`, kind: "prospect", what: `Call ${p.owner}`, detail: `New lead · ${p.sourceWords}`, since: p.registeredAt, href: DESK_HREF.prospect(p.id), action: "Call", approval: false }));
      }
      for (const r of clientRequests)
        if (r.escalation?.open && r.escalation.to === person)
          push(item({ id: `esc:${r.id}`, kind: "escalation", what: r.title, detail: r.escalation.reason, projectId: r.projectId, since: r.escalation.at, href: DESK_HREF.escalations, action: "Settle", approval: true }));
      // A client change with the architect: her BD contact may talk it over (and talk her out of it).
      for (const c of core.siteChanges())
        if (c.state === "with-architect" && advisorOf(c.projectId) === person)
          push(item({ id: `change:${c.id}:talk`, kind: "change", what: `Talk to ${c.raisedByFirst} about a change`, detail: `${c.what} · Stage ${c.n}`, projectId: c.projectId, since: c.raisedAt, href: c.href, action: "Call", approval: false }));
      for (const x of pairs)
        if (!x.repliedAt && advisorOf(x.projectId) === person)
          push(item({ id: `msg:${x.projectId}:${x.at}`, kind: "message", what: `Reply to ${x.from}`, projectId: x.projectId, since: x.at, href: DESK_HREF.project(x.projectId), action: "Reply", approval: false }));
      for (const p of clientProjectsOf(person)) {
        const latest = latestAnswer(p.id);
        if (latest && latest.band === "detractor" && waitedDaysOf(latest.at) <= 30)
          push(item({ id: `nps:${p.id}:${latest.milestone}`, kind: "nps", what: `Call ${p.clients[0] ?? "the client"}`, detail: `Scored ${latest.score}`, projectId: p.id, since: latest.at, href: DESK_HREF.project(p.id), action: "Call", approval: false }));
      }
    }

    // ---- Rates below the spec sheet and revised pricing (business development only) ----
    // The Business Head: rates and revised pricing waiting on his approval, with how long. The
    // executive who prepared one: a decline to rework, the client's question or send-back, and a
    // draft to send on; on her own drafts, a rate below the sheet to ask about or rework.
    if (me.role === "bd") {
      const head = core.isBusinessHead(person);
      for (const v of core.rateApprovals) {
        if (!v.draftId || v.sheetRate === null) continue;
        const sheet = `${inr(v.rate)} on the ${inr(v.sheetRate)} sheet`;
        if (head && v.state === "requested" && v.request)
          push(item({ id: `rate:${v.draftId}`, kind: "approval", what: `Approve the rate, ${v.name}`, detail: `${sheet} · ${firstOf(v.request.by)}`, since: v.request.at, href: DESK_HREF.onboard(v.draftId), action: "Decide", figure: `${inr(v.rate)}/sq ft`, approval: true }));
        else if (!head && v.owner === person && v.state === "declined" && v.decision)
          push(item({ id: `rate:${v.draftId}`, kind: "approval", what: `Rework the rate, ${v.name}`, detail: v.decision.note ?? `${firstOf(v.decision.by)} declined ${sheet}`, since: v.decision.at, href: DESK_HREF.onboard(v.draftId), action: "Open", figure: `${inr(v.rate)}/sq ft`, approval: false }));
        else if (!head && v.owner === person && v.state === "needed") {
          const saved = events.findLast((e) => e.kind === "draft.saved" && e.draftId === v.draftId && e.step === 2)?.at;
          const since = saved ?? core.drafts.find((d) => d.id === v.draftId)?.startedAt ?? clockToday();
          push(item({ id: `rate:${v.draftId}`, kind: "approval", what: `Ask ${firstOf(core.businessHead)} to approve the rate`, detail: `${v.name} · ${sheet}`, since: since || clockToday(), href: DESK_HREF.onboard(v.draftId), action: "Ask", figure: `${inr(v.rate)}/sq ft`, approval: false }));
        }
      }
      if (head)
        for (const r of core.pricingForHead)
          push(item({ id: `pricing:${r.id}`, kind: "approval", what: "Approve revised pricing", detail: `From ${firstOf(r.submittedBy ?? r.preparedBy)} · Net cost ${inr(r.netCost.amount)} before GST`, projectId: r.projectId, since: r.submittedAt ?? r.savedAt, href: PRICING_HREF.staff(r.projectId), action: "Review", figure: inr(r.next.total), approval: true }));
      for (const r of core.revisedPricing) {
        // Whoever prepared it (the last save); one prepared outside business development, or by
        // someone since deactivated, falls to the client's BD person.
        const preparer = personOf(r.preparedBy)?.role === "bd" && personOf(r.preparedBy)?.active ? r.preparedBy : null;
        // The house's BD contact while active, else the Business Head: sent back by the client or
        // declined by the Business Head, it always reaches this person too, so it is a counted
        // row for someone even when the preparer does not hold the house (Today lists only the
        // rows on houses a person holds).
        const poc = advisorOf(r.projectId);
        const contact = personOf(poc)?.role === "bd" && personOf(poc)?.active ? poc : core.businessHead;
        const owner = preparer ?? contact;
        const told = owner === person || contact === person;
        const from = preparer && preparer !== person ? ` · prepared by ${firstOf(preparer)}` : "";
        if (r.state === "returned" && r.returned) {
          if (told)
            push(item({ id: `pricing:${r.id}`, kind: "approval", what: r.returned.type === "question" ? "Answer on revised pricing" : "Revised pricing sent back", detail: `${r.returned.note}${from}`, projectId: r.projectId, since: r.returned.at, href: PRICING_HREF.staff(r.projectId), action: "Open", figure: inr(r.next.total), approval: true }));
        } else if (r.state === "draft" && r.declined) {
          if (told)
            push(item({ id: `pricing:${r.id}`, kind: "approval", what: "Rework revised pricing", detail: `${r.declined.note}${from}`, projectId: r.projectId, since: r.declined.at, href: PRICING_HREF.staff(r.projectId), action: "Open", figure: inr(r.next.total), approval: false }));
        } else if (r.state === "draft" && told)
          push(item({ id: `pricing:${r.id}`, kind: "approval", what: head ? "Send revised pricing" : "Send revised pricing for approval", detail: `Net cost ${inr(r.netCost.amount)} before GST`, projectId: r.projectId, since: r.savedAt, href: PRICING_HREF.staff(r.projectId), action: "Send", figure: inr(r.next.total), approval: false }));
      }
    }

    // ---- Getting a new client started (onboard.ts) ----
    // The Head Architect (the admin when nobody holds the post) confirms a team the portal
    // suggested; a client's point of contact and the admin chase an invite nobody has used two
    // days after it (or the last reminder); the Project Head (else the point of contact)
    // confirms the first design meeting a client asked for.
    const headArchitects = (core.postHolders.headArchitect ?? []).filter((id) => personOf(id)?.active);
    const confirmsTeams = headArchitects.includes(person) || (headArchitects.length === 0 && me.role === "admin");
    if (confirmsTeams)
      for (const t of core.teamsToConfirm)
        push(item({ id: t.rowId, kind: "approval", what: `Confirm the team for ${t.projectName}`, detail: "Team suggested", projectId: t.projectId, since: t.openedAt, href: PROJECT_HREF.teamSuggested(t.projectId), action: "Confirm", approval: true }));
    for (const n of core.signInNudges)
      if (n.poc === person || me.role === "admin")
        push(item({ id: n.rowId, kind: "invite", what: `${n.first} hasn't signed in`, detail: n.invitedWords, projectId: n.projectId, since: n.lastAt, href: PROJECT_HREF.project(n.projectId), action: "Remind", approval: false }));
    for (const m of core.meetingsToConfirm)
      if (m.decider === person)
        push(item({ id: m.rowId, kind: "approval", what: m.lapsed ? `Pick a new time for ${m.clientFirst}'s design meeting` : `Confirm ${m.clientFirst}'s design meeting`, detail: m.lapsed ? `${m.slotWords} · Time passed` : m.slotWords, projectId: m.projectId, since: m.requestedAt, due: m.day, href: PROJECT_HREF.designMeeting(m.projectId), action: m.lapsed ? "Pick another time" : "Confirm", approval: true }));

    // ---- Everything else on the person's register, dated from what created it ----
    for (const t of core.turns(person, "all")) {
      if (has(t.id)) continue;
      let since = addDays(clockToday(), -t.days);
      let kind: AttentionKind = "approval";
      let approval = false;
      let detail = t.status?.[0];
      // A raised letter the client says she has paid is already on the list as "Confirm".
      const letter = /^pay:([^:]+):(\d+)$/.exec(t.id);
      if (letter && has(`confirm:${letter[1]}:${letter[2]}`)) continue;
      // An overdue letter is on the accountant's list once, as "Overdue" with its days.
      if (letter && has(`overdue:${letter[1]}:${letter[2]}`)) continue;
      if (t.id.startsWith("mr:")) {
        const r = core.requests.find((x) => `mr:${x.no}` === t.id);
        // With no PO yet it has waited since it reached procurement (the Project Manager's check,
        // Poetry 19 Dec); after one, at its step.
        if (r) since = r.pos.length === 0 && r.sentAt ? reachedProcurementAt(r) : addDays(clockToday(), -r.days);
        kind = "material";
        approval = r?.status === "New";
        // The tag procurement reads: the stage and the engineer (the project's code is on the row).
        // The site reads its own status words (Requested, Accepted, Dispatched, Received).
        if (r) detail = me.role === "site" ? `${r.siteStatusWords} · ${stageName(r.n)}` : `${detail ?? requestStatusWords(r.status)} · ${stageName(r.n)} · ${firstOf(r.by)}`;
      } else if (t.id.startsWith("draft:")) {
        const d = core.drafts.find((x) => `draft:${x.id}` === t.id);
        // A rate to ask about or rework on this draft is already on the list.
        if (d && has(`rate:${d.id}`)) continue;
        if (d?.startedAt) since = d.startedAt;
        kind = "draft";
      } else if (t.id.startsWith("invite:")) {
        // A client's invitation is their own BD person's to chase.
        if (me.role === "bd" && t.projectId && advisorOf(t.projectId) !== person) continue;
        const p = t.projectId ? projectOf(t.projectId) : undefined;
        if (p?.invitedAt) since = p.invitedAt;
        kind = "invite";
      } else if (t.id.startsWith("pay:")) {
        kind = "payment";
        approval = true;
      } else if (t.id.startsWith("bill:")) {
        kind = "payment";
      } else if (t.id.startsWith("stage:")) {
        kind = "site";
      } else if (t.id.startsWith("ex:")) {
        kind = "exception";
      } else if (t.id.startsWith("rev:") || t.id.startsWith("sched:")) {
        kind = "approval";
      } else if (t.id.startsWith("task:")) {
        kind = "task";
      }
      push(item({ id: t.id, kind, what: t.title, detail, projectId: t.projectId, since, href: t.action?.href ?? t.href, action: t.action?.label, figure: t.figure, approval, overdue: t.overdue }));
    }
    // After the handover the site has nothing left to do on a house: none of its rows reach a site person.
    if (me.role === "site") return out.filter((x) => !x.projectId || projectOf(x.projectId)?.phase !== "handed-over");
    return out;
  }

  const attentionFor = (person: PersonId): AttentionItem[] => {
    const cached = attentionCache.get(person);
    if (cached) return cached;
    const items = sortAttention(buildAttention(person));
    attentionCache.set(person, items);
    return items;
  };

  const projectsOfPerson = (person: PersonId): ProjectView[] => {
    const me = personOf(person);
    if (!me) return [];
    if (me.role === "client") return live.filter((p) => isClientOf(p.id, person));
    // The projects the person holds (hierarchy.ts): every opened one for the head of a line,
    // accounts and the admin; for anyone else the ones given to them.
    return core.assignedProjects(me.role, person);
  };

  const projectsNeedingAttention = (person: PersonId): ProjectAttention[] => {
    const mine = attentionFor(person);
    return projectsOfPerson(person)
      .filter((p) => p.phase !== "handed-over")
      .map((p): ProjectAttention => {
        const reasons: ProjectAttention["reasons"] = [];
        let worst = 0;
        const plan = core.plan(p.id);
        const held = plan?.stages.find((s) => s.state === "held");
        if (held) {
          const days = waitedDaysOf(held.plannedStart);
          worst = Math.max(worst, days);
          reasons.push({ kind: "held", words: `Held for instalment ${held.milestone ?? ""}`.trim(), tone: "late" });
        }
        const late = plan?.tasks.filter((t) => t.late && t.state !== "done" && t.state !== "locked") ?? [];
        if (late.length > 0) {
          worst = Math.max(worst, ...late.map((t) => t.daysLate));
          reasons.push({ kind: "late", words: late.length === 1 ? "1 task late" : `${late.length} tasks late`, tone: "late" });
        }
        const drawingsLate = core.drawings.filter((d) => d.projectId === p.id && (d.overdue || d.correcting));
        if (drawingsLate.length > 0) {
          worst = Math.max(worst, ...drawingsLate.map((d) => d.daysLate));
          reasons.push({ kind: "late", words: drawingsLate.length === 1 ? "1 drawing late" : `${drawingsLate.length} drawings late`, tone: "late" });
        }
        const overdue = core.payments(p.id).filter((s) => s.overdueDays > 0);
        for (const s of overdue) {
          worst = Math.max(worst, s.overdueDays);
          reasons.push({ kind: "overdue", words: `${s.instalmentLabel} overdue`, tone: "late" });
        }
        const latest = latestAnswer(p.id);
        if (latest && latest.band === "detractor") reasons.push({ kind: "nps", words: `Scored ${latest.score}`, tone: "late" });
        const escalated = clientRequests.filter((r) => r.projectId === p.id && r.escalation?.open);
        if (escalated.length > 0) {
          worst = Math.max(worst, ...escalated.map((r) => waitedDaysOf(r.escalation?.at ?? clockToday())));
          reasons.push({ kind: "escalation", words: "Escalated", tone: "late" });
        }
        const urgent = mine.filter((x) => x.projectId === p.id && x.tier === "urgent");
        if (urgent.length > 0) {
          worst = Math.max(worst, ...urgent.map((x) => x.waitedDays));
          reasons.push({ kind: "waiting", words: urgent.length === 1 ? "1 urgent" : `${urgent.length} urgent`, tone: "late" });
        }
        const tier: WaitTier =
          held || overdue.length > 0 || urgent.length > 0 || worst >= WAIT_DAYS.urgent ? "urgent" : reasons.length > 0 ? "waiting" : "normal";
        return { projectId: p.id, project: p, reasons, tier, worstDays: worst };
      })
      .filter((x) => x.reasons.length > 0)
      .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.reasons.length - a.reasons.length || b.worstDays - a.worstDays);
  };

  // ---- Appraisals ----
  const appraisal = (person: PersonId, period: { from: string; to: string; label?: string } = seedRecords().appraisalPeriod): Appraisal => {
    const me = personOf(person);
    const inPeriod = (at: string) => datePart(at) >= period.from && datePart(at) <= period.to;
    const handled = approvalRecords(person).filter((r) => inPeriod(r.doneAt));
    const worst = handled.reduce<ApprovalRecord | null>((w, r) => (!w || r.delayDays > w.delayDays ? r : w), null);
    const now = attentionFor(person);
    const result: Appraisal = {
      personId: person,
      name: me?.name ?? person,
      role: me?.role ?? "bd",
      period,
      approvals: {
        handled: handled.length,
        avgDelayDays: average(handled.map((r) => r.delayDays)),
        worst,
        records: handled,
      },
      pending: {
        count: now.length,
        approvals: now.filter((x) => x.approval).length,
        urgent: now.filter((x) => x.tier === "urgent").length,
        oldestDays: now.reduce((max, x) => Math.max(max, x.waitedDays), 0),
      },
      overdueNow: now.filter((x) => x.tier === "urgent").length,
    };
    if (me?.role === "bd") {
      const mine = prospects.filter((p) => p.advisor === person);
      result.nps = npsForPerson(person);
      result.engagement = engagement(person);
      result.prospects = {
        registered: mine.filter((p) => inPeriod(p.registeredAt)).length,
        converted: mine.filter((p) => p.convertedAt && inPeriod(p.convertedAt)).length,
        dropped: mine.filter((p) => p.droppedAt && inPeriod(p.droppedAt)).length,
        active: mine.filter((p) => p.status === "active").length,
        followUpsDue: mine.filter((p) => p.followUpDue).length,
      };
    }
    if (me?.role === "architect") {
      const decided = clientRequests.filter((r) => r.decidedBy === person && r.decidedAt && inPeriod(r.decidedAt));
      result.requests = {
        decided: decided.length,
        avgTurnaroundDays: average(decided.map((r) => daysBetween(datePart(r.raisedAt), datePart(r.decidedAt ?? r.raisedAt)))),
        open: clientRequests.filter((r) => r.head === person && r.waitingOn === "head").length,
      };
      if (me.senior) {
        result.nps = npsForPerson(person);
        result.engagement = engagement(person);
      }
    }
    const row = seedRecords().performance.find((r) => r.person === person);
    if (row) result.tasks = { count: row.tasks, onTimePercent: row.onTimePercent, avgDays: row.avgDays };
    return result;
  };

  return {
    prospects,
    prospect: (id) => prospects.find((p) => p.id === id),
    prospectsFor: (person) => prospects.filter((p) => p.advisor === person),
    leadInbox,
    canAssignLead,
    canContactLead,
    findDuplicate,
    nextProspectId,
    advisorOf,
    feeRule,
    quoteFee: (type, hours) => quoteFee(chargedHours(type, hours, feeRule), feeRule),
    clientRequests,
    clientRequest: (id) => clientRequests.find((r) => r.id === id),
    requestsFor: (projectId) => openFirst(clientRequests.filter((r) => r.projectId === projectId)),
    requestsByStage: (projectId, viewer) => {
      const p = projectOf(projectId);
      const me = personOf(viewer);
      if (!p || !me) return [];
      return groupRequestsByStage({
        plan: core.plan(projectId),
        phase: p.phase,
        requests: clientRequests.filter((r) => r.projectId === projectId),
        viewer: { id: viewer, role: me.role },
        isClient: isClientOf(projectId, viewer),
      });
    },
    isClientOf,
    canRaiseRequest,
    requestStageNow,
    escalationsFor,
    feesFor: (projectId) => clientRequests.filter((r) => r.projectId === projectId && r.fee).map((r) => r.fee as FeeView),
    nextFeeInvoiceNo: nextFeeInvoiceNo(clientRequests),
    npsAnswers,
    npsForProject,
    npsForPerson,
    npsAsk,
    npsFirm,
    engagement,
    appraisal,
    attentionFor,
    projectsNeedingAttention,
    architectTeam,
    architectStrengths,
    suggestArchitects,
    thumbnail,
    headWaiting: (person) => {
      const head = core.isHeadArchitect(person);
      return {
        client: attentionFor(person).filter((x) => x.kind === "request"),
        engineer: head ? core.engineerRequests : [],
        team: head ? core.teamDrawingTasks : [],
      };
    },
  };
}
// ---- Messages on a client change (Today's change-msg rows) ----

type ChangeMessages = Pick<SiteChangeView, "messages" | "open">;

/** How long a message row stays once its change is done or closed, in days. */
const CHANGE_MESSAGE_AFTER_DAYS = 3;

/** Whether a message row still belongs on Today: the change is open, or it was written in the last few days. */
function changeMessageLive(c: ChangeMessages, at: string): boolean {
  return c.open || daysBetween(datePart(at), clockToday()) <= CHANGE_MESSAGE_AFTER_DAYS;
}

/** The site's latest message on a change with no architect's message after it, or null. */
function siteQuestionOf(c: ChangeMessages): SiteChangeView["messages"][number] | null {
  const i = c.messages.findLastIndex((m) => m.side === "site");
  if (i < 0) return null;
  return c.messages.slice(i + 1).some((m) => m.side === "architect") ? null : c.messages[i];
}

/** The latest architect's message after `person`'s own latest one, when they have written at all; else null. */
function architectAnswerFor(c: ChangeMessages, person: PersonId): SiteChangeView["messages"][number] | null {
  const mine = c.messages.findLastIndex((m) => m.by === person);
  if (mine < 0) return null;
  return c.messages.slice(mine + 1).findLast((m) => m.side === "architect") ?? null;
}
