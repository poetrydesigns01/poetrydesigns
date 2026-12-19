/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectView, RequestView } from "./firm";
import type { CatalogueItem, FirmEvent, Person, PersonId, Post, ProjectId, Receipt } from "./firm-data";
import { addDays, datePart, daysBetween, formatShortDate } from "./format";
import { receivedLeftWords, stageName, unitWords } from "./words";
import {
  changeStartsAt,
  DESIGN_STAGES,
  PAYMENT_DAYS,
  REQUEST_LEAD_DAYS,
  siteTaskTitle,
  DESIGN_SHEETS,
  DESIGN_TITLES,
  type DesignItemSeed,
  type DesignItemVersionSeed,
  type DesignStage,
  type WorkOrderStatus,
} from "./portal-data";
import type { DrawingGate, DrawingsApi, DrawingView } from "./drawings";
import type { ProjectedChange } from "./projection";
import { orderKey, recordOrder } from "./record-order";
import {
  constructionWeekOf,
  mondayOf,
  preWeekOf,
  weekEnd,
  weekStart,
  type PlanStageState, type PlanStageView, type PlanTaskView, type PlanView } from "./workflow-plan";
import {
  WORKFLOW_TEMPLATE,
  fallsInMilestone,
  instalmentOf,
  milestoneStage,
  workflowStage,
  type WorkflowClock,
  type WorkflowStageId,
  type WorkflowTrack,
} from "./workflow-template";
import { today } from "./clock";
import { numbersInOrder, nextUnder, yearPrefix } from "./doc-numbers";
import { seedRecords } from "./seed";

// The redesigned portal's derivations: payment gating, stage-wise design items, the
// timeline, chat ticks and site tasks. Pure: worked out from the seed in portal-data.ts,
// each project's plan (workflow-plan.ts), the firm's views and the events recorded in this
// tab. deriveFirm calls derivePortal and puts the results on the Firm; screens read them
// through useFirm().

/** The colour family a status chip takes. See glass-chip in globals.css. */
export type Tone = "done" | "waiting" | "late" | "locked" | "progress";

// ---- Payment gating ----

/**
 * locked: the previous instalment is not received yet.
 * open: unlocked, its due week not reached. in-progress: the milestone it falls inside is being built.
 * work-done: its due week is reached (or that milestone is done), no demand letter yet; the client may request it.
 * due: demand letter raised, waiting for the client. client-paid: the client marked it paid.
 * paid: finance confirmed the money in full. Milestone n cannot start until instalment n is paid.
 */
type PaymentState = "locked" | "open" | "in-progress" | "work-done" | "due" | "client-paid" | "paid";

export type PaymentStageView = {
  projectId: ProjectId;
  /** 0 is the sign-up advance; 1 to 10 the instalments. */
  n: number;
  /** "Sign-up", "Instalment 3" (money is named by its instalment; the same as instalmentLabel). */
  label: string;
  /** "Sign-up", "Instalment 3". */
  instalmentLabel: string;
  /** The construction milestone it opens: "First floor roof slab". */
  name: string;
  /** Before GST. */
  amount: number;
  gst: number;
  /** With GST. */
  total: number;
  /** With GST, received so far. */
  received: number;
  outstanding: number;
  state: PaymentState;
  /**
   * The staff's words: "Locked", "Demand letter raised", "Payment made", "Payment received", ...
   * "Demand letter raised" only when there is a letter (`hasLetter`): money received with no
   * letter yet (a booking token against the sign-up) reads "Letter to raise".
   */
  status: string;
  /** The client's words: the same, but "Letter coming" where staff read "Letter to raise". */
  clientStatus: string;
  /** A demand letter was raised for it (in the seed or in this tab). */
  hasLetter: boolean;
  /** Part received: "₹2,50,000 received, ₹1,48,840 left" (with GST), the same on every screen; "" otherwise. */
  partWords: string;
  tone: Tone;
  /** How far the work before its due point has got. */
  work: "not-started" | "in-progress" | "done";
  /**
   * When the milestone the instalment falls inside was finished, if it was by the time the
   * letter was raised (or by today, before a letter). Instalments fall due by week, so this is
   * often empty: the letter then shows no work-done line.
   */
  workDoneAt?: string;
  /** The week it falls due in: construction week (pre-construction week for the sign-up). */
  dueWeek: number;
  dueClock: WorkflowClock;
  /** "Week of 9 Nov": the week it is now expected in, as a date; "By 16 Nov" (the letter's due date) once its letter is raised. */
  dueWeekLabel: string;
  /** Monday of the due week, as planned. */
  plannedDueDate: string;
  /** plannedDueDate plus the days client changes added. */
  expectedDueDate: string;
  /** Same as expectedDueDate (kept for older screens). */
  plannedDate: string;
  /** The construction milestone it falls due inside; 0 when before construction. */
  milestone: number;
  /** "Stage 4", or "Final Approval & Mobilization" / "Sign-up" before construction. */
  milestoneName: string;
  /** The construction milestone that cannot start until it is received; null for the sign-up. */
  unlocks: number | null;
  /**
   * The stage it opens is already under way or done (a house brought in while being built, with
   * an earlier instalment still owed): paying it opens nothing, so no "Opens stage N" is said.
   */
  unlocksBegun: boolean;
  /** Letter date plus PAYMENT_DAYS; null until a letter is raised. */
  dueDate: string | null;
  /** Days past dueDate while the client has not paid. */
  overdueDays: number;
  letterNo?: string;
  letterRequestedAt?: string;
  letterRaisedAt?: string;
  clientPaidAt?: string;
  clientRef?: string;
  /** The day procurement gave the green signal for the stage it opens (Poetry, 19 Dec), or null. */
  clearedOn: string | null;
  /** Paid in full and its stage waits for procurement's green signal (not complete, not opened before). */
  awaitingSignal: boolean;
  receivedAt?: string;
  locked: boolean;
  /** The instalment that must be received first, when locked. */
  blockedBy: number | null;
  /** Client: may ask for the demand letter. */
  canRequestLetter: boolean;
  /** Staff: may raise the demand letter (payment.raised). */
  canRaiseLetter: boolean;
  /** Client: may mark the payment made. */
  canMarkPaid: boolean;
  /** Finance: may record the money in (receipt.recorded). */
  canConfirm: boolean;
};

// ---- Timeline ----

type TimelineChange = {
  id: string;
  title: string;
  days: number;
  /** The construction milestone it adds its days from. */
  n: number;
  approvedAt?: string;
  /** Approved before construction began, so the plan already holds its days. */
  inPlan?: boolean;
};

type TimelineRow = {
  /** 0 is everything before construction (sign-up to project initiation); 1 to 10 the milestones. */
  n: number;
  name: string;
  /** "Stage 4" or "Before construction". */
  label: string;
  fromWeek: number;
  toWeek: number;
  plannedStart: string;
  /** As first planned, before client changes. */
  plannedDate: string;
  expectedStart: string;
  /** Where it stands now: the finish date when done, else planned plus every day added. */
  expectedDate: string;
  doneOn?: string;
  /** Days added by approved client changes, up to and including this milestone. */
  extraDays: number;
  /** Other slippage carried from the last finished milestone. */
  otherDays: number;
  /** The client changes that add days from this milestone on. */
  changes: TimelineChange[];
  state: "done" | "current" | "upcoming";
  /** Due to start but its instalment is not received. */
  held: boolean;
  /** Its instalment is not received yet. */
  locked: boolean;
  percent: number;
};

/** One stage of the workflow on the weekly plan. */
export type TimelineStage = {
  id: WorkflowStageId;
  milestone: number | null;
  name: string;
  short: string;
  phase: "pre-construction" | "construction" | "close-out";
  clock: WorkflowClock;
  fromWeek: number;
  toWeek: number;
  plannedStart: string;
  plannedEnd: string;
  expectedStart: string;
  expectedEnd: string;
  extraDays: number;
  state: PlanStageState;
  locked: boolean;
  percent: number;
  doneOn?: string;
};

type TimelineWeek = {
  clock: WorkflowClock;
  week: number;
  /** The week as a date, its Monday: "16 Nov" (no week codes, step 1 D5). */
  label: string;
  /** @deprecated The old code ("P3", "W18"): never show it; kept for keys and checks only. */
  code: string;
  start: string;
  end: string;
  /** The demo's today falls in it. */
  current: boolean;
};

export type TimelineInstalment = {
  n: number;
  label: string;
  clock: WorkflowClock;
  week: number;
  plannedDate: string;
  expectedDate: string;
  /** The milestone it falls inside (0 before construction). */
  milestone: number;
  unlocks: number | null;
  /** Its share of the contract value, as the workflow sets it. */
  percent: number;
  /**
   * Its expected due week on its clock: the planned week, moved by any days approved client
   * changes added. Every week label on the plan uses this, so label, bar and pin agree.
   */
  expectedWeek: number;
  /** Monday and Sunday of the expected due week: where its bar on the plan ends. */
  dueStart: string;
  dueEnd: string;
  /** The letter's due date once its letter is raised (the date Payments and the letter say); null before. */
  dueDate: string | null;
  /**
   * The project has reached its expected due week (or the money is already asked for or in). Until
   * then the plan draws it as a red bar from construction week 1, as Poetry's schedule
   * sheet does; once reached it is drawn plainly ("free").
   */
  reached: boolean;
  state: PaymentState;
  status: string;
  tone: Tone;
};

export type TimelineView = {
  projectId: ProjectId;
  code: string;
  /** Monday of pre-construction week 1 and of construction week 1. */
  preStart: string;
  constructionStart: string;
  /** Before construction (n 0), then milestones 1 to 10. */
  rows: TimelineRow[];
  /** Every workflow stage, sign-up to handover. */
  stages: TimelineStage[];
  /** Pre-construction weeks 1 to 7, then construction weeks 1 to 50 (pre week 8 is construction week 1). */
  weeks: TimelineWeek[];
  instalments: TimelineInstalment[];
  /** Today's construction week (0 or less before construction). */
  todayWeek: number;
  /** Total days added by approved client changes. */
  extraDays: number;
  handoverPlanned: string;
  handoverExpected: string;
  /** Approved client changes that added days. */
  changes: TimelineChange[];
  /** Approved before construction began; already in the plan. */
  inPlan: TimelineChange[];
  /** Changes waiting for the client and the days each would add. */
  pending: TimelineChange[];
};

// ---- Design stage items ----

export type DesignItemStatus = "not-uploaded" | "waiting" | "approved" | "modify";

export type DesignItemVersionView = {
  version: number;
  uploadedAt: string;
  note?: string;
  viewedAt?: string;
  status: Exclude<DesignItemStatus, "not-uploaded">;
  decidedAt?: string;
  comment?: string;
};

export type DesignItemView = {
  /** The workflow template task id: "pd-draft-1", "m4-door-frames". */
  id: string;
  projectId: ProjectId;
  /** The plan task: `${projectId}-${id}`. */
  taskId: string;
  stage: DesignStage;
  stageLabel: string;
  /** The construction milestone a selection belongs to; null before construction. */
  milestone: number | null;
  title: string;
  /** As the workbook names the task. */
  workflowName: string;
  sheet: string;
  preparedBy: PersonId;
  preparedByName: string;
  /** The plan task's planned end: when the client's decision is needed. */
  neededBy: string | null;
  /** The newest version, or null before the first upload. */
  version: number | null;
  uploadedAt?: string;
  viewedAt?: string;
  viewed: boolean;
  status: DesignItemStatus;
  /** "Waiting", "Approved", "Modify requested", "Not uploaded". */
  statusWords: string;
  tone: Tone;
  decidedAt?: string;
  comment?: string;
  note?: string;
  /** Oldest first. */
  versions: DesignItemVersionView[];
};

export type DesignStageView = {
  stage: DesignStage;
  label: string;
  items: DesignItemView[];
  status: "approved" | "waiting" | "not-started";
  approved: number;
  total: number;
  /** The stage before it is not fully approved and nothing here is uploaded yet. */
  locked: boolean;
};

/**
 * Whether each design sheet is locked for upload (by its id): its stage is locked, or,
 * in the floor plan and the elevation, where drafts and options go in order, an earlier one is
 * not approved yet and this one is not uploaded. The shelf offers no Upload on a locked sheet,
 * and the architect's rows ask for none (audit F22): one rule for both.
 */
export function designSheetLocks(stages: DesignStageView[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const s of stages) {
    const ordered = s.stage === "floor-plan" || s.stage === "elevation";
    let waiting = false;
    for (const item of s.items) {
      map.set(item.id, s.locked || (ordered && waiting && item.status === "not-uploaded"));
      if (item.status !== "approved") waiting = true;
    }
  }
  return map;
}

// ---- Chat ----

type Tick = "sent" | "delivered" | "read";

export type ChatPost = Post & {
  side: "client" | "team" | "system";
  name: string;
  first: string;
  /** Only on people's own posts (side client or team). */
  ticks: Tick | null;
  /** A system note as the person who did it reads it: "You marked Instalment 3 paid, ...". */
  selfText?: string;
};

// ---- Site tasks ----

type MaterialStatus = "to-request" | "in-procurement" | "po-sent" | "delivered";

export type TaskMaterialView = {
  key: string;
  /** "Steel (TMT bars), 12 mm, 850 kg". */
  label: string;
  material: string;
  sub: string;
  qty: number;
  unit: string;
  status: MaterialStatus;
  /** "Not sent", then the request's own status words: "New", "Seen", "PO in part", "PO sent", "Delivered". */
  statusWords: string;
  tone: Tone;
  requestNo?: string;
  poNos: string[];
  /** @deprecated Never set since Poetry's 19 Dec changes: the site sees no vendor. */
  vendor?: string;
  neededBy: string;
  /** neededBy minus REQUEST_LEAD_DAYS. */
  requestBy: string;
  /** Still to request and past its request-by date, or raised with less than the lead time. */
  short: boolean;
  /** Days left to request it (negative once past). Only meaningful while to-request. */
  daysToRequest: number;
};

export type WorkOrderView = {
  id: string;
  projectId: ProjectId;
  taskId: string;
  taskTitle: string;
  trade: string;
  crew?: string;
  days: number;
  startOn: string;
  status: WorkOrderStatus;
  /** "Requested", "Crew booked", "On site", "Done". */
  statusWords: string;
  tone: Tone;
  requestedAt: string;
  by: PersonId;
};

/**
 * A drawing a site task needs: the project's drawing register (drawings.ts). `neededBy` is the
 * target, `status` "received" once the engineer received the latest revision in the app.
 */
export type TaskDrawingView = DrawingView;

type TaskBlocker = { kind: "drawing" | "material" | "client" | "payment"; label: string; days: number };

export type SiteTaskView = {
  /** The plan task id: `${projectId}-${templateId}`. */
  id: string;
  projectId: ProjectId;
  /** The workflow template task: "m4-ff-blocks". */
  templateId: string;
  /** The construction milestone. */
  n: number;
  title: string;
  track: WorkflowTrack;
  /** The person the plan gives it to. */
  assignee: PersonId | null;
  assigneeName: string;
  area?: string;
  plannedStart: string;
  plannedEnd: string;
  percent: number;
  steps?: string[];
  stepsDone?: number;
  state: "not-started" | "in-progress" | "done";
  /**
   * It cannot start: its milestone's instalment is not received, or (site work) the stage before
   * is not marked complete yet. Only the site's open stage takes work.
   */
  locked: boolean;
  /** Why, in words, when locked: "Instalment 5 not in", "Opens when stage 4 is complete". Money: never on a site screen. */
  lockWords: string | null;
  /** The same for the site, never naming a payment: "Waiting on the office", "Opens when stage 4 is complete", "Opens after stage 4". */
  siteLockWords: string | null;
  /** Past its planned end and not finished. */
  late: boolean;
  /** A design task the client still has to approve. */
  waitingForClient: boolean;
  materials: TaskMaterialView[];
  workOrders: WorkOrderView[];
  /** The drawings needed before this task itself (the gate also counts those of earlier work). */
  drawings: TaskDrawingView[];
  /** Whether it may start: every drawing it needs uploaded and received in the app. Clear for a design task. */
  gate: DrawingGate;
  /** Not started and waiting on drawings: it cannot start (gate.gated). */
  gated: boolean;
  blockers: TaskBlocker[];
  lastUpdate?: { at: string; by: PersonId; note?: string };
};

export type SiteMilestoneView = {
  projectId: ProjectId;
  /** The construction stage, 1 to 10. */
  n: number;
  /** "Stage 5". */
  name: string;
  /** "First floor roof slab". */
  short: string;
  plannedStart: string;
  plannedEnd: string;
  /** It is not the site's open stage: its own instalment (n) is not received, or the stage before is not marked complete. */
  locked: boolean;
  /** The instalment that must be received first, when that is what holds it (the same n). */
  blockedBy: number | null;
  /** The stage that must be marked complete first (the next milestone always waits on the one in hand); null for the one in hand. */
  waitsOn: number | null;
  /** Why, in words, when locked: "Instalment 5 not in", "Opens when stage 4 is complete", "Opens after stage 4 and instalment 5". Money: never on a site screen. */
  lockWords: string | null;
  /** The same for the site, never naming a payment: "Waiting on the office", "Opens when stage 4 is complete", "Opens after stage 4". */
  siteLockWords: string | null;
  /** The site's own figure from its newest weekly upload for the milestone, when there is one (`reported`); else the average of the tasks' progress. */
  percent: number;
  /** The percent is the weekly upload's figure. */
  reported: boolean;
  /** Design and engineering tasks of the milestone, from the workflow. */
  tasks: SiteTaskView[];
  /** No site work begun and its first site task waits on drawings: the milestone cannot start. */
  gated: boolean;
  /** The first site task's gate (its missing drawings), or null when the milestone has no site work. */
  gate: DrawingGate | null;
};

export type SiteStageView = SiteMilestoneView & {
  /** The milestone after it, as upcoming work, or null after milestone 10. */
  next: SiteMilestoneView | null;
};

/** Whether a material request is early enough: raised at least REQUEST_LEAD_DAYS before it is needed. */
export function checkLeadTime(
  neededBy: string,
  raisedOn: string = today(),
): { ok: boolean; days: number; earliestNeededBy: string; requestBy: string } {
  const days = daysBetween(datePart(raisedOn), neededBy);
  return {
    ok: days >= REQUEST_LEAD_DAYS,
    days,
    earliestNeededBy: addDays(datePart(raisedOn), REQUEST_LEAD_DAYS),
    requestBy: addDays(neededBy, -REQUEST_LEAD_DAYS),
  };
}

// ---- Design item versions (also read by firm.ts for the plan) ----

/** A design item's versions: the seed's, or the plan's when it has no seed, with this tab's uploads, views and decisions. */
function designVersions(
  projectId: ProjectId,
  id: string,
  base: DesignItemVersionSeed[],
  events: FirmEvent[],
): DesignItemVersionView[] {
  const versions: DesignItemVersionView[] = base.map((v) => ({ ...v }));
  for (const e of events) {
    if (e.kind === "design.uploaded" && e.projectId === projectId && e.designId === id) {
      if (versions.some((v) => v.version === e.version)) continue;
      versions.push({ version: e.version, uploadedAt: e.at, note: e.note || undefined, status: "waiting" });
    } else if (e.kind === "design.viewed" && e.projectId === projectId && e.designId === id) {
      const v = versions.find((x) => x.version === e.version);
      if (v && !v.viewedAt) v.viewedAt = e.at;
    } else if (e.kind === "design.decided" && e.projectId === projectId && e.designId === id) {
      const v = versions.find((x) => x.version === e.version) ?? versions[versions.length - 1];
      if (!v) continue;
      v.status = e.status === "approved" ? "approved" : e.status === "changes-requested" ? "modify" : "waiting";
      v.decidedAt = e.at;
      v.comment = e.comment ?? v.comment;
      // Deciding means it was opened.
      if (!v.viewedAt) v.viewedAt = e.at;
    }
  }
  return versions;
}

/** The seeded design item of a project, if any. */
function designSeedOf(projectId: ProjectId, id: string): DesignItemSeed | undefined {
  return seedRecords().designItems.find((d) => d.projectId === projectId && d.id === id);
}

/** Whether this tab holds an upload of a design item: it then stands by its own versions, on any house. */
function hasDesignUpload(projectId: ProjectId, id: string, events: FirmEvent[]): boolean {
  return events.some((e) => e.kind === "design.uploaded" && e.projectId === projectId && e.designId === id);
}

/**
 * Where a design item stands, as a plan task: approved by the client is done, anything uploaded
 * is in progress. Every house is read the same way: a seeded item from its seed and this tab's
 * uploads and decisions, an item with no seed from this tab's alone. Null only for an item with
 * no seed and nothing uploaded here: it follows its plan task.
 */
export function designTaskState(
  projectId: ProjectId,
  id: string,
  events: FirmEvent[],
): { state: "done" | "in-progress" | "not-started"; doneOn?: string; startedOn?: string } | null {
  const seed = designSeedOf(projectId, id);
  if (!seed && !hasDesignUpload(projectId, id, events)) return null;
  const versions = designVersions(projectId, id, seed?.versions ?? [], events);
  const latest = versions[versions.length - 1];
  if (!latest) return { state: "not-started" };
  const startedOn = datePart(versions[0].uploadedAt);
  if (latest.status === "approved") return { state: "done", startedOn, doneOn: datePart(latest.decidedAt ?? latest.uploadedAt) };
  return { state: "in-progress", startedOn };
}

// ---- The derivation ----

type PortalInput = {
  events: FirmEvent[];
  projects: ProjectView[];
  requests: RequestView[];
  receipts: Receipt[];
  people: Person[];
  catalogue: CatalogueItem[];
  /** Every thread post, any order. */
  posts: Post[];
  /** Iyer's changes as the client has decided them. */
  changes: ProjectedChange[];
  /** Each project's plan as it stands. */
  plans: Map<ProjectId, PlanView>;
  /** The drawing register and its gate (drawings.ts). */
  drawings: Pick<DrawingsApi, "drawings" | "drawingGate" | "siteDrawings">;
};

type Portal = {
  payments: Map<ProjectId, PaymentStageView[]>;
  timelines: Map<ProjectId, TimelineView>;
  designStages: Map<ProjectId, DesignStageView[]>;
  chats: Map<ProjectId, ChatPost[]>;
  sites: Map<ProjectId, SiteStageView>;
  workOrders: WorkOrderView[];
  drawings: TaskDrawingView[];
  nextWorkOrderNo: string;
};


function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function later(a: string, b: string): string {
  return a > b ? a : b;
}

export function derivePortal(input: PortalInput): Portal {
  const { events, projects, requests, receipts, people, plans } = input;
  const of = <K extends FirmEvent["kind"]>(kind: K) =>
    events.filter((e): e is Extract<FirmEvent, { kind: K }> => e.kind === kind);
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;
  const catalogueName = (id: string) => input.catalogue.find((c) => c.id === id)?.name ?? id;

  // ---- Client changes: the days each adds, from the milestone it starts at ----
  const changesOf = (p: ProjectView, plan: PlanView) => {
    const approved: TimelineChange[] = [];
    const inPlan: TimelineChange[] = [];
    const pending: TimelineChange[] = [];
    if (p.id !== "iyer") return { approved, inPlan, pending };
    for (const c of input.changes) {
      const approvedAt = c.status === "approved" ? (c.decidedOn ?? c.raisedOn) : undefined;
      const change: TimelineChange = {
        id: c.id,
        title: c.title,
        days: c.delayDays,
        n: changeStartsAt[c.id] ?? c.lands[0]?.milestoneId ?? 10,
        approvedAt,
      };
      if (c.status === "approved" && c.delayDays > 0) {
        // A change approved before construction began is in the construction schedule already.
        if (approvedAt && datePart(approvedAt) < plan.constructionStart) inPlan.push({ ...change, inPlan: true });
        else approved.push(change);
      } else if (c.status === "pending") pending.push(change);
    }
    return { approved, inPlan, pending };
  };

  // ---- Timeline ----
  const timelines = new Map<ProjectId, TimelineView>();
  const extraOf = new Map<ProjectId, (milestone: number | null, close?: boolean) => number>();
  for (const p of projects) {
    const plan = plans.get(p.id);
    if (!plan) continue;
    const { approved, inPlan, pending } = changesOf(p, plan);
    const extra = (milestone: number | null, close = false) =>
      sum(approved.filter((c) => close || (milestone !== null && c.n <= milestone)).map((c) => c.days));
    extraOf.set(p.id, extra);

    // Slippage carries forward from the last finished stage.
    let slip = 0;
    const stages: TimelineStage[] = plan.stages.map((s) => {
      const added = extra(s.milestone, s.phase === "close-out");
      const plannedWithExtra = addDays(s.plannedEnd, added);
      if (s.state === "done" && s.doneOn) slip = Math.max(0, daysBetween(plannedWithExtra, s.doneOn));
      const expectedEnd = s.state === "done" && s.doneOn ? s.doneOn : addDays(plannedWithExtra, slip);
      const expectedStart = s.state === "done" || s.state === "current" ? (s.startedOn ?? s.plannedStart) : addDays(s.plannedStart, added + slip);
      return {
        id: s.id,
        milestone: s.milestone,
        name: s.name,
        short: s.short,
        phase: s.phase,
        clock: s.clock,
        fromWeek: s.fromWeek,
        toWeek: s.toWeek,
        plannedStart: s.plannedStart,
        plannedEnd: s.plannedEnd,
        expectedStart,
        expectedEnd: later(expectedEnd, expectedStart),
        extraDays: added,
        state: s.state,
        locked: s.locked,
        percent: s.percent,
        doneOn: s.doneOn,
      };
    });

    const pre = stages.filter((s) => s.phase === "pre-construction");
    const preLast = pre[pre.length - 1];
    const preDone = pre.every((s) => s.state === "done");
    const rows: TimelineRow[] = [
      {
        n: 0,
        name: "Design and approvals",
        label: "Before construction",
        fromWeek: 1,
        toWeek: WORKFLOW_TEMPLATE.preWeeks,
        plannedStart: pre[0].plannedStart,
        plannedDate: preLast.plannedEnd,
        expectedStart: pre[0].expectedStart,
        expectedDate: preDone ? (pre.map((s) => s.doneOn ?? s.plannedEnd).sort().pop() ?? preLast.plannedEnd) : preLast.expectedEnd,
        doneOn: preDone ? pre.map((s) => s.doneOn ?? s.plannedEnd).sort().pop() : undefined,
        extraDays: 0,
        otherDays: 0,
        changes: [],
        state: preDone ? "done" : pre.some((s) => s.state !== "upcoming") ? "current" : "upcoming",
        held: false,
        locked: false,
        percent: Math.round(sum(pre.map((s) => s.percent)) / pre.length),
      },
      ...stages
        .filter((s) => s.milestone !== null)
        .map((s): TimelineRow => {
          const n = s.milestone ?? 0;
          const plannedWithExtra = addDays(s.plannedEnd, s.extraDays);
          return {
            n,
            name: s.short,
            label: s.name,
            fromWeek: s.fromWeek,
            toWeek: s.toWeek,
            plannedStart: s.plannedStart,
            plannedDate: s.plannedEnd,
            expectedStart: s.expectedStart,
            expectedDate: s.expectedEnd,
            doneOn: s.doneOn,
            extraDays: s.extraDays,
            otherDays: Math.max(0, daysBetween(plannedWithExtra, s.expectedEnd)),
            changes: approved.filter((c) => c.n === n),
            state: s.state === "done" ? "done" : s.state === "current" ? "current" : "upcoming",
            held: s.state === "held",
            locked: s.locked,
            percent: s.percent,
          };
        }),
    ];

    const weeks: TimelineWeek[] = [];
    const isNow = (start: string, end: string) => start <= today() && today() <= end;
    for (let w = 1; w < WORKFLOW_TEMPLATE.overlap.pre; w++) {
      const start = weekStart(plan, "pre", w);
      const end = weekEnd(plan, "pre", w);
      weeks.push({ clock: "pre", week: w, label: formatShortDate(start), code: `P${w}`, start, end, current: isNow(start, end) });
    }
    const lastWeek = Math.max(...WORKFLOW_TEMPLATE.stages.filter((s) => s.clock === "construction").map((s) => s.to));
    for (let w = 1; w <= lastWeek; w++) {
      const start = weekStart(plan, "construction", w);
      const end = weekEnd(plan, "construction", w);
      weeks.push({ clock: "construction", week: w, label: formatShortDate(start), code: `W${w}`, start, end, current: isNow(start, end) });
    }

    const handover = stages[stages.length - 1];
    timelines.set(p.id, {
      projectId: p.id,
      code: p.code,
      preStart: plan.preStart,
      constructionStart: plan.constructionStart,
      rows,
      stages,
      weeks,
      instalments: [],
      todayWeek: plan.todayWeek,
      extraDays: sum(approved.map((c) => c.days)),
      handoverPlanned: handover.plannedEnd,
      // Once the house is handed over, the day it was: never a planned week still ahead.
      handoverExpected: handover.state === "done" && handover.doneOn ? handover.doneOn : handover.expectedEnd,
      changes: approved,
      inPlan,
      pending,
    });
  }

  // ---- Payment gating ----
  const payments = new Map<ProjectId, PaymentStageView[]>();
  for (const p of projects) {
    const plan = plans.get(p.id);
    const extra = extraOf.get(p.id);
    const list: PaymentStageView[] = [];
    for (const m of p.milestones) {
      const previous = list[list.length - 1];
      const mine = receipts.filter((r) => r.projectId === p.id && r.n === m.n);
      const raisedEvent = of("payment.raised").find((e) => e.projectId === p.id && e.n === m.n);
      const raised = ["raised", "approved", "part-paid", "paid"].includes(m.state) || !!raisedEvent;
      const paidEvent = [...of("payment.client-paid")].reverse().find((e) => e.projectId === p.id && e.n === m.n);
      // An approval made on the older screens counts as the client saying it is paid.
      const approvedEvent = of("payment.approved").find((e) => e.projectId === p.id && e.n === m.n);
      const clientPaidAt =
        paidEvent?.at ?? approvedEvent?.at ?? (["approved", "part-paid"].includes(m.state) ? m.approvedAt : undefined);
      const requested = of("letter.requested").find((e) => e.projectId === p.id && e.n === m.n);
      const received = m.received;
      const paid = m.total > 0 && received >= m.total;
      const lastReceipt = mine[mine.length - 1];
      const receivedAt = paid
        ? (of("receipt.recorded").filter((e) => e.receipt.projectId === p.id && e.receipt.n === m.n).pop()?.at ??
          lastReceipt?.on ??
          m.paidOn)
        : undefined;
      const work: PaymentStageView["work"] =
        m.state === "done" || raised || paid ? "done" : m.state === "under-way" ? "in-progress" : "not-started";
      const locked = !raised && !paid && m.n > 0 && !!previous && previous.state !== "paid";

      // Her "Payment made" is answered once finance records a receipt after it: when that receipt
      // is only part, the rest is due again and she says "Payment made" for the balance.
      const claim = paidEvent ?? approvedEvent;
      // A claim the record holds (the seed's "approved" or "part-paid" row, no event): answered by
      // any receipt for it whose time, recorded here or its day in the seed, is after the claim.
      const recordClaim = !claim && clientPaidAt ? clientPaidAt : null;
      const receiptAt = (r: (typeof mine)[number]) =>
        of("receipt.recorded").find((e) => e.receipt.id === r.id)?.at ?? r.on;
      const answered = claim
        ? events.some((e, i) => e.kind === "receipt.recorded" && e.receipt.projectId === p.id && e.receipt.n === m.n && i > events.indexOf(claim))
        : !!recordClaim && mine.some((r) => !!receiptAt(r) && receiptAt(r) > recordClaim);

      let state: PaymentState;
      if (paid) state = "paid";
      else if (raised) state = clientPaidAt && !answered ? "client-paid" : "due";
      else if (locked) state = "locked";
      else if (work === "done") state = "work-done";
      else if (work === "in-progress") state = "in-progress";
      else state = "open";

      const letterRaisedAt = m.raisedAt ?? raisedEvent?.at;
      // A letter really exists: raised in the seed or here. A booking token against the sign-up
      // makes the row "due" (the rest may be paid and recorded) with no letter behind it.
      const hasLetter = !!m.letterNo || !!letterRaisedAt;
      const noLetter = state === "due" && !hasLetter;
      const dueDate = raised && letterRaisedAt ? addDays(datePart(letterRaisedAt), PAYMENT_DAYS) : null;
      const overdueDays = state === "due" && dueDate ? Math.max(0, daysBetween(dueDate, today())) : 0;
      // The stage this instalment opens, while it still waits for procurement's green signal (not done, not opened before).
      const planStage = m.n >= 1 ? plan?.stages.find((x) => x.milestone === m.n) : undefined;
      const signalStage = planStage && planStage.state !== "done" && !planStage.openedBefore ? planStage : undefined;
      const status =
        state === "paid"
          ? "Payment received"
          : state === "client-paid"
            ? "Payment made"
            : state === "due"
              ? overdueDays > 0
                ? `Overdue ${overdueDays} ${overdueDays === 1 ? "day" : "days"}`
                : noLetter
                  ? "Letter to raise"
                  : "Demand letter raised"
              : state === "work-done"
                ? requested
                  ? "Letter requested"
                  : "Due now"
                : state === "in-progress"
                  ? "Coming up"
                  : // A later instalment is simply not due yet: "Locked" beside "due the week of 21 Dec, not reached yet" read as two answers (F68).
                    "Not due yet";
      const tone: Tone =
        state === "paid"
          ? "done"
          : state === "due"
            ? overdueDays > 0
              ? "late"
              : noLetter
                ? "waiting"
                : "done"
            : state === "client-paid" || state === "work-done"
              ? "waiting"
              : state === "locked"
                ? "locked"
                : "progress";

      const inst = instalmentOf(m.n);
      const fallsIn = fallsInMilestone(m.n);
      const plannedDueDate = plan && inst ? weekStart(plan, inst.clock, inst.week) : (p.signedOn ?? today());
      const expectedDueDate = addDays(plannedDueDate, extra ? extra(fallsIn || null) : 0);
      const unlocks = inst?.unlocks ?? null;
      const opens = unlocks !== null ? plan?.stages.find((x) => x.milestone === unlocks) : undefined;
      const unlocksBegun = !!opens && (opens.state === "done" || opens.state === "current" || !!opens.openedBefore);
      list.push({
        projectId: p.id,
        n: m.n,
        // Money is named by its instalment (glossary): "Sign-up", "Instalment 3". The stage it opens is `unlocks`.
        label: m.n === 0 ? "Sign-up" : `Instalment ${m.n}`,
        instalmentLabel: inst?.label ?? (m.n === 0 ? "Sign-up" : `Instalment ${m.n}`),
        name: m.name,
        amount: m.amount,
        gst: m.total - m.amount,
        total: m.total,
        received,
        outstanding: Math.max(0, m.total - received),
        state,
        status,
        // Paid and waiting for procurement's green signal: the client reads that work starts soon.
        clientStatus: signalStage && !signalStage.clearedOn && state === "paid" ? "Payment received · work starts soon" : noLetter && overdueDays === 0 ? "Letter coming" : status,
        clearedOn: signalStage?.clearedOn ?? null,
        awaitingSignal: !!signalStage && !signalStage.clearedOn && state === "paid",
        hasLetter,
        partWords: receivedLeftWords(received, m.total),
        tone,
        work,
        workDoneAt:
          m.fallsInDoneOn && m.fallsInDoneOn <= (letterRaisedAt ? datePart(letterRaisedAt) : today()) ? m.fallsInDoneOn : undefined,
        dueWeek: inst?.week ?? 1,
        dueClock: inst?.clock ?? "pre",
        // The week the instalment is now expected in, as a date (no week codes): a client change can move it later.
        // Once its letter is raised the letter's due date is the one date every screen says ("By 16 Nov").
        dueWeekLabel: dueDate ? `By ${formatShortDate(dueDate)}` : `Week of ${formatShortDate(mondayOf(expectedDueDate))}`,
        plannedDueDate,
        expectedDueDate,
        plannedDate: expectedDueDate,
        milestone: fallsIn,
        milestoneName: fallsIn > 0 ? stageName(fallsIn) : inst ? workflowStage(inst.fallsIn).name : "Sign-up",
        unlocks,
        unlocksBegun,
        dueDate,
        overdueDays,
        letterNo: m.letterNo,
        letterRequestedAt: requested?.at,
        letterRaisedAt,
        clientPaidAt,
        clientRef: paidEvent?.ref,
        receivedAt,
        locked: state === "locked",
        blockedBy: state === "locked" && previous ? previous.n : null,
        canRequestLetter: state === "work-done" && !requested,
        // Also the rest of a sign-up that came in part with no letter behind it.
        canRaiseLetter: state === "work-done" || noLetter,
        canMarkPaid: state === "due",
        canConfirm: state === "due" || state === "client-paid",
      });
    }
    payments.set(p.id, list);
    const timeline = timelines.get(p.id);
    if (timeline && plan) {
      timeline.instalments = list.map((s) => {
        // Client changes add whole days, so the expected date can fall mid-week; the bar,
        // the pin, the week label and "reached" all follow the week that date falls in.
        const dueStart = mondayOf(s.expectedDueDate);
        const expectedWeek =
          s.dueClock === "construction" ? constructionWeekOf(plan, dueStart) : preWeekOf(plan, dueStart);
        return {
          n: s.n,
          label: s.instalmentLabel,
          clock: s.dueClock,
          week: s.dueWeek,
          expectedWeek,
          plannedDate: s.plannedDueDate,
          expectedDate: s.expectedDueDate,
          milestone: s.milestone,
          unlocks: s.unlocks,
          percent: instalmentOf(s.n)?.percent ?? 0,
          dueStart,
          dueEnd: addDays(dueStart, 6),
          dueDate: s.dueDate,
          reached:
            today() >= dueStart ||
            s.state === "work-done" ||
            s.state === "due" ||
            s.state === "client-paid" ||
            s.state === "paid",
          state: s.state,
          // The client reads this too: "Letter coming", never the staff's "Letter to raise".
          status: s.clientStatus,
          tone: s.tone,
        };
      });
    }
  }

  // ---- Design stage items ----
  const designStages = new Map<ProjectId, DesignStageView[]>();
  for (const p of projects) {
    const plan = plans.get(p.id);
    if (!plan) continue;
    const stages: DesignStageView[] = [];
    for (const s of DESIGN_STAGES) {
      const items: DesignItemView[] = s.tasks.map((id) => {
        const task = plan.tasks.find((t) => t.templateId === id) as PlanTaskView | undefined;
        const seed = designSeedOf(p.id, id);
        // Without a seed, an item uploaded in this tab stands by its own versions (the plan task
        // follows them); one never uploaded here follows its plan task: done is approved.
        const base: DesignItemVersionSeed[] = seed
          ? seed.versions
          : task && task.state === "done" && !hasDesignUpload(p.id, id, events)
            ? [
                {
                  version: 1,
                  uploadedAt: `${addDays(task.doneOn ?? task.plannedEnd, -3)}T11:00`,
                  viewedAt: `${addDays(task.doneOn ?? task.plannedEnd, -3)}T20:00`,
                  status: "approved",
                  decidedAt: `${task.doneOn ?? task.plannedEnd}T20:00`,
                },
              ]
            : [];
        const versions = designVersions(p.id, id, base, events);
        const latest = versions[versions.length - 1];
        const status: DesignItemStatus = latest ? latest.status : "not-uploaded";
        const preparedBy = seed?.preparedBy ?? task?.assignee ?? p.team.head;
        return {
          id,
          projectId: p.id,
          taskId: `${p.id}-${id}`,
          stage: s.id,
          stageLabel: s.label,
          milestone: task?.milestone ?? null,
          title: DESIGN_TITLES[id] ?? task?.name ?? id,
          workflowName: task?.name ?? id,
          sheet: DESIGN_SHEETS[id] ?? id,
          preparedBy,
          preparedByName: nameOf(preparedBy),
          neededBy: task?.plannedEnd ?? null,
          version: latest?.version ?? null,
          uploadedAt: latest?.uploadedAt,
          viewedAt: latest?.viewedAt,
          viewed: !!latest?.viewedAt,
          status,
          statusWords:
            status === "approved"
              ? "Approved"
              : status === "modify"
                ? "Modify requested"
                : status === "waiting"
                  ? "Waiting"
                  : "Not uploaded",
          tone: status === "approved" ? "done" : status === "modify" ? "progress" : status === "waiting" ? "waiting" : "locked",
          decidedAt: latest?.decidedAt,
          comment: latest?.comment,
          note: latest?.note,
          versions,
        };
      });
      const approvedCount = items.filter((i) => i.status === "approved").length;
      const previous = stages[stages.length - 1];
      const anyUp = items.some((i) => i.status !== "not-uploaded");
      stages.push({
        stage: s.id,
        label: s.label,
        items,
        status: items.length > 0 && approvedCount === items.length ? "approved" : anyUp ? "waiting" : "not-started",
        approved: approvedCount,
        total: items.length,
        // Stage by stage: nothing in a stage can be decided until every item before it is approved.
        locked: !!previous && previous.status !== "approved",
      });
    }
    designStages.set(p.id, stages);
  }

  // ---- Chat ----
  const chats = new Map<ProjectId, ChatPost[]>();
  // Stamps are to the minute: every comparison below uses the order things were recorded in, so a
  // reply or a read in the same minute as a post still counts as after it (recordOrder).
  const order = recordOrder(events);
  const reads = [
    ...seedRecords().threadReads.map((r) => ({ projectId: r.projectId, by: r.by, at: orderKey(r.at, 0) })),
    ...of("thread.read").map((e) => ({ projectId: e.projectId, by: e.by, at: order(`p-${e.id}`, e.at) })),
  ];
  const sideOf = (id: PersonId): "client" | "team" => (personOf(id)?.role === "client" ? "client" : "team");
  const byProject = new Map<ProjectId, Post[]>();
  for (const post of input.posts) byProject.set(post.projectId, [...(byProject.get(post.projectId) ?? []), post]);
  for (const [projectId, list] of byProject) {
    const keyOf = (post: Post) => order(post.id, post.at);
    const oldestFirst = [...list].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
    const readsHere = reads.filter((r) => r.projectId === projectId);
    // Any act by the other side after a post means it reached them.
    const activity = (side: "client" | "team") => [
      ...readsHere.filter((r) => sideOf(r.by) === side).map((r) => r.at),
      ...events.flatMap((e, i) => (sideOf(e.by) === side ? [orderKey(e.at, i + 1)] : [])),
    ];
    const clientActs = activity("client");
    const teamActs = activity("team");
    const clientReads = readsHere.filter((r) => sideOf(r.by) === "client").map((r) => r.at);
    const teamReads = readsHere.filter((r) => sideOf(r.by) === "team").map((r) => r.at);
    chats.set(
      projectId,
      oldestFirst.map((post) => {
        const person = personOf(post.by);
        const side: ChatPost["side"] = post.kind !== "post" ? "system" : sideOf(post.by);
        let ticks: Tick | null = null;
        if (side !== "system") {
          const otherReads = side === "client" ? teamReads : clientReads;
          const otherActs = side === "client" ? teamActs : clientActs;
          const key = keyOf(post);
          ticks = otherReads.some((at) => at >= key)
            ? "read"
            : otherActs.some((at) => at > key) || datePart(post.at) < today()
              ? "delivered"
              : "sent";
        }
        const name = person?.name ?? post.by;
        const selfText =
          side === "system" && post.text.startsWith(`${name} `) ? `You ${post.text.slice(name.length + 1)}` : undefined;
        return { ...post, side, name, first: person?.first ?? post.by, ticks, selfText };
      }),
    );
  }

  // ---- Site tasks ----
  const requestByNo = (no: string) => requests.find((r) => r.no === no);
  const drawingViews: TaskDrawingView[] = input.drawings.siteDrawings;
  const clearGate = (projectId: ProjectId, templateId: string, started: boolean): DrawingGate => ({
    taskId: `${projectId}-${templateId}`,
    projectId,
    templateId,
    started,
    gated: false,
    missing: [],
    toReceive: [],
    words: "",
    note: "",
  });

  const WORK_WORDS: Record<WorkOrderStatus, string> = {
    requested: "Requested",
    booked: "Crew booked",
    "on-site": "On site",
    done: "Done",
  };
  const WORK_TONE: Record<WorkOrderStatus, Tone> = { requested: "waiting", booked: "progress", "on-site": "progress", done: "done" };
  // Each work order asked for here is numbered under the year it was asked in ("WO-2027-001").
  const seededWorkOrders = seedRecords().workOrders.map((w) => w.id);
  const liveWorkOrderIds = numbersInOrder("WO", of("work-order.requested").map((e) => e.at), seededWorkOrders, 3);
  const workOrders: WorkOrderView[] = [
    ...seedRecords().workOrders.map((w) => ({ ...w })),
    ...of("work-order.requested").map((e, i) => ({
      id: liveWorkOrderIds[i],
      projectId: e.projectId,
      taskId: e.taskId,
      trade: e.trade,
      crew: undefined as string | undefined,
      days: e.days,
      startOn: e.startOn,
      status: "requested" as WorkOrderStatus,
      requestedAt: e.at,
      by: e.by,
    })),
  ].map((w) => {
    const booked = of("work-order.booked").find((e) => e.workOrderId === w.id);
    const status: WorkOrderStatus = booked && w.status === "requested" ? "booked" : w.status;
    return {
      ...w,
      crew: booked?.crew ?? w.crew,
      status,
      statusWords: WORK_WORDS[status],
      tone: WORK_TONE[status],
      taskTitle: siteTaskTitle(w.taskId),
    };
  });

  const materialFrom = (r: RequestView): TaskMaterialView[] =>
    r.lines.map((line) => {
      const pos = r.pos.filter((po) => po.lines.some((l) => l.lineId === line.id));
      const status: MaterialStatus = r.queued
        ? "to-request"
        : r.status === "Delivered"
          ? "delivered"
          : pos.length > 0
            ? "po-sent"
            : "in-procurement";
      const lead = checkLeadTime(r.neededBy, r.at);
      return {
        key: `${r.no}:${line.id}`,
        label: `${catalogueName(line.material)}, ${line.sub}, ${line.qty.toLocaleString("en-IN")} ${unitWords(line.unit)}`,
        material: line.material,
        sub: line.sub,
        qty: line.qty,
        unit: line.unit,
        status,
        // The site's own step words (Poetry, 19 Dec): With PM, PM approved, Accepted, Ordered, Received, Sent back.
        statusWords: status === "to-request" ? "Not sent" : r.siteStatusWords,
        tone: status === "delivered" ? "done" : status === "po-sent" ? "progress" : "waiting",
        requestNo: r.no,
        poNos: pos.map((po) => po.no),
        neededBy: r.neededBy,
        requestBy: lead.requestBy,
        short: !lead.ok,
        daysToRequest: 0,
      };
    });

  const progressOf = (taskId: string) => [...of("site-task.progress")].reverse().find((e) => e.taskId === taskId);

  const siteTaskOf = (p: ProjectView, task: PlanTaskView, design: DesignItemView | undefined): SiteTaskView => {
    const seed = seedRecords().siteTasks.find((t) => t.id === task.id);
    const refs = seed?.requests ?? [];
    // "MR-2026-0136#0136-2" links one line of a request; a bare number links every line.
    const linked = [
      ...refs.flatMap((ref) => {
        const [no, lineId] = ref.split("#");
        const r = requestByNo(no);
        if (!r) return [];
        return materialFrom(r).filter((m) => !lineId || m.key === `${no}:${lineId}`);
      }),
      ...requests.filter((r) => r.taskId === task.id && !refs.some((ref) => ref.split("#")[0] === r.no)).flatMap(materialFrom),
    ];
    // A request raised for this task in the demo takes the planned line it matches.
    const requestedHere = requests.filter((r) => r.taskId === task.id).flatMap((r) => r.lines);
    const planned: TaskMaterialView[] = (seed?.materials ?? [])
      .filter((m) => !requestedHere.some((l) => l.material === m.material && l.sub === m.sub))
      .map((m) => {
        const lead = checkLeadTime(m.neededBy);
        return {
          key: `${task.id}:${m.material}:${m.sub}`,
          label: `${catalogueName(m.material)}, ${m.sub}, ${m.qty.toLocaleString("en-IN")} ${unitWords(m.unit)}`,
          material: m.material,
          sub: m.sub,
          qty: m.qty,
          unit: m.unit,
          status: "to-request",
          statusWords: "To request",
          tone: lead.ok ? "locked" : "late",
          poNos: [],
          neededBy: m.neededBy,
          requestBy: lead.requestBy,
          short: !lead.ok,
          daysToRequest: daysBetween(today(), lead.requestBy),
        };
      });
    const materials = [...linked, ...planned];
    const mineWork = workOrders.filter((w) => w.taskId === task.id);
    const drawings = input.drawings.drawings.filter((d) => d.projectId === p.id && d.before === task.templateId);
    const gate =
      task.track === "engineering"
        ? input.drawings.drawingGate(p.id, task.templateId)
        : clearGate(p.id, task.templateId, task.state === "done" || task.state === "in-progress");
    const update = progressOf(task.id);
    const waitingForClient = !!design && design.status !== "approved";
    const blockers: TaskBlocker[] = [
      ...(waitingForClient && design && design.status !== "not-uploaded"
        ? [{ kind: "client" as const, label: `${design.title} with the client`, days: 0 }]
        : []),
      // Drawings it waits on (not uploaded, not received in the app, being corrected), then
      // revisions uploaded after work began that the site has not received.
      ...gate.missing.map((m) => ({
        kind: "drawing" as const,
        label: `${m.sheet} ${m.why === "not-uploaded" ? "not uploaded" : m.why === "not-received" ? "not received" : "being corrected"}`,
        days: m.daysLate,
      })),
      ...gate.toReceive.map((d) => ({ kind: "drawing" as const, label: `${d.sheet} revision ${d.rev} to receive`, days: 0 })),
      ...materials
        .filter((m) =>
          m.status === "to-request" ? m.daysToRequest < 0 : m.status !== "delivered" && daysBetween(m.neededBy, today()) > 0,
        )
        .map((m) => ({
          kind: "material" as const,
          label: `${catalogueName(m.material)} ${m.status === "to-request" ? "to request" : "late"}`,
          days: m.status === "to-request" ? -m.daysToRequest : daysBetween(m.neededBy, today()),
        })),
    ];
    const percent = task.percent;
    return {
      id: task.id,
      projectId: p.id,
      templateId: task.templateId,
      n: task.milestone ?? 0,
      title: task.name,
      track: task.track,
      assignee: task.assignee,
      assigneeName: task.assignee ? nameOf(task.assignee) : "",
      area: seed?.area,
      plannedStart: task.plannedStart,
      plannedEnd: task.plannedEnd,
      percent,
      steps: seed?.steps,
      stepsDone: update?.stepsDone ?? seed?.stepsDone,
      state: task.state === "done" ? "done" : percent > 0 || task.state === "in-progress" ? "in-progress" : "not-started",
      locked: task.state === "locked",
      lockWords: task.state === "locked" && task.milestone !== null ? `Instalment ${task.milestone} not in` : null,
      siteLockWords: task.state === "locked" ? "Waiting on the office" : null,
      late: task.late,
      waitingForClient,
      materials,
      workOrders: mineWork,
      drawings,
      gate,
      gated: gate.gated,
      blockers,
      lastUpdate: update ? { at: update.at, by: update.by, note: update.note } : undefined,
    };
  };

  const sites = new Map<ProjectId, SiteStageView>();
  for (const p of projects) {
    const plan = plans.get(p.id);
    if (!plan || plan.currentMilestone === null || p.phase !== "building") continue;
    const items = designStages.get(p.id)?.flatMap((s) => s.items) ?? [];
    // `waitsOn`: the stage that has to be marked complete before this one opens (the next
    // milestone waits on the one in hand). Its site work stays locked until then, whatever is paid.
    const milestoneView = (stage: PlanStageView, waitsOn: number | null = null): SiteMilestoneView => {
      const n = stage.milestone ?? 0;
      const lockWords =
        waitsOn !== null
          ? stage.locked
            ? `Opens after stage ${waitsOn} and instalment ${n}`
            : `Opens when stage ${waitsOn} is complete`
          : stage.locked
            ? `Instalment ${n} not in`
            : null;
      // The site's words: the stage before, or only "Waiting on the office"; never the instalment.
      const siteLockWords =
        waitsOn !== null ? (stage.locked ? `Opens after stage ${waitsOn}` : `Opens when stage ${waitsOn} is complete`) : stage.locked ? "Waiting on the office" : null;
      const tasks = stage.tasks
        .filter((t) => t.track === "engineering" || t.track === "design")
        .map((t) => siteTaskOf(p, t, items.find((i) => i.id === t.templateId)))
        .map((t) => (waitsOn !== null && t.track === "engineering" ? { ...t, locked: true, lockWords, siteLockWords } : t));
      const stageInfo = milestoneStage(n);
      const site = tasks.filter((t) => t.track === "engineering");
      const averageOf = (list: SiteTaskView[]) => (list.length > 0 ? Math.round(sum(list.map((t) => t.percent)) / list.length) : 0);
      const begun = site.some((t) => t.state !== "not-started");
      const firstGate = site[0]?.gate ?? null;
      return {
        projectId: p.id,
        n,
        name: stage.name,
        short: stageInfo?.short ?? stage.short,
        plannedStart: stage.plannedStart,
        plannedEnd: stage.plannedEnd,
        locked: stage.locked || waitsOn !== null,
        blockedBy: stage.locked ? n : null,
        waitsOn,
        lockWords,
        siteLockWords,
        // With no upload newer than the work, the stage's figure is its site tasks' (one figure per
        // stage, audit F11); a stage with no site task, its tasks' all told.
        percent: stage.reported ? stage.percent : averageOf(site.length > 0 ? site : tasks),
        reported: stage.reported,
        tasks,
        gated: !begun && !!firstGate?.gated,
        gate: firstGate,
      };
    };
    const current = plan.stages.find((s) => s.milestone === plan.currentMilestone);
    if (!current) continue;
    const nextStage = plan.stages.find((s) => s.milestone === (plan.currentMilestone ?? 0) + 1);
    sites.set(p.id, { ...milestoneView(current), next: nextStage ? milestoneView(nextStage, current.milestone) : null });
  }

  return {
    payments,
    timelines,
    designStages,
    chats,
    sites,
    workOrders,
    drawings: drawingViews,
    nextWorkOrderNo: nextUnder(yearPrefix("WO", today()), [...seededWorkOrders, ...liveWorkOrderIds], 3),
  };
}
