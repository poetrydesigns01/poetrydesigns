/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  CHANGE_LINK_VIA_WORDS,
  SITE_CHANGE_KINDS,
  type ChangeCloseOutcome,
  type ChangeLinkVia,
  type SiteChangeEventKind,
} from "./change-data";
import { withGst } from "./demo-data";
import {
  isAccounts,
  isBusinessHead,
  isHeadArchitect,
  isProcurementLead,
  mayActOnSite,
  type ChatImage,
  type FirmEvent,
  type LogEntry,
  type Person,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { datePart, dayCount, daysBetween, formatShortDate, inr } from "./format";
import type { Tone } from "./portal";
import { CLIENT_CHANGES_HREF, PROJECT_HREF } from "./project-routes";
import { milestoneStage } from "./workflow-template";
import { today } from "./clock";
import { seedRecords } from "./seed";

// Client changes on site (Poetry, 12 Dec, D11 and D12): the client asks for a change at a
// construction stage (what, where, a photo); the stage is held; the architect reviews it (BD may
// talk her out of it), posts a summary and the revised cost; she approves or declines; for a cost,
// procurement or accounts record the payment link sent, she marks it paid, procurement confirms
// it and the hold clears; the architect uploads the revised drawings or specs and work resumes.
// It replaces the WhatsApp thread. Pure: worked out from the seed (change-data.ts) and the events
// recorded in this tab; today(), never the clock. deriveFirm puts the API on the Firm.
//
// The customer delay counter (D12): the days a change held its stage at the client's side, from
// the later of the request day and the day the stage opened, to the day the hold cleared (payment
// confirmed; approval when it costs nothing; withdrawn, closed or declined), or today while it is
// still held. A stage not open yet counts 0. Several changes on one stage count their days once.

// ---- Records ----

/**
 * with-architect: the architect reviews (BD may call the client). with-client: summary and cost
 * posted, the client decides. to-send-link: approved with a cost, the payment link to send.
 * to-pay: link sent, the client pays. to-confirm: the client marked it paid. to-revise: the hold
 * cleared, the architect uploads the revised drawing or spec. done: uploaded, work resumes.
 * withdrawn, no-change, declined: closed with no change. cancelled: approved, then cancelled while
 * the payment was awaited (she never paid, or changed her mind): closed with no change too.
 */
export type SiteChangeState =
  | "with-architect"
  | "with-client"
  | "to-send-link"
  | "to-pay"
  | "to-confirm"
  | "to-revise"
  | "done"
  | "withdrawn"
  | "no-change"
  | "declined"
  | "cancelled";

/** What a person may do on a change (maySiteChange). */
export type SiteChangeAction = "withdraw" | "close" | "cancel" | "cost" | "decide" | "link" | "pay" | "confirm" | "not-received" | "revise" | "message";

const OPEN_STATES = new Set<SiteChangeState>(["with-architect", "with-client", "to-send-link", "to-pay", "to-confirm", "to-revise"]);
const CLOSED_STATES = new Set<SiteChangeState>(["withdrawn", "no-change", "declined", "cancelled"]);

/**
 * Approved and the money not yet marked paid: where a change may be cancelled (the way out when
 * she never pays). Once she marks it paid, procurement confirms it or says it was not received,
 * which puts it back here; a payment she says she made is never closed away unchecked.
 */
const CANCELLABLE = new Set<SiteChangeState>(["to-send-link", "to-pay"]);

/** A change as the record has it, every step in order. */
export type SiteChangeRecord = {
  id: string;
  projectId: ProjectId;
  n: number;
  what: string;
  where: string;
  photo?: ChatImage;
  raisedAt: string;
  raisedBy: PersonId;
  state: SiteChangeState;
  summary?: string;
  /** Before GST; 0 when it costs nothing. */
  amount?: number;
  costedAt?: string;
  costedBy?: PersonId;
  decidedAt?: string;
  decidedBy?: PersonId;
  decisionNote?: string;
  link?: { via: ChangeLinkVia; note?: string; at: string; by: PersonId };
  paid?: { ref?: string; at: string; by: PersonId };
  confirmed?: { on: string; ref?: string; at: string; by: PersonId };
  /** The last time procurement did not find the money she marked paid: back to her to pay. */
  notReceived?: { note: string; ref?: string; at: string; by: PersonId };
  revised?: { files: string[]; note: string; drawingIds: string[]; at: string; by: PersonId };
  closed?: { outcome: ChangeCloseOutcome | "declined"; note?: string; at: string; by: PersonId };
  /** When the client's hold cleared: payment confirmed, approval with no cost, or closed. */
  clearedAt?: string;
  messages: { id: string; text: string; at: string; by: PersonId }[];
  /** When each staff person last read its messages (site-change.read). */
  reads: { by: PersonId; at: string }[];
};

type ChangeEvent = Extract<FirmEvent, { kind: SiteChangeEventKind }>;

function isChangeEvent(e: { kind: string }): e is ChangeEvent {
  return SITE_CHANGE_KINDS.has(e.kind);
}

/** Every change, the seed's and this tab's, each step applied in order. A step out of order is ignored. */
export function siteChangeRecords(events: FirmEvent[]): SiteChangeRecord[] {
  const out: SiteChangeRecord[] = [];
  const all = [...(seedRecords().siteChangeEvents as unknown as FirmEvent[]), ...events];
  for (const e of all) {
    if (!isChangeEvent(e)) continue;
    if (e.kind === "site-change.raised") {
      if (out.some((c) => c.id === e.changeId)) continue;
      out.push({ id: e.changeId, projectId: e.projectId, n: e.n, what: e.what, where: e.where, photo: e.photo, raisedAt: e.at, raisedBy: e.by, state: "with-architect", messages: [], reads: [] });
      continue;
    }
    const c = out.find((x) => x.id === e.changeId && x.projectId === e.projectId);
    if (!c) continue;
    switch (e.kind) {
      case "site-change.closed":
        // Withdrawn or closed while it is being worked out; cancelled once approved, while the money is awaited.
        if (e.outcome === "cancelled" ? !CANCELLABLE.has(c.state) : c.state !== "with-architect" && c.state !== "with-client") break;
        c.state = e.outcome;
        c.closed = { outcome: e.outcome, note: e.note, at: e.at, by: e.by };
        c.clearedAt = e.at;
        break;
      case "site-change.costed":
        if (c.state !== "with-architect" && c.state !== "with-client") break;
        c.summary = e.summary;
        c.amount = e.amount;
        c.costedAt = e.at;
        c.costedBy = e.by;
        c.state = "with-client";
        break;
      case "site-change.decided":
        if (c.state !== "with-client") break;
        c.decidedAt = e.at;
        c.decidedBy = e.by;
        c.decisionNote = e.note;
        if (e.decision === "declined") {
          c.state = "declined";
          c.closed = { outcome: "declined", note: e.note, at: e.at, by: e.by };
          c.clearedAt = e.at;
        } else if ((c.amount ?? 0) > 0) c.state = "to-send-link";
        else {
          // Nothing to pay: the hold clears on her approval.
          c.state = "to-revise";
          c.clearedAt = e.at;
        }
        break;
      case "site-change.link-sent":
        if (c.state !== "to-send-link" && c.state !== "to-pay") break;
        c.link = { via: e.via, note: e.note, at: e.at, by: e.by };
        c.state = "to-pay";
        break;
      case "site-change.paid":
        if (c.state !== "to-pay") break;
        c.paid = { ref: e.ref, at: e.at, by: e.by };
        c.state = "to-confirm";
        break;
      case "site-change.payment-not-received":
        if (c.state !== "to-confirm") break;
        c.notReceived = { note: e.note, ref: c.paid?.ref, at: e.at, by: e.by };
        c.paid = undefined;
        c.state = "to-pay";
        break;
      case "site-change.payment-confirmed":
        if (c.state !== "to-pay" && c.state !== "to-confirm") break;
        c.confirmed = { on: e.on, ref: e.ref, at: e.at, by: e.by };
        c.state = "to-revise";
        c.clearedAt = e.at;
        break;
      case "site-change.revised":
        if (c.state !== "to-revise") break;
        c.revised = { files: [...e.files], note: e.note, drawingIds: [...(e.drawingIds ?? [])], at: e.at, by: e.by };
        c.state = "done";
        break;
      case "site-change.message":
        if (c.messages.some((m) => m.id === e.messageId)) break;
        c.messages.push({ id: e.messageId, text: e.text, at: e.at, by: e.by });
        break;
      case "site-change.read": {
        const mine = c.reads.find((r) => r.by === e.by);
        if (mine) mine.at = e.at > mine.at ? e.at : mine.at;
        else c.reads.push({ by: e.by, at: e.at });
        break;
      }
    }
  }
  return out;
}

/** Approved with a cost and not cancelled since: its cost joins the house's Net cost. */
export function countsInNetCost(c: Pick<SiteChangeRecord, "decidedAt" | "state" | "amount">): boolean {
  return !!c.decidedAt && c.state !== "declined" && c.state !== "cancelled" && (c.amount ?? 0) > 0;
}

/** Open: raised and not yet done or closed (the site's item is red). */
export function isOpenChange(state: SiteChangeState): boolean {
  return OPEN_STATES.has(state);
}

/**
 * One change's hold as a stage reads it. raisedOn to clearedOn is the client's side; clearedOn to
 * revisedOn (or today, while toRevise) is the wait for the architect's revised drawing.
 */
export type ChangeHold = { id: string; raisedOn: string; clearedOn: string | null; open: boolean; toRevise: boolean; revisedOn: string | null };

/** Each change's hold on its stage, for the stage board (site-stages.ts). */
export function changeHoldsOf(records: SiteChangeRecord[], projectId: ProjectId, n: number): ChangeHold[] {
  return records
    .filter((c) => c.projectId === projectId && c.n === n)
    .map((c) => ({
      id: c.id,
      raisedOn: datePart(c.raisedAt),
      clearedOn: c.clearedAt ? datePart(c.clearedAt) : null,
      open: isOpenChange(c.state),
      toRevise: c.state === "to-revise",
      revisedOn: c.revised ? datePart(c.revised.at) : null,
    }));
}

/**
 * The customer delay days of a stage's changes: from the later of each request day and the
 * day the stage opened, to its hold clearing (or today), the days counted once where they
 * overlap. 0 while the stage is not open (`startedOn` null).
 */
export function customerDaysOf(holds: Pick<ChangeHold, "raisedOn" | "clearedOn">[], startedOn: string | null, on: string = today()): number {
  if (!startedOn) return 0;
  const spans = holds
    .map((h) => {
      const from = h.raisedOn > startedOn ? h.raisedOn : startedOn;
      const to = h.clearedOn ?? on;
      return [from, to] as const;
    })
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0].localeCompare(b[0]));
  let days = 0;
  let end: string | null = null;
  for (const [from, to] of spans) {
    if (end === null || from >= end) {
      days += daysBetween(from, to);
      end = to;
    } else if (to > end) {
      days += daysBetween(end, to);
      end = to;
    }
  }
  return days;
}

// ---- Views ----

/** done: the step happened. current: it is the next one. to-come: later. skipped: never (no cost, or closed). */
type StepState = "done" | "current" | "to-come" | "skipped";

export type SiteChangeStep = {
  key: "raised" | "costed" | "decided" | "link" | "paid" | "confirmed" | "revised";
  words: string;
  state: StepState;
  at?: string;
  by?: PersonId;
  byName?: string;
};

/** The site's steps, with no money in them: asked, reviewed, decided, hold cleared, revised. */
export type SiteChangeSiteStep = {
  key: "raised" | "reviewed" | "decided" | "cleared" | "revised";
  words: string;
  state: StepState;
  at?: string;
};

export type SiteChangeMessage = {
  id: string;
  text: string;
  at: string;
  by: PersonId;
  byName: string;
  first: string;
  /** The site (the Project Manager and site engineers), the architects, or the office (BD, admin). */
  side: "site" | "architect" | "office";
};

export type SiteChangeView = {
  id: string;
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** The construction stage it holds, 1 to 10. */
  n: number;
  /** "m4". */
  key: string;
  /** "Stage 4". */
  stageName: string;
  /** "First floor block work". */
  work: string;
  what: string;
  where: string;
  photo?: ChatImage;
  raisedAt: string;
  raisedBy: PersonId;
  /** "Sunil Bhat": the person, or the house's first client when she is not a person here. */
  raisedByName: string;
  raisedByFirst: string;
  state: SiteChangeState;
  /** Raised and not done or closed: the site's item is red. */
  open: boolean;
  /** Withdrawn, closed with no change, or declined. */
  closed: boolean;
  done: boolean;
  /** The client's words, money included (she sees her own): "With Lakshmi for review", "Your decision · ₹53,100 with GST". */
  clientWords: string;
  /** The staff's words, never money: "Lakshmi to review", "With Sunil to approve", "Send the payment link". */
  staffWords: string;
  /** The site's words, never money: "Client change · with the architect", "Revised drawing ready · work resumes". */
  siteWords: string;
  tone: Tone;
  /** Who it waits on now. */
  waitingOn: "architect" | "client" | "procurement" | null;
  waitingOnName: string;
  steps: SiteChangeStep[];
  siteSteps: SiteChangeSiteStep[];
  summary?: string;
  /** Before GST; null until costed. Money: show only where canSeeMoney (and to the client). */
  amount: number | null;
  gst: number | null;
  total: number | null;
  /** "₹45,000 + GST ₹8,100 = ₹53,100"; "" until costed, "No extra cost" at 0. Money. */
  amountWords: string;
  costedAt?: string;
  costedBy?: PersonId;
  decidedAt?: string;
  decisionNote?: string;
  link?: { via: ChangeLinkVia; viaWords: string; note?: string; at: string; by: PersonId; byName: string };
  paid?: { ref?: string; at: string };
  confirmed?: { on: string; ref?: string; at: string; by: PersonId; byName: string };
  /** The last time procurement did not find the money she marked paid (her reference then, and why). */
  notReceived?: { note: string; ref?: string; at: string; by: PersonId; byName: string };
  revised?: { files: string[]; note: string; drawingIds: string[]; at: string; by: PersonId; byName: string };
  closedInfo?: { outcome: ChangeCloseOutcome | "declined"; note?: string; at: string; by: PersonId; byName: string; words: string };
  /** Staff messages, oldest first; never shown to the client (clientSiteChanges leaves them out). */
  messages: SiteChangeMessage[];
  /** When each staff person last read the messages; staff only (clientSiteChanges leaves them out). */
  reads: { by: PersonId; at: string }[];
  /** Customer delay days of this change: from the later of the request and the stage's opening to the hold clearing, or today. */
  holdDays: number;
  /** customer: held at the client's side. architect: the hold cleared, the revised drawing is awaited. null: done or closed. */
  holdBy: "customer" | "architect" | null;
  /** Held at the client's side on a stage that is open now: the hold is running. A stage still to come is held only once it opens. */
  holdRunning: boolean;
  /** "On hold · 3 days at the client's request", "Waiting for the revised drawing", "Holds stage 7 when it opens", "Work resumes"; "" when closed. */
  holdWords: string;
  /** The client's own line: "On hold 3 days at your request"; "" once the hold cleared. */
  clientHoldWords: string;
  clearedAt?: string;
  /** red while open, green once done or closed. */
  engineerTone: "late" | "done";
  /** The Project Head, who owns it. */
  owner: PersonId;
  ownerName: string;
  ownerFirst: string;
  /** The staff change page anchor. */
  href: string;
  /** The client's own page. */
  clientHref: string;
};

/**
 * An approved change with a cost, as money (14 Dec): it is paid by its own link, apart from the
 * instalments, so it is its own line wherever money is counted. It adds to the house's total as
 * soon as the client approves it, and to what is paid and received once procurement confirms
 * the money. A change cancelled after approval leaves the list.
 */
export type ChangePaymentView = {
  id: string;
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** The construction stage the change holds. */
  n: number;
  what: string;
  /** Before GST, its GST and with GST. */
  amount: number;
  gst: number;
  total: number;
  /** to-pay: approved, the money not marked paid yet. to-confirm: the client marked it paid. paid: procurement confirmed it. */
  state: "to-pay" | "to-confirm" | "paid";
  /** The client's words: "To pay", "Paid, waiting for confirmation", "Paid · 13 Dec". */
  clientWords: string;
  /** The staff's words: "With Meera to pay", "Client says paid, to confirm", "Received 13 Dec". */
  staffWords: string;
  tone: Tone;
  approvedAt: string;
  /** When the client marked it paid, and her reference. */
  markedPaidAt?: string;
  /** The day the money came in (as procurement confirmed it), and when it was confirmed. */
  receivedOn?: string;
  confirmedAt?: string;
  reference?: string;
  /** With GST and before GST: the whole of it once confirmed, else 0. */
  received: number;
  receivedBeforeGst: number;
  /** With GST: what is still to come for it. */
  outstanding: number;
  /** The staff change page, and the client's own. */
  href: string;
  clientHref: string;
};

/** The customer delay of a house, or of one stage of it. */
export type CustomerDelay = {
  days: number;
  /** "Customer delay · 3 days", "No customer delay". */
  words: string;
  /** For the client: "On hold 3 days at your request", or "". */
  clientWords: string;
  /** A change holds it now. */
  held: boolean;
  /** Each stage with days, in order. */
  stages: { n: number; days: number }[];
};

/** Why a change writer refused. */
export type SiteChangeProblem =
  | "not-allowed"
  | "not-found"
  | "state"
  | "stage"
  | "what"
  | "where"
  | "photo"
  | "summary"
  | "amount"
  | "note"
  | "via"
  | "date"
  | "files"
  | "text"
  | "full";

export const SITE_CHANGE_PROBLEM_WORDS: Record<SiteChangeProblem, string> = {
  "not-allowed": "This is not yours to do",
  "not-found": "This change is not here",
  state: "Someone else has moved this change on since you opened it. Open it again to see where it stands",
  stage: "Choose a stage still to be built",
  what: "Say what you want changed",
  where: "Say where in the house",
  photo: "Could not use that photo",
  summary: "Write a short summary of the change",
  amount: "Give the cost in whole rupees, 0 when it costs nothing",
  note: "Add a short note",
  via: "Choose how the link went",
  date: "Choose the day the money came in",
  files: "Add the revised drawing or spec",
  text: "Write a message",
  full: "No room left on this device",
};

/** The longest what, where, summary, note and message, in characters. */
export const SITE_CHANGE_LIMITS = { what: 200, where: 120, summary: 600, note: 400, text: 600 };

export type SiteChangeApi = {
  /** Every change, or a house's: open first, then newest first. */
  siteChanges: (projectId?: ProjectId) => SiteChangeView[];
  siteChange: (id: string) => SiteChangeView | undefined;
  /** A stage's changes, open first. */
  siteChangesForStage: (projectId: ProjectId, n: number) => SiteChangeView[];
  /** The customer delay of a house, or of one stage. */
  customerDelay: (projectId: ProjectId, n?: number) => CustomerDelay;
  /** The client's view of her house's changes: no staff messages. */
  clientSiteChanges: (projectId: ProjectId) => SiteChangeView[];
  /** Before GST: every change on a house the client approved with a cost (part of the Net cost). */
  approvedChangeCost: (projectId: ProjectId) => number;
  /** Every approved change with a cost, as money, for a house or for all: the oldest approval first. */
  changePayments: (projectId?: ProjectId) => ChangePaymentView[];
  /** May `by` do `action` on a change now (the rule alone; the writers also check the tab). */
  siteChangeRight: (id: string, action: SiteChangeAction, by: PersonId) => boolean;
  /** Is `by` someone who does `action` on this change at all (whatever its step): false means "not-allowed", true with siteChangeRight false means "state". */
  siteChangeActor: (id: string, action: SiteChangeAction, by: PersonId) => boolean;
  /** May `by` raise a change on this stage: the house's client, a construction stage not complete, a house being built. */
  canRaiseSiteChange: (projectId: ProjectId, n: number, by: PersonId) => boolean;
  /** The id the next change and message take. */
  nextSiteChangeId: string;
  nextChangeMessageId: string;
};

type HouseLike = {
  id: ProjectId;
  name: string;
  code: string;
  phase: string;
  clients: string[];
  team: { poc: PersonId; head: PersonId; architects: PersonId[]; engineers: PersonId[]; procurement: PersonId[] };
};

type StageLike = { n: number; state: "locked" | "open" | "complete"; startedOn: string | null; work: string };

type SiteChangesInput = {
  events: FirmEvent[];
  records: SiteChangeRecord[];
  projects: HouseLike[];
  people: Person[];
  stageOf: (projectId: ProjectId, n: number) => StageLike | null;
  isClientOf: (projectId: ProjectId, person: PersonId) => boolean;
  projectManagerOf: (projectId: ProjectId) => PersonId | null;
};

const capital = (text: string) => (text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : text);

export function deriveSiteChanges(input: SiteChangesInput): SiteChangeApi {
  const { records, projects, people, events } = input;
  // The tab's day as this state tells it, kept for the reads worked out later (customerDelay).
  const on = today();
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const procurementLeadFirst = () => {
    const lead = people.find((p) => p.active && isProcurementLead(p.id));
    return lead?.first ?? "procurement";
  };

  // ---- Who may do what ----
  const architectOn = (projectId: ProjectId, by: PersonId) => {
    const p = projectOf(projectId);
    const me = personOf(by);
    return !!p && !!me && me.active && me.role === "architect" && (p.team.head === by || p.team.architects.includes(by) || isHeadArchitect(by));
  };
  const isAdmin = (by: PersonId) => personOf(by)?.role === "admin" && !!personOf(by)?.active;
  const bdOn = (projectId: ProjectId, by: PersonId) => {
    const me = personOf(by);
    return !!me && me.active && me.role === "bd" && (projectOf(projectId)?.team.poc === by || isBusinessHead(by));
  };
  const moneyOn = (projectId: ProjectId, by: PersonId) => {
    const me = personOf(by);
    if (!me || !me.active || me.role !== "finance") return false;
    return isAccounts(me) || isProcurementLead(by) || !!projectOf(projectId)?.team.procurement.includes(by);
  };
  const siteOn = (projectId: ProjectId, by: PersonId) =>
    mayActOnSite(projectOf(projectId), personOf(by), (id) => !!personOf(id)?.active) || input.projectManagerOf(projectId) === by;
  /** Who may do it, whatever the step. */
  const who = (c: SiteChangeRecord, action: SiteChangeAction, by: PersonId): boolean => {
    const client = input.isClientOf(c.projectId, by) && personOf(by)?.role === "client";
    switch (action) {
      case "withdraw":
      case "decide":
      case "pay":
        return client;
      case "close":
        return architectOn(c.projectId, by) || bdOn(c.projectId, by) || isAdmin(by);
      case "cancel":
        // After she approved: the admin, the Business Head or the house's Project Head.
        return isAdmin(by) || (isBusinessHead(by) && !!personOf(by)?.active) || (projectOf(c.projectId)?.team.head === by && !!personOf(by)?.active);
      case "cost":
      case "revise":
        return architectOn(c.projectId, by) || isAdmin(by);
      case "link":
      case "confirm":
      case "not-received":
        return moneyOn(c.projectId, by) || isAdmin(by);
      case "message":
        return personOf(by)?.role !== "client" && (siteOn(c.projectId, by) || architectOn(c.projectId, by) || bdOn(c.projectId, by) || isAdmin(by));
    }
  };
  /** Whether the change is at a step where the action fits. */
  const when = (c: SiteChangeRecord, action: SiteChangeAction): boolean => {
    switch (action) {
      case "withdraw":
      case "close":
      case "cost":
        return c.state === "with-architect" || c.state === "with-client";
      case "decide":
        return c.state === "with-client";
      case "cancel":
        return CANCELLABLE.has(c.state);
      case "link":
        return c.state === "to-send-link" || c.state === "to-pay";
      case "pay":
        return c.state === "to-pay";
      case "not-received":
        return c.state === "to-confirm";
      case "confirm":
        return c.state === "to-pay" || c.state === "to-confirm";
      case "revise":
        return c.state === "to-revise";
      case "message":
        return true;
    }
  };
  const right = (c: SiteChangeRecord, action: SiteChangeAction, by: PersonId): boolean => who(c, action, by) && when(c, action);

  // ---- Views ----
  const clientNameOf = (c: SiteChangeRecord) => {
    const who = personOf(c.raisedBy);
    const name = who?.name ?? projectOf(c.projectId)?.clients[0] ?? "The client";
    return { name, first: who?.first ?? name.split(/\s+/)[0] ?? name };
  };
  const sideOf = (id: PersonId): SiteChangeMessage["side"] => {
    const role = personOf(id)?.role;
    return role === "site" ? "site" : role === "architect" ? "architect" : "office";
  };
  const viewOf = (c: SiteChangeRecord): SiteChangeView => {
    const p = projectOf(c.projectId);
    const stage = input.stageOf(c.projectId, c.n);
    const work = stage?.work || milestoneStage(c.n)?.short || "";
    const client = clientNameOf(c);
    const owner = p?.team.head ?? "";
    const ownerFirst = firstOf(owner);
    const open = isOpenChange(c.state);
    const closed = CLOSED_STATES.has(c.state);
    const money = c.amount !== undefined ? withGst(c.amount) : null;
    const amountWords = !money ? "" : money.amount === 0 ? "No extra cost" : `${inr(money.amount)} + GST ${inr(money.gst)} = ${inr(money.total)}`;
    // The customer's days: while held, and kept once the hold cleared.
    const holdDays = customerDaysOf([{ raisedOn: datePart(c.raisedAt), clearedOn: c.clearedAt ? datePart(c.clearedAt) : null }], stage?.startedOn ?? null, on);
    const customerHeld = open && c.state !== "to-revise";
    const holdBy: SiteChangeView["holdBy"] = customerHeld ? "customer" : c.state === "to-revise" ? "architect" : null;
    const stageOpen = !!stage?.startedOn && stage.state !== "complete";
    const heldFor = holdDays > 0 ? dayCount(holdDays) : "since today";
    const holdWords = customerHeld
      ? stageOpen
        ? `On hold · ${heldFor} at the client's request`
        : `Holds stage ${c.n} when it opens`
      : c.state === "to-revise"
        ? "Waiting for the revised drawing"
        : c.state === "done"
          ? "Work resumes"
          : "";
    const clientHoldWords = customerHeld && stageOpen ? `On hold ${heldFor} at your request` : "";
    const totalWords = money ? (money.amount === 0 ? "no extra cost" : `${inr(money.total)} with GST`) : "";
    const words: Record<SiteChangeState, { client: string; staff: string; site: string; tone: Tone }> = {
      "with-architect": { client: `With ${ownerFirst} for review`, staff: `${ownerFirst} to review`, site: "Client change · with the architect", tone: "waiting" },
      "with-client": { client: `Your decision · ${totalWords}`, staff: `With ${client.first} to approve`, site: "Client change · with the client", tone: "waiting" },
      "to-send-link": { client: "Approved · payment link coming", staff: "Send the payment link", site: "Client change · approved", tone: "progress" },
      "to-pay": c.notReceived
        ? { client: `Payment not received · pay ${totalWords}`, staff: `With ${client.first} to pay again`, site: "Client change · approved", tone: "waiting" }
        : { client: `Payment link sent · pay ${totalWords}`, staff: `With ${client.first} to pay`, site: "Client change · approved", tone: "waiting" },
      "to-confirm": { client: "Marked paid · Poetry is checking", staff: "Confirm the payment", site: "Client change · approved", tone: "progress" },
      "to-revise": { client: "Going ahead · revised drawing coming", staff: `${ownerFirst} to upload the revised drawing`, site: "Waiting for the revised drawing", tone: "progress" },
      done: { client: "Done · work goes on", staff: "Revised drawing uploaded", site: "Revised drawing ready · work resumes", tone: "done" },
      withdrawn: { client: "You withdrew it", staff: `Withdrawn by ${client.first}`, site: "Client change withdrawn · work goes on", tone: "done" },
      "no-change": { client: "Closed, no change", staff: "Closed, no change", site: "No change · work goes on", tone: "done" },
      declined: { client: "You declined the cost", staff: `Declined by ${client.first}`, site: "No change · work goes on", tone: "done" },
      cancelled: { client: "Cancelled, no change", staff: "Cancelled, no change", site: "No change · work goes on", tone: "done" },
    };
    const w = words[c.state];
    const waitingOn: SiteChangeView["waitingOn"] =
      c.state === "with-architect" || c.state === "to-revise"
        ? "architect"
        : c.state === "with-client" || c.state === "to-pay"
          ? "client"
          : c.state === "to-send-link" || c.state === "to-confirm"
            ? "procurement"
            : null;
    const waitingOnName = waitingOn === "architect" ? ownerFirst : waitingOn === "client" ? client.first : waitingOn === "procurement" ? procurementLeadFirst() : "";
    // The steps, in order: what happened, what is next, what will not happen.
    const free = c.amount === 0;
    const declinedOrClosed = closed;
    const stepList: { key: SiteChangeStep["key"]; words: string; at?: string; by?: PersonId; skip: boolean }[] = [
      { key: "raised", words: `Asked by ${client.first}`, at: c.raisedAt, by: c.raisedBy, skip: false },
      { key: "costed", words: `Summary and cost from ${c.costedBy ? firstOf(c.costedBy) : ownerFirst}`, at: c.costedAt, by: c.costedBy, skip: closed && !c.costedAt },
      {
        key: "decided",
        words: !c.decidedAt ? `${client.first} to decide` : c.state === "declined" ? `Declined by ${client.first}` : `Approved by ${client.first}`,
        at: c.decidedAt,
        by: c.decidedBy,
        skip: declinedOrClosed && !c.decidedAt,
      },
      { key: "link", words: "Payment link sent", at: c.link?.at, by: c.link?.by, skip: free || declinedOrClosed },
      { key: "paid", words: "Marked paid", at: c.paid?.at, by: c.paid?.by, skip: free || declinedOrClosed || (!!c.confirmed && !c.paid) },
      { key: "confirmed", words: "Payment confirmed", at: c.confirmed?.at, by: c.confirmed?.by, skip: free || declinedOrClosed },
      { key: "revised", words: "Revised drawing uploaded", at: c.revised?.at, by: c.revised?.by, skip: declinedOrClosed },
    ];
    let currentMarked = false;
    const steps: SiteChangeStep[] = stepList.map((s) => {
      const state: StepState = s.at ? "done" : s.skip ? "skipped" : !currentMarked && open ? "current" : "to-come";
      if (state === "current") currentMarked = true;
      return { key: s.key, words: s.words, state, at: s.at, by: s.by, byName: s.by ? (personOf(s.by)?.name ?? client.name) : undefined };
    });
    const siteList: { key: SiteChangeSiteStep["key"]; words: string; at?: string; skip: boolean }[] = [
      { key: "raised", words: "Client asked", at: c.raisedAt, skip: false },
      { key: "reviewed", words: "Architect reviewed", at: c.costedAt, skip: closed && !c.costedAt },
      { key: "decided", words: !c.decidedAt ? "Client to decide" : c.state === "declined" ? "Client declined" : "Client decided", at: c.decidedAt, skip: closed && !c.decidedAt },
      { key: "cleared", words: "Hold cleared", at: c.clearedAt, skip: false },
      { key: "revised", words: "Revised drawing ready", at: c.revised?.at, skip: closed },
    ];
    let siteCurrent = false;
    const siteSteps: SiteChangeSiteStep[] = siteList.map((s) => {
      const state: StepState = s.at ? "done" : s.skip ? "skipped" : !siteCurrent && open ? "current" : "to-come";
      if (state === "current") siteCurrent = true;
      return { key: s.key, words: s.words, state, at: s.at };
    });
    return {
      id: c.id,
      projectId: c.projectId,
      projectName: p?.name ?? c.projectId,
      projectCode: p?.code ?? "",
      n: c.n,
      key: `m${c.n}`,
      stageName: `Stage ${c.n}`,
      work,
      what: c.what,
      where: c.where,
      photo: c.photo,
      raisedAt: c.raisedAt,
      raisedBy: c.raisedBy,
      raisedByName: client.name,
      raisedByFirst: client.first,
      state: c.state,
      open,
      closed,
      done: c.state === "done",
      clientWords: w.client,
      staffWords: w.staff,
      siteWords: w.site,
      tone: w.tone,
      waitingOn,
      waitingOnName,
      steps,
      siteSteps,
      summary: c.summary,
      amount: money?.amount ?? null,
      gst: money?.gst ?? null,
      total: money?.total ?? null,
      amountWords,
      costedAt: c.costedAt,
      costedBy: c.costedBy,
      decidedAt: c.decidedAt,
      decisionNote: c.decisionNote,
      link: c.link ? { ...c.link, viaWords: CHANGE_LINK_VIA_WORDS[c.link.via], byName: nameOf(c.link.by) } : undefined,
      paid: c.paid ? { ref: c.paid.ref, at: c.paid.at } : undefined,
      confirmed: c.confirmed ? { ...c.confirmed, byName: nameOf(c.confirmed.by) } : undefined,
      notReceived: c.notReceived ? { ...c.notReceived, byName: nameOf(c.notReceived.by) } : undefined,
      revised: c.revised ? { ...c.revised, byName: nameOf(c.revised.by) } : undefined,
      closedInfo: c.closed
        ? {
            ...c.closed,
            byName: personOf(c.closed.by)?.name ?? client.name,
            words:
              c.closed.outcome === "withdrawn"
                ? `Withdrawn by ${client.first}, ${formatShortDate(datePart(c.closed.at))}`
                : c.closed.outcome === "declined"
                  ? `Declined by ${client.first}, ${formatShortDate(datePart(c.closed.at))}`
                  : c.closed.outcome === "cancelled"
                    ? `Cancelled after approval by ${firstOf(c.closed.by)}, ${formatShortDate(datePart(c.closed.at))}`
                    : `Closed, no change, by ${firstOf(c.closed.by)}, ${formatShortDate(datePart(c.closed.at))}`,
          }
        : undefined,
      messages: c.messages.map((m) => ({ ...m, byName: nameOf(m.by), first: firstOf(m.by), side: sideOf(m.by) })),
      reads: c.reads.map((r) => ({ ...r })),
      holdDays,
      holdBy,
      holdRunning: customerHeld && stageOpen,
      holdWords,
      clientHoldWords,
      clearedAt: c.clearedAt,
      engineerTone: open ? "late" : "done",
      owner,
      ownerName: nameOf(owner),
      ownerFirst,
      href: PROJECT_HREF.change(c.projectId, c.id),
      clientHref: CLIENT_CHANGES_HREF.change(c.id),
    };
  };
  const views = records.map(viewOf);
  const order = (a: SiteChangeView, b: SiteChangeView) => Number(b.open) - Number(a.open) || b.raisedAt.localeCompare(a.raisedAt);
  const sorted = [...views].sort(order);

  const customerDelay = (projectId: ProjectId, n?: number): CustomerDelay => {
    const stageNos = n !== undefined ? [n] : [...new Set(records.filter((c) => c.projectId === projectId).map((c) => c.n))].sort((a, b) => a - b);
    const stages = stageNos.map((no) => ({
      n: no,
      days: customerDaysOf(changeHoldsOf(records, projectId, no), input.stageOf(projectId, no)?.startedOn ?? null, on),
    }));
    const days = stages.reduce((sum, s) => sum + s.days, 0);
    // Held now: a change at the client's side on a stage that is open. A change on a stage not
    // open yet holds nothing until it opens ("Holds stage 7 when it opens").
    const stageOpen = (no: number) => {
      const s = input.stageOf(projectId, no);
      return !!s?.startedOn && s.state !== "complete";
    };
    const held = views.some((v) => v.projectId === projectId && (n === undefined || v.n === n) && v.holdBy === "customer" && stageOpen(v.n));
    return {
      days,
      words: days > 0 ? `Client delay · ${dayCount(days)}` : "No client delay",
      clientWords: held && days > 0 ? `On hold ${dayCount(days)} at your request` : "",
      held,
      stages: stages.filter((s) => s.days > 0),
    };
  };

  // ---- The money of an approved change ----
  const paymentOf = (c: SiteChangeRecord): ChangePaymentView => {
    const p = projectOf(c.projectId);
    const money = withGst(c.amount ?? 0);
    const client = clientNameOf(c);
    const state: ChangePaymentView["state"] = c.confirmed ? "paid" : c.state === "to-confirm" ? "to-confirm" : "to-pay";
    const receivedOn = c.confirmed ? c.confirmed.on || datePart(c.confirmed.at) : undefined;
    return {
      id: c.id,
      projectId: c.projectId,
      projectName: p?.name ?? c.projectId,
      projectCode: p?.code ?? "",
      n: c.n,
      what: c.what,
      amount: money.amount,
      gst: money.gst,
      total: money.total,
      state,
      clientWords: state === "paid" ? `Paid · ${formatShortDate(receivedOn ?? on)}` : state === "to-confirm" ? "Paid, waiting for confirmation" : "To pay",
      staffWords:
        state === "paid" ? `Received ${formatShortDate(receivedOn ?? on)}` : state === "to-confirm" ? "Client says paid, to confirm" : `With ${client.first} to pay`,
      tone: state === "paid" ? "done" : state === "to-confirm" ? "progress" : "waiting",
      approvedAt: c.decidedAt ?? c.raisedAt,
      markedPaidAt: c.paid?.at,
      receivedOn,
      confirmedAt: c.confirmed?.at,
      reference: c.confirmed?.ref ?? c.paid?.ref,
      received: state === "paid" ? money.total : 0,
      receivedBeforeGst: state === "paid" ? money.amount : 0,
      outstanding: state === "paid" ? 0 : money.total,
      href: PROJECT_HREF.change(c.projectId, c.id),
      clientHref: CLIENT_CHANGES_HREF.change(c.id),
    };
  };
  const payments = records
    .filter(countsInNetCost)
    .map(paymentOf)
    .sort((a, b) => a.approvedAt.localeCompare(b.approvedAt) || a.id.localeCompare(b.id));

  const canRaiseSiteChange = (projectId: ProjectId, n: number, by: PersonId) => {
    const p = projectOf(projectId);
    const stage = input.stageOf(projectId, n);
    return (
      !!p &&
      p.phase === "building" &&
      personOf(by)?.role === "client" &&
      input.isClientOf(projectId, by) &&
      Number.isInteger(n) &&
      n >= 1 &&
      n <= 10 &&
      !!stage &&
      stage.state !== "complete"
    );
  };

  return {
    siteChanges: (projectId) => (projectId ? sorted.filter((v) => v.projectId === projectId) : sorted),
    siteChange: (id) => views.find((v) => v.id === id),
    siteChangesForStage: (projectId, n) => sorted.filter((v) => v.projectId === projectId && v.n === n),
    customerDelay,
    clientSiteChanges: (projectId) => sorted.filter((v) => v.projectId === projectId).map((v) => ({ ...v, messages: [], reads: [] })),
    approvedChangeCost: (projectId) =>
      records
        .filter((c) => c.projectId === projectId && countsInNetCost(c))
        .reduce((sum, c) => sum + (c.amount ?? 0), 0),
    changePayments: (projectId) => (projectId ? payments.filter((c) => c.projectId === projectId) : payments),
    siteChangeRight: (id, action, by) => {
      const c = records.find((x) => x.id === id);
      return !!c && right(c, action, by);
    },
    siteChangeActor: (id, action, by) => {
      const c = records.find((x) => x.id === id);
      return !!c && who(c, action, by);
    },
    canRaiseSiteChange,
    nextSiteChangeId: `sc-e${events.length + 1}`,
    nextChangeMessageId: `scm-e${events.length + 1}`,
  };
}

// ---- The record's words ----

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

/** The record log's line for a change event, or null for another kind. Money words are the record's (the log is for the office). */
export function siteChangeLogWords(event: FirmEvent, events: FirmEvent[], projectName: (id: ProjectId) => string): Words | null {
  if (!isChangeEvent(event)) return null;
  const raised = [...(seedRecords().siteChangeEvents as unknown as FirmEvent[]), ...events].find(
    (e): e is Extract<FirmEvent, { kind: "site-change.raised" }> => e.kind === "site-change.raised" && e.changeId === event.changeId,
  );
  const what = raised ? `"${raised.what}"` : "a client change";
  const on = projectName(event.projectId);
  switch (event.kind) {
    case "site-change.raised":
      return { projectId: event.projectId, action: `Asked for a change at stage ${event.n} of ${on}: ${capital(event.what)}.`, detail: event.where };
    case "site-change.closed":
      return {
        projectId: event.projectId,
        action:
          event.outcome === "withdrawn"
            ? `Withdrew the change ${what} on ${on}.`
            : event.outcome === "cancelled"
              ? `Cancelled the approved change ${what} on ${on}: no change.`
              : `Closed the change ${what} on ${on} with no change.`,
        reason: event.note || undefined,
      };
    case "site-change.costed":
      return {
        projectId: event.projectId,
        action: event.amount > 0 ? `Posted the cost of ${what} on ${on}: ${inr(event.amount)} before GST.` : `Posted ${what} on ${on} at no extra cost.`,
        detail: event.summary,
      };
    case "site-change.decided":
      return {
        projectId: event.projectId,
        action: event.decision === "approved" ? `Approved the change ${what} on ${on}.` : `Declined the cost of ${what} on ${on}.`,
        detail: event.note || undefined,
      };
    case "site-change.link-sent":
      return { projectId: event.projectId, action: `Sent the payment link for ${what} on ${on} by ${CHANGE_LINK_VIA_WORDS[event.via]}.`, detail: event.note || undefined };
    case "site-change.paid":
      return { projectId: event.projectId, action: `Marked the payment for ${what} on ${on} as made.`, detail: event.ref ? `Reference ${event.ref}` : undefined };
    case "site-change.payment-confirmed":
      return {
        projectId: event.projectId,
        action: `Confirmed the payment for ${what} on ${on}, received ${formatShortDate(event.on)}.`,
        detail: event.ref ? `Reference ${event.ref}` : undefined,
      };
    case "site-change.payment-not-received":
      return { projectId: event.projectId, action: `Did not find the payment for ${what} on ${on}: back to the client to pay.`, reason: event.note };
    case "site-change.revised":
      return { projectId: event.projectId, action: `Uploaded the revised drawing for ${what} on ${on}.`, detail: event.note || undefined };
    case "site-change.message":
      return { projectId: event.projectId, action: `Wrote on the change ${what} on ${on}.`, detail: event.text };
    case "site-change.read":
      return null;
  }
}

/**
 * The client chat's system note for a change step the client should see (raised, costed,
 * decided, link sent, paid, confirmed or not received, done, withdrawn, cancelled after approval), or null: never
 * for staff messages or for a closing with no change by the office (she reads the change's own
 * page for that).
 */
export function siteChangeChatWords(event: FirmEvent, events: FirmEvent[], name: (id: PersonId) => string): string | null {
  if (!isChangeEvent(event)) return null;
  const raised = [...(seedRecords().siteChangeEvents as unknown as FirmEvent[]), ...events].find(
    (e): e is Extract<FirmEvent, { kind: "site-change.raised" }> => e.kind === "site-change.raised" && e.changeId === event.changeId,
  );
  const what = raised ? capital(raised.what).replace(/\.$/, "") : "The change";
  switch (event.kind) {
    case "site-change.raised":
      return `${name(event.by)} asked for a change at stage ${event.n}: ${capital(event.what)}. It holds stage ${event.n} until it is settled.`;
    case "site-change.costed":
      return event.amount > 0
        ? `${name(event.by)} posted the revised cost of the change: ${inr(withGst(event.amount).total)} with GST. ${what}.`
        : `${name(event.by)} reviewed the change: no extra cost. ${what}.`;
    case "site-change.decided":
      return event.decision === "approved" ? `${name(event.by)} approved the change. ${what}.` : `${name(event.by)} declined the cost of the change. ${what}.`;
    case "site-change.link-sent":
      return `${name(event.by)} sent the payment link for the change by ${CHANGE_LINK_VIA_WORDS[event.via]}. ${what}.`;
    case "site-change.paid":
      return `${name(event.by)} marked the payment for the change as made. ${what}.`;
    case "site-change.payment-confirmed":
      return `${name(event.by)} confirmed the payment for the change. The hold is cleared. ${what}.`;
    case "site-change.payment-not-received":
      return `${name(event.by)} has not received the payment for the change yet. ${capital(event.note).replace(/[.!?]?$/, ".")} ${what}.`;
    case "site-change.revised":
      return `${name(event.by)} uploaded the revised drawing for the change. Work goes on. ${what}.`;
    case "site-change.closed":
      if (event.outcome === "withdrawn") return `${name(event.by)} withdrew the change. ${what}.`;
      // Cancelled after she approved: she is told, as no payment is wanted any more.
      if (event.outcome === "cancelled") return `${name(event.by)} cancelled the change: no change, and nothing to pay. ${what}.`;
      return null;
    default:
      return null;
  }
}
