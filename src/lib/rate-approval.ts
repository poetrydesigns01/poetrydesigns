/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DraftView } from "./firm";
import {
  postHolderId,
  isBusinessHead,
  type Draft,
  type DraftId,
  type FirmEvent,
  type Person,
  type PersonId,
  type ProjectId,
  type ProjectSeed,
} from "./firm-data";
import { datePart, daysBetween, inr } from "./format";
import { type RateApprovalEventBody } from "./pricing-data";
import type { Tone } from "./portal";
import { SPEC_SHEETS, type SpecId } from "./spec-sheets";
import { today } from "./clock";
import { seedRecords } from "./seed";

// A rate below the spec sheet's needs the Business Head's approval before the agreement is
// saved or the project opened (Poetry, 3 Dec). A business executive asks with a short reason;
// the Business Head approves or declines with a note. A rate he enters himself is recorded as
// approved by him. An approval holds for that rate on that spec only: a new rate still below
// the sheet asks again. Worked out from the seed and this tab's events. Pure: today(), never the clock.

type RateApprovalState =
  /** At or above the sheet, or no spec chosen yet. */
  | "not-needed"
  /** Below the sheet; nobody has asked yet. */
  | "needed"
  /** Asked; waiting on the Business Head. */
  | "requested"
  | "approved"
  /** Declined: change the rate, or ask again with a better reason. */
  | "declined";

export type RateApprovalStep = {
  kind: "requested" | "approved" | "declined";
  at: string;
  by: PersonId;
  specId: SpecId;
  rate: number;
  sheetRate: number;
  /** The executive's reason, or the Business Head's note. */
  note?: string;
  /** Approved: the Business Head entered the rate himself. */
  own?: boolean;
  /** "Asked ₹2,450 on the ₹2,600 sheet", "Approved ₹2,450", "Declined ₹2,450". */
  words: string;
};

export type RateApprovalView = {
  /** "rate:<draft id>" for a draft, "rate:<project id>" for a signed project. */
  id: string;
  draftId?: DraftId;
  projectId?: ProjectId;
  /** The draft's or project's name. */
  name: string;
  /** Whose it is: the draft's BD person, or who onboarded the project. */
  owner: PersonId;
  specId: SpecId | null;
  /** Per sq ft before GST: as entered in step 2, or as signed. */
  rate: number;
  /** The sheet's rate: the master as it stands for a draft, the sheet as signed for a project. */
  sheetRate: number | null;
  /** Rupees per sq ft under the sheet; 0 at or above it. */
  below: number;
  state: RateApprovalState;
  /** "Sheet rate", "Needs Rohan’s approval", "With Rohan", "Approved by Rohan", "Rohan declined". */
  stateWords: string;
  tone: Tone;
  /** The agreement cannot be saved, nor the project opened, until the rate is approved. */
  blocked: boolean;
  /** One line for the gate: "₹2,450 is ₹150 under the ₹2,600 sheet. Rohan approves it first." */
  gateWords: string;
  /** The request waiting on the Business Head (state "requested"). */
  request?: { at: string; by: PersonId; reason: string };
  /** The decision that stands for this rate: the approval, or the decline to rework. */
  decision?: { kind: "approved" | "declined"; at: string; by: PersonId; note?: string; own: boolean };
  /** Whole days the request (or the decline) has waited; 0 otherwise. */
  waitedDays: number;
  /** Every request and decision on it, at any rate, oldest first. */
  steps: RateApprovalStep[];
};

type RateActions = {
  /** A business executive asks for approval: below the sheet, not approved, not already asked at this rate. */
  request: boolean;
  /** The Business Head approves: asked, or below the sheet before anyone asked. */
  approve: boolean;
  /** The Business Head declines, with a note: only once asked. */
  decline: boolean;
};

export type RateApi = {
  /** The Business Head, and whether a person is him. */
  businessHead: PersonId;
  isBusinessHead: (person: PersonId) => boolean;
  /** Rates below their sheet, drafts and signed projects: waiting on the Business Head first, then declined, needed, approved. */
  rateApprovals: RateApprovalView[];
  /** A draft's rate against its sheet; null until step 2 names a spec. Also on DraftView.rateApproval. */
  rateApprovalForDraft: (id: DraftId) => RateApprovalView | null;
  /** A signed project's rate against the sheet it signed on, with its history; null for a draft or a project with no spec. */
  rateApprovalFor: (projectId: ProjectId) => RateApprovalView | null;
  /** What this person can do to a draft's rate now. */
  rateActions: (draftId: DraftId, person: PersonId) => RateActions;
};

type RateEvent = Extract<FirmEvent, { kind: RateApprovalEventBody["kind"] }>;

function isRateEvent(e: FirmEvent): e is RateEvent {
  return e.kind === "rate-approval.requested" || e.kind === "rate-approval.approved" || e.kind === "rate-approval.declined";
}

/** The sheet's rate after the admin's changes among the first `upto` events (all of them by default). */
function sheetRateNow(specId: SpecId, events: FirmEvent[], upto: number = events.length): number {
  let rate = SPEC_SHEETS[specId].rate;
  for (let i = 0; i < upto && i < events.length; i++) {
    const e = events[i];
    if (e.kind === "spec.rate-set" && e.specId === specId && e.to > 0) rate = e.to;
  }
  return rate;
}

/** Every rate event of a draft (or a project, or both for one opened from a draft): the seed first, then the tab. */
function rateEventsOf(match: (e: RateEvent) => boolean, events: FirmEvent[]): RateEvent[] {
  return [...(seedRecords().rateEvents as FirmEvent[]), ...events].filter(isRateEvent).filter(match);
}

const daysTo = (at: string) => Math.max(0, daysBetween(datePart(at), today()));

function stepOf(e: RateEvent): RateApprovalStep {
  const base = { at: e.at, by: e.by, specId: e.specId, rate: e.rate, sheetRate: e.sheetRate };
  if (e.kind === "rate-approval.requested")
    return { ...base, kind: "requested", note: e.reason, words: `Asked ${inr(e.rate)} on the ${inr(e.sheetRate)} sheet` };
  if (e.kind === "rate-approval.approved")
    return { ...base, kind: "approved", note: e.note, own: e.own || undefined, words: `Approved ${inr(e.rate)}` };
  return { ...base, kind: "declined", note: e.note, words: `Declined ${inr(e.rate)}` };
}

/** The view of one rate against its sheet, from its events. Pure. */
function viewOf(args: {
  id: string;
  draftId?: DraftId;
  projectId?: ProjectId;
  name: string;
  owner: PersonId;
  specId: SpecId | null;
  rate: number;
  sheetRate: number | null;
  events: RateEvent[];
  firstOf: (id: PersonId) => string;
}): RateApprovalView {
  const { specId, rate, sheetRate, events } = args;
  const head = args.firstOf(postHolderId("businessHead") ?? "");
  const below = sheetRate !== null && rate > 0 && rate < sheetRate ? sheetRate - rate : 0;
  // The last request or decision for this very rate on this spec decides where it stands.
  const last = specId ? events.findLast((e) => e.specId === specId && e.rate === rate) : undefined;
  let state: RateApprovalState = "not-needed";
  if (below > 0) {
    if (!last) state = "needed";
    else if (last.kind === "rate-approval.requested") state = "requested";
    else if (last.kind === "rate-approval.approved") state = "approved";
    else state = "declined";
  }
  const request = state === "requested" && last?.kind === "rate-approval.requested" ? { at: last.at, by: last.by, reason: last.reason } : undefined;
  const decision =
    (state === "approved" || state === "declined") && last && last.kind !== "rate-approval.requested"
      ? {
          kind: last.kind === "rate-approval.approved" ? ("approved" as const) : ("declined" as const),
          at: last.at,
          by: last.by,
          note: last.note,
          own: last.kind === "rate-approval.approved" && !!last.own,
        }
      : undefined;
  const stateWords =
    state === "not-needed"
      ? "Sheet rate"
      : state === "needed"
        ? `Needs ${head}’s approval`
        : state === "requested"
          ? `With ${head}`
          : state === "approved"
            ? `Approved by ${args.firstOf(decision?.by ?? postHolderId("businessHead") ?? "")}`
            : `${args.firstOf(decision?.by ?? postHolderId("businessHead") ?? "")} declined`;
  const tone: Tone = state === "not-needed" || state === "approved" ? "done" : state === "declined" ? "late" : "waiting";
  const gateWords =
    below > 0 && sheetRate !== null
      ? state === "approved"
        ? `${inr(rate)} is ${inr(below)} under the ${inr(sheetRate)} sheet. ${stateWords}.`
        : `${inr(rate)} is ${inr(below)} under the ${inr(sheetRate)} sheet. ${head} approves it first.`
      : "";
  return {
    id: args.id,
    draftId: args.draftId,
    projectId: args.projectId,
    name: args.name,
    owner: args.owner,
    specId,
    rate,
    sheetRate,
    below,
    state,
    stateWords,
    tone,
    blocked: below > 0 && state !== "approved",
    gateWords,
    request,
    decision,
    waitedDays: request ? daysTo(request.at) : decision?.kind === "declined" ? daysTo(decision.at) : 0,
    steps: events.map(stepOf),
  };
}

/**
 * The name a draft goes by in rows: step 1's name, Kulkarni Eco Home, or the first client (a
 * converted lead's owner until step 1 is saved).
 */
function draftLabel(d: Pick<Draft, "id" | "step1">, leadName?: string): string {
  return d.step1?.name || (d.id === "kulkarni" ? "Kulkarni Eco Home" : (d.step1?.clients[0] ?? (leadName || "New client")));
}

/**
 * Where a draft's spec and rate were last set (the step 2 save that changed them): the sheet it
 * is held to is the sheet as it stood then, so a rise in the sheet afterwards does not block a
 * rate already quoted or signed at the old sheet. Every event when step 2 was never saved here.
 */
function quotedAt(draftId: DraftId, events: FirmEvent[]): number {
  let at = events.length;
  let last = "";
  events.forEach((e, i) => {
    if (e.kind !== "draft.saved" || e.draftId !== draftId || e.step !== 2) return;
    const key = `${String(e.data.specId)}:${String(e.data.rate)}`;
    if (key !== last) at = i;
    last = key;
  });
  return at;
}

/**
 * A draft's rate against its sheet (the master as it stood when the rate was set), or null until step 2 names a
 * spec. For firm.ts, which puts it on DraftView before the rest of the firm is worked out.
 */
export function draftRateApproval(
  draft: Pick<Draft, "id" | "by" | "step1" | "step2">,
  events: FirmEvent[],
  firstOf: (id: PersonId) => string,
  /** A converted lead's owner, named until step 1 is saved. */
  leadName?: string,
): RateApprovalView | null {
  const s2 = draft.step2;
  if (!s2?.specId) return null;
  return viewOf({
    id: `rate:${draft.id}`,
    draftId: draft.id,
    name: draftLabel(draft, leadName),
    owner: draft.by,
    specId: s2.specId,
    rate: s2.rate,
    sheetRate: sheetRateNow(s2.specId, events, quotedAt(draft.id, events)),
    events: rateEventsOf((e) => e.draftId === draft.id, events),
    firstOf,
  });
}

const STATE_RANK: Record<RateApprovalState, number> = { requested: 0, declined: 1, needed: 2, approved: 3, "not-needed": 4 };

/** Rate approvals for the whole firm: drafts (from DraftView) and signed projects. */
export function deriveRateApprovals(input: {
  events: FirmEvent[];
  drafts: DraftView[];
  /** Project seeds as this tab left them (openings included). */
  seeds: ProjectSeed[];
  people: Person[];
}): RateApi {
  const { events, drafts, seeds, people } = input;
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const headIs = (id: PersonId) => isBusinessHead(id) && personOf(id)?.role === "bd";

  const forProject = new Map<ProjectId, RateApprovalView>();
  for (const p of seeds) {
    if (p.phase === "draft" || !p.specId) continue;
    const opened = events.findIndex((e) => e.kind === "workspace.opened" && e.projectId === p.id);
    const draft = opened >= 0 ? drafts.find((d) => d.projectId === p.id) : undefined;
    // A seeded project signed on the sheet as sent; one opened here, on the master as it stood then.
    // (the sheet as it stood when the draft's rate was set, if that came first).
    const sheetRate = draft ? sheetRateNow(p.specId, events, Math.min(opened, quotedAt(draft.id, events))) : SPEC_SHEETS[p.specId].rate;
    forProject.set(
      p.id,
      viewOf({
        id: `rate:${p.id}`,
        projectId: p.id,
        draftId: draft?.id,
        name: p.name,
        owner: draft?.by ?? p.onboardedBy,
        specId: p.specId,
        rate: p.ratePerSqFt,
        sheetRate,
        events: rateEventsOf((e) => e.projectId === p.id || (!!draft && e.draftId === draft.id), events),
        firstOf,
      }),
    );
  }

  const forDraft = (id: DraftId) => drafts.find((d) => d.id === id)?.rateApproval ?? null;
  const open = drafts.filter((d) => !d.opened).flatMap((d) => (d.rateApproval ? [d.rateApproval] : []));
  const rateApprovals = [...open, ...forProject.values()]
    .filter((v) => v.below > 0)
    .sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || b.waitedDays - a.waitedDays || a.name.localeCompare(b.name));

  const rateActions = (draftId: DraftId, person: PersonId): RateActions => {
    const d = drafts.find((x) => x.id === draftId);
    const v = d?.rateApproval;
    const me = personOf(person);
    if (!d || d.opened || !v || v.below <= 0 || !me?.active || (me.role !== "bd" && me.role !== "admin")) return { request: false, approve: false, decline: false };
    const head = headIs(person);
    return {
      request: !head && (v.state === "needed" || v.state === "declined"),
      approve: head && (v.state === "requested" || v.state === "needed" || v.state === "declined"),
      decline: head && v.state === "requested",
    };
  };

  return {
    businessHead: postHolderId("businessHead") ?? "",
    isBusinessHead: headIs,
    rateApprovals,
    rateApprovalForDraft: forDraft,
    rateApprovalFor: (projectId) => forProject.get(projectId) ?? null,
    rateActions,
  };
}
