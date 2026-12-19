/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ProjectView, RequestView, SiteRequestView } from "./firm";
import { siteRequestView } from "./site-request";
import {
  isProjectManager,
  mayActOnSite,
  postHolderId,
  seesSiteScores,
  type CatalogueItem,
  type CatalogueUnit,
  type CategoryId,
  type ChatImage,
  type FirmEvent,
  type Person,
  type PersonId,
  type PhotoKind,
  type ProjectId,
} from "./firm-data";
import { addDays, datePart, dayCount, daysBetween, shortWeekdayDate } from "./format";
import type { PaymentStageView, Tone } from "./portal";
import { REQUEST_LEAD_DAYS } from "./portal-data";
import {
  PHOTO_KINDS,
  PROGRESS_MAX_PHOTOS,
  PROGRESS_MAX_VIDEOS,
  PROGRESS_MIN_PHOTOS,
  PROGRESS_REMARKS_MAX,
  SITE_LATE_CAP_DAYS,
  SITE_MATERIAL_WORDS,
  STAGE_LABELS,
  KEEPS_WORDS,
  stageAddonPresets,
  stagePresets,
  type ProgressEntry,
  type ProgressInput,
  type ProgressVideo,
} from "./site-data";
import type { PlanStageView } from "./workflow-plan";
import { completeWords, stageFigure, stageName } from "./words";
import { customerDaysOf, type ChangeHold } from "./site-changes";
import { today } from "./clock";
import { isClientOfHouse } from "./client-match";
import { seedRecords } from "./seed";
import { stageRequestHref } from "./staff-routes";

// The Project Manager's module, worked out: the board of ten stages for a site (locked, open,
// complete, and why), each stage's clock, the materials the open stage orders, the weekly
// Saturday upload and what it does to the progress bars, the site delay score, and what a
// client may see of the weekly photos. Pure: today(), never the clock.
//
// One rule runs through it. A stage is LOCKED until finance has recorded its instalment in
// full AND the stage before is complete; so at most one stage is OPEN on a site; a stage the
// site marks complete is COMPLETE, and that makes the next instalment due. Everything here is
// read from the same plan and payments the older views read, so they never disagree.

// ---- Where the site rows link (screens may move; change them here) ----

export const SITE_HREF = {
  home: "/staff/site",
  /** A site's stage board. */
  stage: (id: ProjectId) => `/staff/site/stage?project=${id}`,
  /** The week's photos for a site. */
  progress: (id: ProjectId) => `/staff/site/update?project=${id}`,
  /** One request as the site follows it: on its stage's Order material tab (Poetry, 19 Dec). */
  request: (r: { no: string; projectId: ProjectId; n: number }) => stageRequestHref(r),
  /** One request as procurement and accounts work it: its stage's Requests tab (Poetry, 19 Dec). */
  financeRequest: (r: { no: string; projectId: ProjectId; n: number }) => stageRequestHref(r),
};

// ---- Saturdays ----

const DAY_MS = 86_400_000;

function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** The Saturday on or before a date. Plain day arithmetic (1970-01-03 was a Saturday), no clock. */
export function saturdayOnOrBefore(date: string): string {
  const offset = (((dayNumber(date) - 2) % 7) + 7) % 7;
  return addDays(date, -offset);
}

/** The Saturday on or after a date. */
function saturdayOnOrAfter(date: string): string {
  return saturdayOnOrBefore(addDays(date, 6));
}

// ---- The weekly uploads, as recorded ----

/** Every week's upload, the ones before the record and the ones recorded, oldest first. */
export function progressEntries(events: FirmEvent[]): ProgressEntry[] {
  const live: ProgressEntry[] = [];
  for (const e of events) {
    if (e.kind !== "progress.posted") continue;
    live.push({
      id: `wk-${e.id}`,
      projectId: e.projectId,
      stage: e.stage,
      percent: e.percent,
      remarks: e.remarks,
      photos: e.photos,
      images: e.images ?? [],
      videos: e.videos ?? [],
      by: e.by,
      at: e.at,
    });
  }
  return [...seedRecords().progress, ...live]
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.at.localeCompare(b.entry.at) || a.index - b.index)
    .map(({ entry }) => entry);
}

/** The site's own figure for a stage: the percent of its newest upload, or null with none. */
export function reportedPercent(entries: ProgressEntry[], projectId: ProjectId, stage: number): number | null {
  return reportedEntry(entries, projectId, stage)?.percent ?? null;
}

/** A stage's newest upload, or null with none. */
export function reportedEntry(entries: ProgressEntry[], projectId: ProjectId, stage: number): ProgressEntry | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.projectId === projectId && e.stage === stage) return e;
  }
  return null;
}

// ---- Checking a week's upload (the writer and the form share this) ----

export type ProgressProblem =
  | "not-allowed"
  | "no-site"
  | "stage"
  | "percent"
  | "remarks"
  | "remarks-long"
  | "photos-few"
  | "photos-many"
  | "videos-many"
  | "bad-image"
  | "full"
  | "on-hold";

/** The words for a refusal, for the form. */
export const PROGRESS_PROBLEM_WORDS: Record<ProgressProblem, string> = {
  "not-allowed": "This site is not yours to post for",
  "no-site": "No work on site yet",
  stage: "Choose the stage",
  percent: "Give the percent done, 0 to 100",
  remarks: "Add a line of remarks",
  "remarks-long": `Keep the remarks under ${PROGRESS_REMARKS_MAX} characters`,
  "photos-few": `Add at least ${PROGRESS_MIN_PHOTOS} photos`,
  "photos-many": `${PROGRESS_MAX_PHOTOS} photos at most`,
  "videos-many": `${PROGRESS_MAX_VIDEOS} videos at most`,
  "bad-image": "One photo could not be read or is too large. Take it again or choose another",
  full: "No room left for photos on this device. Post with fewer photos",
  "on-hold": "The stage is on hold. Ask the architect for details",
};

/** How many photos an upload carries: the drawn tiles and the device's photos together. */
function progressPhotoCount(input: Pick<ProgressInput, "photos" | "images">): number {
  return (input.photos?.length ?? 0) + (input.images?.length ?? 0);
}

/**
 * Whether a week's upload is complete: the stage is one the site may post for, the percent is
 * a whole number 0 to 100 (and 100 for a stage already complete, named in `complete`), there
 * are remarks, and at least PROGRESS_MIN_PHOTOS photos, every drawn one a kind there is.
 * Returns the first thing wrong, or null. Photo sizes and the device's room are checked by the
 * writer.
 */
function checkProgressInput(input: ProgressInput, stages: number[], complete: number[] = []): ProgressProblem | null {
  if (!Number.isInteger(input.stage) || !stages.includes(input.stage)) return "stage";
  if (typeof input.percent !== "number" || !Number.isInteger(input.percent) || input.percent < 0 || input.percent > 100) return "percent";
  // A stage marked complete stays at 100: photos of it may still be posted, its figure may not go back.
  if (complete.includes(input.stage) && input.percent !== 100) return "percent";
  if (!(input.photos ?? []).every((kind) => PHOTO_KINDS.includes(kind))) return "bad-image";
  const remarks = input.remarks?.trim() ?? "";
  if (!remarks) return "remarks";
  if (remarks.length > PROGRESS_REMARKS_MAX) return "remarks-long";
  const photos = progressPhotoCount(input);
  if (photos < PROGRESS_MIN_PHOTOS) return "photos-few";
  if (photos > PROGRESS_MAX_PHOTOS) return "photos-many";
  if ((input.videos?.length ?? 0) > PROGRESS_MAX_VIDEOS) return "videos-many";
  return null;
}

// ---- The board ----

/** locked: not open yet. open: the one stage the site is building. complete: marked complete by the site. */
type StageState = "locked" | "open" | "complete";

/**
 * The colour of a stage tile. grey: locked, not clickable. green: open, the only one that
 * opens. orange: complete, not clickable (laterite or terracotta: never the brick red of a
 * warning). Every state also has its word and icon, so colour is never the only sign.
 */
type StageColour = "grey" | "green" | "orange";

/** received: in full. part: some of it. due: asked for, or due now. not-due: not yet. */
type StagePaymentState = "received" | "part" | "due" | "not-due";

/** waiting: locked. running, due-today, late: open. on-time, finished-late: complete. */
type StageClock = "waiting" | "running" | "due-today" | "late" | "on-time" | "finished-late";

type StagePayment = {
  /** The instalment that opens the stage: the same number. */
  n: number;
  /** "Instalment 4". */
  label: string;
  /** Before GST. */
  amount: number;
  /** With GST. */
  total: number;
  /** With GST, received so far. */
  received: number;
  outstanding: number;
  state: StagePaymentState;
  /** "Payment received", "Part paid", "Payment due", "Not due yet". */
  words: string;
  /** The day it falls due by the plan (client changes included). */
  dueOn: string;
  /** The day finance recorded it in full, or null. */
  paidOn: string | null;
};

export type StageView = {
  projectId: ProjectId;
  /** 1 to 10. */
  n: number;
  /** "Stage 4". */
  name: string;
  /** The work in a few words: "First floor block work". */
  work: string;
  /** The same one name, for a tile: "First floor block work" (STAGE_LABELS). */
  label: string;
  state: StageState;
  /** "Locked", "Open", "Complete". */
  stateWords: string;
  colour: StageColour;
  /** "lock", "hammer" or "check": the icon beside the word. */
  icon: "lock" | "hammer" | "check";
  /** Only the open stage opens; the others are not clickable. */
  canOpen: boolean;
  /** Why it is locked: its instalment is not in, the stage before is not complete, or both. Both false unless locked. */
  lockedBy: {
    payment: boolean;
    stageBefore: boolean;
    /** Stage 1 only: the design is done and the sign-up advance is not in full, so it is money that holds it (payment is true, stageBefore false). */
    signUp: boolean;
    /** Paid in full, waiting for procurement's green signal (Poetry, 19 Dec); payment is false then. */
    signal: boolean;
  };
  /** "Opens when instalment 5 is received", "Opens when the sign-up is received", "Opens when stage 4 is complete", "Opens after stage 5 and instalment 6". "" unless locked. */
  lockWords: string;
  /** The first locked stage on the site: the one that opens next. */
  next: boolean;
  /** One short line for the tile: "Open", "Complete", "Locked", or "Payment due" on a locked stage whose instalment is due. */
  statusWords: string;
  payment: StagePayment;
  /** Locked, with its instalment due or part paid: shows "Payment due" while grey. */
  paymentDue: boolean;
  /** 0 to 100: 100 once complete; open, the newest weekly upload's figure for the stage, else today's task average. */
  percent: number;
  /** The percent is the site's own figure from a weekly upload. */
  reported: boolean;
  /** An open stage: what opened it last, the payment or the stage before. null otherwise. */
  openedBy: "payment" | "stage" | null;
  /** Work on site has begun in it (a task started, or a week posted for it). */
  begun: boolean;
  // ---- The clock ----
  /** Its days: the planned length of the stage in the project's plan. */
  days: number;
  /** The day it unlocked (its instalment in and the stage before complete): the clock's start. null while locked. */
  startedOn: string | null;
  /** startedOn plus its days; null while locked. */
  dueOn: string | null;
  completedOn: string | null;
  completedBy: PersonId | null;
  /**
   * Finished before its project joined the portal (a project brought in already being built,
   * with no completion marked here): never timed, so never late and out of the delay score.
   */
  beforePortal: boolean;
  /** Open and not late: day N of its days (1 on its first day). null otherwise. */
  dayOf: number | null;
  /** Open: days from today() to dueOn (0 on the day, negative once late). null otherwise. */
  daysLeft: number | null;
  /** Open and past due: days late so far. Complete: days it finished after dueOn. Else 0. */
  daysLate: number;
  /** Open and past its due date. */
  late: boolean;
  clock: StageClock;
  /** "Day 12 of 28", "Due today", "5 days late"; complete: "On time" or "3 days late"; locked: "28 days". */
  clockWords: string;
  /** "Due in 3 days", "Due tomorrow", "Due today", "5 days late". "" unless open. */
  dueWords: string;
  /** The plan's own dates for the stage. */
  plannedStart: string;
  plannedEnd: string;
  // ---- Holds (Poetry, 12 Dec) and the site's words, with no money in them ----
  /** "Opens after stage 4", "Opens after the design", "Waiting on the office" (only its instalment holds it); "" unless locked. Never names a payment. */
  siteLockWords: string;
  /** "Open", "Complete", "Waiting on the office", "On hold", "Paused": the tile's word for the site. */
  siteStatusWords: string;
  /** Days client changes held it at the client's side (customer delay, D12): counted while it is open, once where changes overlap. dueOn is moved later by them. */
  customerDays: number;
  /**
   * Days it was held for the office, not the client: waiting for the architect's revised drawing
   * after a change's hold cleared, and stop, hold or pause orders in force. dueOn moves later by
   * these too, so the site is never late for a hold it did not make. Days that overlap a client
   * hold count once, as the client's.
   */
  officeDays: number;
  /** A client change on it is open, or a stop or hold order is in force. */
  onHold: boolean;
  /** A pause order is in force. */
  paused: boolean;
  /** customerDays, under the name the screens use. */
  holdDays: number;
  /** customer: a client change holds it. architect: the hold cleared, the revised drawing is awaited. order: a stop, hold or pause order. null: not held. */
  holdBy: "customer" | "architect" | "order" | null;
  /** "On hold · 3 days at the client's request", "On hold · waiting for the revised drawing", "On hold · stop order", "Paused", "Client change waiting"; "" when not held. */
  holdWords: string;
};

/** What holds a stage: its client changes and the orders in force on it (worked out in firm.ts from the records). */
export type StageHolds = {
  changes: ChangeHold[];
  orders: { id: string; kind: "stop" | "hold" | "pause"; since: string; by: PersonId }[];
  /** Every order the stage has had, in force (to null) or lifted, as day spans. */
  orderSpans?: { id: string; kind: "stop" | "hold" | "pause"; from: string; to: string | null; by: PersonId }[];
};

export type StageBoard = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** The ten stages, in order. */
  stages: StageView[];
  /** The one open stage, or null (before construction, between stages waiting on a payment, after stage 10). */
  open: StageView | null;
  /** The first locked stage: the one that opens next. null once none is locked. */
  next: StageView | null;
  /** Stages complete, 0 to 10. */
  complete: number;
  /** How far the build has got, 0 to 100: the stages by their days, the open one by its percent. */
  percent: number;
  /** "Stage 4 of 10 · First floor block work", "Stage 5 locked · Payment due", "All 10 stages complete". */
  words: string;
  /** The same for the site, with no money: "Stage 4 of 10 · First floor block work", "Stage 5 · Waiting on the office", "Stage 4 of 10 · On hold". */
  siteWords: string;
};

// ---- Materials ----

type StageMaterialLine = {
  /** `${material}:${sub}`. */
  key: string;
  /** The catalogue id. */
  material: string;
  /** "Cement"; the site's own word first where it has one: "Jelly (aggregate)". */
  name: string;
  /** The size offered first. */
  sub: string;
  /** Every size the catalogue has for it. */
  subs: string[];
  unit: string;
  /** Asked for in this stage so far, this material (any size), sent-back requests left out: "Already ordered this stage". */
  requested: number;
  /** The requests it was asked for in. */
  requestNos: string[];
  /** Which of the stage's lists it is on (Poetry, 19 Dec): Regular or Add-ons. */
  section: "regular" | "addon";
  /** "Keeps about 90 days" for cement, else undefined. */
  keeps?: string;
};

type StageMaterials = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** The open stage. */
  stage: number;
  /** "Stage 1". */
  stageName: string;
  /** "Footing and plinth". */
  work: string;
  /** The stage's Regular list, in order. */
  lines: StageMaterialLine[];
  /** The stage's Add-ons (tools and sundries), in order (Poetry, 19 Dec). */
  addons: StageMaterialLine[];
  /** Material can be needed from this day (today plus the lead days). */
  earliestNeededBy: string;
  leadDays: number;
  /** Requests raised for this stage so far, newest first, site-safe (no vendor, rate or PO money). */
  requests: SiteRequestView[];
};

export type StageOrderLine = { material: string; sub: string; qty: number; section?: "regular" | "addon" | "other" };

export type StageOrderProblem = "not-allowed" | "no-open-stage" | "on-hold" | "empty" | "not-in-list" | "quantity" | "date" | "lead-time";

export const STAGE_ORDER_PROBLEM_WORDS: Record<StageOrderProblem, string> = {
  "not-allowed": "This site is not yours to order for",
  "no-open-stage": "No stage is open",
  "on-hold": "The stage is on hold",
  empty: "Choose a material",
  "not-in-list": "Not on this stage's lists. Ask your Project Manager",
  quantity: "Give a quantity up to 1,00,000",
  date: "Choose the day it is needed",
  "lead-time": `Give procurement at least ${REQUEST_LEAD_DAYS} days`,
};

// ---- The weekly upload ----

/** none: not a site being built, or no stage open (nothing is owed). upcoming: next Saturday. due: today is Saturday and nothing is posted. late: last Saturday's is missing. */
type WeeklyState = "none" | "upcoming" | "due" | "late";

export type WeeklyEntryView = ProgressEntry & {
  projectName: string;
  projectCode: string;
  byName: string;
  /** The Saturday it counts for. */
  week: string;
  /** "Sat 7 Nov". */
  weekWords: string;
  /** Posted on its Saturday. */
  onTime: boolean;
  /** Days after its Saturday it was posted. */
  daysLate: number;
  /** "Stage 4". */
  stageName: string;
  /** "First floor block work". */
  work: string;
  /** Photos in it: drawn tiles and device photos together. */
  photoCount: number;
};

/** One Saturday since the weekly upload began. due: today, not posted yet. late: the last one, missing. missed: an older one never posted. */
export type WeekRow = { week: string; state: "on-time" | "late" | "missed" | "due"; daysLate: number; entryId: string | null };

type WeeklyProgress = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** A site being built: the Saturday upload applies. */
  applies: boolean;
  state: WeeklyState;
  /** The Saturday now wanted: the missed one when late, today when due, the coming one when upcoming. null when it does not apply. */
  dueOn: string | null;
  /** The Saturday after today (today itself on a Saturday with nothing posted). */
  nextSaturday: string;
  daysLate: number;
  /** For the card's corner: "Photos due Sat", "Photos due today", "Photos 4 days late". "" when it does not apply. */
  marker: string;
  /** "Due Sat 14 Nov", "Due today", "4 days late". */
  dueWords: string;
  tone: Tone;
  /** Newest first. */
  entries: WeeklyEntryView[];
  latest: WeeklyEntryView | null;
  /** Every Saturday since it began, newest first. */
  weeks: WeekRow[];
  /** The stages a week may be posted for: the open one first, then those complete (newest first). */
  stages: number[];
  /** What the form starts from: the open stage and its percent. */
  suggest: { stage: number; percent: number } | null;
  minPhotos: number;
  maxPhotos: number;
};

/** A week as the client sees it: the photos, how far, the remarks, the stage, the day and who. No timings, no scores. */
export type ClientWeek = {
  id: string;
  projectId: ProjectId;
  /** When it was posted. */
  at: string;
  /** The Saturday it is for. */
  week: string;
  /** "Sat 7 Nov". */
  weekWords: string;
  stage: number;
  /** "Stage 4". */
  stageName: string;
  /** "First floor block work". */
  work: string;
  percent: number;
  remarks: string;
  photos: PhotoKind[];
  images: ChatImage[];
  videos: ProgressVideo[];
  by: PersonId;
  byName: string;
  /** "Site engineer", "Project Manager". */
  byTitle: string;
};

// ---- Progress, for the project cards ----

type ProjectProgress = {
  projectId: ProjectId;
  /** 0 to 100 over the whole job: design 15, construction 80, close-out 5. */
  percent: number;
  phase: "draft" | "design" | "construction" | "handed-over";
  /** 0 to 100 inside the phase in hand: the design stages, or the ten construction stages. */
  phasePercent: number;
  /** The stage's own figure, always with its stage: "Stage 4: 55%", "Design: 60%", "Stage 5: payment due", "Handed over". */
  words: string;
  /** The same with no money in it, for the site: "Stage 5: waiting to open". */
  siteWords: string;
  /** The whole project, the same words for staff and client: "42% complete". */
  completeWords: string;
  /** The open stage's figure comes from a weekly upload. */
  reported: boolean;
};

/** A marker for the corner of a project's card. */
type SiteMarker = { kind: "photos" | "stage" | "payment"; words: string; tone: Tone };

// ---- Scores and the team ----

export type SiteScore = {
  personId: PersonId;
  /** 0 to 100: stage timelines (70) plus weekly photos (30). */
  score: number;
  /** 0 to 70: 50 × share of stages on time + 20 × (1 − average days late ÷ SITE_LATE_CAP_DAYS, at least 0). */
  timeline: number;
  /** 0 to 30: 30 × share of Saturdays posted on the day. */
  photos: number;
  band: "good" | "fair" | "low";
  /** "Good", "Fair", "Low". */
  bandWords: string;
  tone: Tone;
  /** Stages complete, or open and past their due date, that fell to this person: he was on the site the day each finished or ran out of days. */
  counted: number;
  onTime: number;
  late: number;
  onTimePercent: number | null;
  /** Over the late ones only; 0 with none. */
  avgDaysLate: number;
  /** Days late in all, over the late ones. */
  daysLate: number;
  /** Saturdays the weekly upload was due on a site they were on that day. */
  weeks: number;
  weeksOnTime: number;
  /** Posted after the Saturday, or not at all. */
  weeksLate: number;
  /** Sites counted: the ones they are on now and any other with a stage or a Saturday of theirs. */
  sites: number;
  /** Short lines for the page: "19 of 20 stages on time", "5 of 6 weeks posted on Saturday". */
  lines: string[];
  formula: string;
};

/** A site as the Project Manager's list shows it. */
type SiteStatus = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  engineers: PersonId[];
  /** "Ravi", "Suresh and Manjunath". */
  engineerWords: string;
  /** The open stage, or null. */
  stage: StageView | null;
  /** The stage that opens next, or null. */
  next: StageView | null;
  /** The board's line: "Stage 4 of 10 · First floor block work". */
  words: string;
  /** The open stage's clock: "Day 17 of 28", "3 days late". "" with no open stage. */
  clockWords: string;
  late: boolean;
  daysLate: number;
  weekly: Pick<WeeklyProgress, "state" | "marker" | "dueWords" | "daysLate" | "dueOn" | "tone">;
  /** The whole job, 0 to 100. */
  percent: number;
  status: "green" | "flag";
  /** "Stage 4 is 3 days late", "Photos 4 days late". Empty when green. */
  reasons: string[];
  markers: SiteMarker[];
};

export type SiteApi = {
  // ---- Who ----
  /** The Project Manager's id. */
  projectManager: PersonId;
  isProjectManager: (person: PersonId) => boolean;
  /** Whether a person may act on a site: the Project Manager on any, a site engineer on the sites they are on. */
  mayActOnSite: (projectId: ProjectId, person: PersonId) => boolean;
  /** The sites being built that a person may act on: every one for the Project Manager. */
  sitesFor: (person: PersonId) => ProjectView[];
  // ---- The board ----
  /** The ten stages of a project; null for a draft with no plan. */
  stageBoard: (projectId: ProjectId) => StageBoard | null;
  /** One stage of the board. */
  stageOf: (projectId: ProjectId, n: number) => StageView | null;
  // ---- Materials ----
  /** The open stage's material list for a site; null when no stage is open. */
  stageMaterials: (projectId: ProjectId) => StageMaterials | null;
  /** What is wrong with an order from the open stage's list, or null. */
  checkStageOrder: (projectId: ProjectId, lines: StageOrderLine[], neededBy: string, by: PersonId) => StageOrderProblem | null;
  /**
   * What is wrong with a request for material the stage's list does not have (the full form,
   * "Other material"), or null: any material and size in the catalogue, but for the open stage
   * only, and for one of its tasks when a task is named. A locked stage takes no request.
   */
  checkOtherOrder: (projectId: ProjectId, lines: StageOrderLine[], neededBy: string, by: PersonId, taskId?: string | null) => StageOrderProblem | null;
  /** Requests not delivered yet that reach a person: procurement on the site, the procurement lead and accounts. */
  requestsReaching: (person: PersonId) => RequestView[];
  // ---- The weekly upload ----
  weeklyProgress: (projectId: ProjectId) => WeeklyProgress;
  /** The weekly entries a client (of that project) or the staff may see, newest first; nothing for anyone else. */
  clientWeekly: (projectId: ProjectId, viewer: PersonId) => ClientWeek[];
  /** What is wrong with a week's upload from this person, or null. Photo sizes and the device's room are the writer's. */
  checkProgress: (projectId: ProjectId, input: ProgressInput, by: PersonId) => ProgressProblem | null;
  // ---- Progress and markers, for the cards ----
  projectProgressView: (projectId: ProjectId) => ProjectProgress;
  /** The corner markers of a project's card: photos due or late, a late stage, a payment due. */
  siteMarkers: (projectId: ProjectId) => SiteMarker[];
  // ---- Scores and the team ----
  /** A person's score as a viewer may see it: null for anyone but the Project Manager and the admin. */
  siteScoreFor: (viewer: PersonId, person: PersonId) => SiteScore | null;
  seesSiteScores: (viewer: PersonId) => boolean;
  /** The sites a person may act on, flagged first. */
  siteStatuses: (person: PersonId) => SiteStatus[];
};

type SiteInput = {
  events: FirmEvent[];
  projects: ProjectView[];
  people: Person[];
  payments: (id: ProjectId) => PaymentStageView[];
  requests: RequestView[];
  /** The live catalogue (deleted items left out). */
  catalogue: CatalogueItem[];
  /** What holds each stage: client changes and orders (none when not given). */
  holds?: (projectId: ProjectId, n: number) => StageHolds;
};

const STATE_WORDS: Record<StageState, string> = { locked: "Locked", open: "Open", complete: "Complete" };
const STATE_COLOUR: Record<StageState, StageColour> = { locked: "grey", open: "green", complete: "orange" };
const STATE_ICON: Record<StageState, StageView["icon"]> = { locked: "lock", open: "hammer", complete: "check" };
const PAYMENT_WORDS: Record<StagePaymentState, string> = {
  received: "Payment received",
  part: "Part paid",
  due: "Payment due",
  "not-due": "Not due yet",
};

/** Whole-job weights: design, the ten stages, inspection and handover. */
const SHARE = { design: 15, construction: 80, closeOut: 5 };

const later = (a: string | null | undefined, b: string | null | undefined): string | null => {
  if (!a) return b ?? null;
  if (!b) return a;
  return a > b ? a : b;
};

const lengthOf = (s: Pick<PlanStageView, "plannedStart" | "plannedEnd">) => daysBetween(s.plannedStart, s.plannedEnd) + 1;

/**
 * A project type's material list for construction stage n as the admin left it (Setup > Stage
 * materials), counting only the changes recorded before event index `before` (every change when
 * omitted). The sample's lists are the same for every type until the admin changes one.
 */
export function stageMaterialsOfType(
  category: CategoryId,
  n: number,
  events: FirmEvent[],
  before: number = events.length,
): { material: string; sub: string; unit: CatalogueUnit; section: "regular" | "addon" }[] {
  const addons = stageAddonPresets(n).map((m) => ({ material: m.material, sub: m.sub, unit: m.unit, section: "addon" as const }));
  let list = [...stagePresets(n).map((m) => ({ material: m.material, sub: m.sub, unit: m.unit, section: "regular" as const })), ...addons];
  events.slice(0, before).forEach((e) => {
    if (e.kind !== "stage-materials.set" || e.category !== category || e.n !== n) return;
    const lines = e.lines.map((l) => ({ material: l.material, sub: l.sub, unit: l.unit, section: l.section === "addon" ? ("addon" as const) : ("regular" as const) }));
    // A list saved before the Add-ons (19 Dec) names no section: it set the Regular list only.
    const older = e.lines.every((l) => l.section === undefined);
    list = older ? [...lines, ...addons] : lines;
  });
  return list;
}

/** A stage's list split into its two parts (Poetry, 19 Dec): Regular and Add-ons. */
export function splitStageMaterials<T extends { section?: "regular" | "addon" }>(list: T[]): { regular: T[]; addons: T[] } {
  return { regular: list.filter((l) => l.section !== "addon"), addons: list.filter((l) => l.section === "addon") };
}

export function deriveSite(input: SiteInput): SiteApi {
  const { events, projects, people, requests, catalogue } = input;
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const entries = progressEntries(events);

  // ---- The board ----
  const boards = new Map<ProjectId, StageBoard | null>();
  const buildBoard = (p: ProjectView): StageBoard | null => {
    const plan = p.plan;
    if (!plan || p.milestones.length === 0) return null;
    const pays = input.payments(p.id);
    const milestones = plan.stages.filter((s) => s.milestone !== null).sort((a, b) => (a.milestone ?? 0) - (b.milestone ?? 0));
    if (milestones.length === 0) return null;
    const pre = plan.stages.filter((s) => s.phase === "pre-construction");
    const preDone = pre.length > 0 && pre.every((s) => s.state === "done");
    // The day the last of them finished: stage 1's clock never starts before it, whichever came
    // last (the last sheet approved, the sign-up in full, the handover to site).
    const preDoneOn = pre.reduce<string | null>((latest, s) => later(latest, s.doneOn), null);
    // Everything before construction is done but the sign-up advance, still to come in full: it
    // is money that holds stage 1 then, not the design.
    const preLeft = plan.tasks.filter((t) => pre.some((s) => s.id === t.stage) && t.state !== "done");
    const signUpHolds = !preDone && preLeft.length > 0 && preLeft.every((t) => t.instalment === 0);
    const paidOnOf = (n: number): string | null => plan.tasks.find((t) => t.instalment === n && t.state === "done")?.doneOn ?? null;
    const doneBy = (n: number) => events.find((e) => e.kind === "stage.done" && e.projectId === p.id && e.n === n)?.by ?? null;

    // Stage 1 follows the design: every stage before construction done (or, on an older site, work already begun).
    let beforeComplete = preDone || milestones[0].state !== "upcoming";
    let beforeDoneOn: string | null = preDone ? preDoneOn : null;
    let nextMarked = false;
    const stages: StageView[] = milestones.map((s) => {
      const n = s.milestone ?? 0;
      const pay = pays.find((x) => x.n === n);
      const paidOn = paidOnOf(n);
      // What opens it: procurement's green signal once the instalment is in full (Poetry, 19 Dec),
      // or (a house brought in while being built) the stage in hand as it joined, already open
      // whatever its instalment says (F29).
      const gateOn = s.clearedOn ?? s.openedBefore;
      const awaitingSignal = !!paidOn && !gateOn;
      const complete = s.state === "done";
      const state: StageState = complete ? "complete" : gateOn && beforeComplete ? "open" : "locked";
      const signUp = n === 1 && state === "locked" && !beforeComplete && signUpHolds;
      const lockedBy = {
        payment: state === "locked" && ((!gateOn && !awaitingSignal) || signUp),
        stageBefore: state === "locked" && !beforeComplete && !signUp,
        signUp,
        signal: state === "locked" && awaitingSignal && !signUp,
      };
      const paymentState: StagePaymentState = !pay
        ? "not-due"
        : pay.state === "paid"
          ? "received"
          : pay.received > 0
            ? "part"
            : pay.state === "work-done" || pay.state === "due" || pay.state === "client-paid"
              ? "due"
              : "not-due";
      const paymentDue = state === "locked" && (paymentState === "due" || paymentState === "part");
      const before = n === 1 ? "the design is approved" : `stage ${n - 1} is complete`;
      // The site's words never name the instalment: the stage before, or only "Waiting on the office".
      const siteLockWords = state !== "locked" ? "" : lockedBy.stageBefore ? (n === 1 ? "Opens after the design" : `Opens after stage ${n - 1}`) : "Waiting on the office";
      const lockWords =
        state !== "locked"
          ? ""
          : lockedBy.signal
            ? lockedBy.stageBefore
              ? `Paid · opens after ${n === 1 ? "the design" : `stage ${n - 1}`} and procurement's green signal`
              : "Paid · waiting for procurement's green signal"
          : lockedBy.payment && lockedBy.stageBefore
            ? n === 1
              ? "Opens after the design and instalment 1"
              : `Opens after stage ${n - 1} and instalment ${n}`
            : lockedBy.signUp
              ? paidOn
                ? "Opens when the sign-up is received"
                : "Opens when the sign-up and instalment 1 are received"
              : lockedBy.payment
                ? `Opens when instalment ${n} is received`
                : `Opens when ${before}`;
      const next = state === "locked" && !nextMarked;
      if (next) nextMarked = true;

      // The clock: it starts the day the stage unlocked, and runs for the stage's planned days.
      // On a project brought in already being built (portalFrom), a stage unlocked before it
      // joined starts no earlier than the plan laid for it, and a stage it finished before then
      // (no completion marked here) was never timed: never late, and out of the delay score.
      const days = lengthOf(s);
      const unlocked = state === "locked" ? null : (later(gateOn, beforeDoneOn) ?? s.startedOn ?? s.plannedStart);
      const startedOn = unlocked && p.portalFrom && unlocked < p.portalFrom ? later(unlocked, s.plannedStart) : unlocked;
      // Client changes hold the stage at the client's side: its due date moves later by those days (D12).
      // So do the days it is held for the office (the architect's revised drawing after a change
      // cleared, stop, hold and pause orders): the clock stops whenever the site may not work.
      const holds = input.holds?.(p.id, n) ?? { changes: [], orders: [] };
      const completedOn = complete ? (s.doneOn ?? null) : null;
      const customerDays = customerDaysOf(holds.changes, startedOn);
      const officeSpans = [
        ...holds.changes
          .filter((c) => c.clearedOn !== null && (c.toRevise || c.revisedOn !== null))
          .map((c) => ({ raisedOn: c.clearedOn as string, clearedOn: c.revisedOn })),
        ...(holds.orderSpans ?? []).map((o) => ({ raisedOn: o.from, clearedOn: o.to })),
      ];
      const officeDays =
        officeSpans.length === 0 ? 0 : Math.max(0, customerDaysOf([...holds.changes, ...officeSpans], startedOn, completedOn ?? today()) - customerDays);
      const dueOn = startedOn ? addDays(startedOn, days + customerDays + officeDays) : null;
      const beforePortal = complete && !!p.portalFrom && (!doneBy(n) || (!!completedOn && completedOn < p.portalFrom));
      const daysLeft = state === "open" && dueOn ? daysBetween(today(), dueOn) : null;
      const late = daysLeft !== null && daysLeft < 0;
      const daysLate = beforePortal
        ? 0
        : late
          ? -(daysLeft ?? 0)
          : complete && dueOn && completedOn
            ? Math.max(0, daysBetween(dueOn, completedOn))
            : 0;
      const dayOf = state === "open" && startedOn && !late ? Math.min(days, Math.max(1, daysBetween(startedOn, today()))) : null;
      const clock: StageClock =
        state === "locked"
          ? "waiting"
          : state === "complete"
            ? daysLate > 0
              ? "finished-late"
              : "on-time"
            : late
              ? "late"
              : daysLeft === 0
                ? "due-today"
                : "running";
      const lateWords = `${dayCount(daysLate)} late`;
      const clockWords =
        clock === "waiting"
          ? dayCount(days)
          : clock === "on-time"
            ? "On time"
            : clock === "finished-late" || clock === "late"
              ? lateWords
              : clock === "due-today"
                ? "Due today"
                : `Day ${dayOf} of ${days}`;
      const dueWords =
        state !== "open" || daysLeft === null
          ? ""
          : late
            ? lateWords
            : daysLeft === 0
              ? "Due today"
              : daysLeft === 1
                ? "Due tomorrow"
                : `Due in ${daysLeft} days`;
      const begun = complete || !!s.startedOn || s.percent > 0 || entries.some((e) => e.projectId === p.id && e.stage === n);
      // What opened it last: the payment (it came in on or after the day the stage before was complete), or that stage.
      const openedBy: StageView["openedBy"] = state !== "open" ? null : gateOn && (!beforeDoneOn || gateOn >= beforeDoneOn) ? "payment" : "stage";

      const openChanges = holds.changes.filter((c) => c.open);
      const customerHeld = openChanges.some((c) => !c.toRevise);
      // An order never holds a stage already complete (audit F57): older records may hold one.
      const stopped = complete ? undefined : holds.orders.find((o) => o.kind === "stop" || o.kind === "hold");
      const pausedBy = complete ? undefined : holds.orders.find((o) => o.kind === "pause");
      const onHold = openChanges.length > 0 || !!stopped;
      const holdBy: StageView["holdBy"] = customerHeld ? "customer" : openChanges.length > 0 ? "architect" : stopped || pausedBy ? "order" : null;
      const holdWords = customerHeld
        ? state === "open"
          ? `On hold · ${customerDays > 0 ? dayCount(customerDays) : "since today"} at the client's request`
          : "Client change waiting"
        : openChanges.length > 0
          ? "On hold · waiting for the revised drawing"
          : stopped
            ? `On hold · ${stopped.kind === "stop" ? "stop" : "hold"} order`
            : pausedBy
              ? "Paused"
              : "";
      const view: StageView = {
        projectId: p.id,
        n,
        name: `Stage ${n}`,
        work: s.short,
        label: STAGE_LABELS[n] ?? s.short,
        state,
        stateWords: STATE_WORDS[state],
        colour: STATE_COLOUR[state],
        icon: STATE_ICON[state],
        canOpen: state === "open",
        lockedBy,
        lockWords,
        next,
        statusWords: paymentDue ? "Payment due" : STATE_WORDS[state],
        payment: {
          n,
          label: pay?.instalmentLabel ?? `Instalment ${n}`,
          amount: pay?.amount ?? 0,
          total: pay?.total ?? 0,
          received: pay?.received ?? 0,
          outstanding: pay?.outstanding ?? 0,
          state: paymentState,
          words: PAYMENT_WORDS[paymentState],
          dueOn: pay?.expectedDueDate ?? s.plannedStart,
          paidOn,
        },
        paymentDue,
        percent: complete ? 100 : state === "open" ? s.percent : 0,
        reported: state === "open" && s.reported,
        openedBy,
        begun,
        days,
        startedOn,
        dueOn,
        completedOn,
        completedBy: complete ? doneBy(n) : null,
        beforePortal,
        dayOf,
        daysLeft,
        daysLate,
        late,
        clock,
        clockWords,
        dueWords,
        plannedStart: s.plannedStart,
        plannedEnd: s.plannedEnd,
        siteLockWords,
        // A stage still to come is not "On hold": a change on it holds it when it opens, and its
        // lock words say what it waits for ("Opens after stage 4").
        siteStatusWords:
          state === "complete"
            ? STATE_WORDS.complete
            : state === "locked"
              ? siteLockWords || "Waiting on the office"
              : onHold
                ? "On hold"
                : pausedBy
                  ? "Paused"
                  : STATE_WORDS[state],
        customerDays,
        officeDays,
        onHold,
        paused: !!pausedBy,
        holdDays: customerDays,
        holdBy,
        holdWords,
      };
      beforeComplete = complete;
      beforeDoneOn = complete ? (s.doneOn ?? null) : null;
      return view;
    });

    const open = stages.find((s) => s.state === "open") ?? null;
    const next = stages.find((s) => s.next) ?? null;
    const complete = stages.filter((s) => s.state === "complete").length;
    const totalDays = stages.reduce((sum, s) => sum + s.days, 0);
    const builtDays = stages.reduce((sum, s) => sum + (s.state === "complete" ? s.days : s.state === "open" ? (s.days * s.percent) / 100 : 0), 0);
    const words = open
      ? `Stage ${open.n} of ${stages.length} · ${open.work}`
      : next
        ? `Stage ${next.n} locked · ${next.paymentDue ? "Payment due" : next.lockWords}`
        : `All ${stages.length} stages complete`;
    const siteWords = open
      ? `Stage ${open.n} of ${stages.length} · ${open.onHold ? "On hold" : open.paused ? "Paused" : open.work}`
      : next
        ? `Stage ${next.n} · ${next.siteLockWords}`
        : `All ${stages.length} stages complete`;
    return {
      projectId: p.id,
      projectName: p.name,
      projectCode: p.code,
      stages,
      open,
      next,
      complete,
      percent: totalDays > 0 ? Math.round((builtDays / totalDays) * 100) : 0,
      words,
      siteWords,
    };
  };
  const stageBoard = (projectId: ProjectId): StageBoard | null => {
    if (boards.has(projectId)) return boards.get(projectId) ?? null;
    const p = projectOf(projectId);
    const board = p ? buildBoard(p) : null;
    boards.set(projectId, board);
    return board;
  };
  const stageOf = (projectId: ProjectId, n: number) => stageBoard(projectId)?.stages.find((s) => s.n === n) ?? null;

  // ---- Who ----
  const isActive = (id: PersonId) => !!personOf(id)?.active;
  const mayAct = (projectId: ProjectId, person: PersonId) => mayActOnSite(projectOf(projectId), personOf(person), isActive);
  const building = projects.filter((p) => p.phase === "building");
  const sitesFor = (person: PersonId): ProjectView[] => {
    const me = personOf(person);
    return building.filter((p) => mayActOnSite(p, me, isActive));
  };

  // ---- Materials ----
  const lineOf = (material: string, sub: string, section: "regular" | "addon" = "regular"): StageMaterialLine | null => {
    const item = catalogue.find((c) => c.id === material);
    if (!item) return null;
    return {
      key: `${material}:${sub}`,
      material,
      name: SITE_MATERIAL_WORDS[material] ? `${SITE_MATERIAL_WORDS[material]} (${item.name.toLowerCase()})` : item.name,
      sub: item.subs.includes(sub) ? sub : (item.usual ?? item.subs[0] ?? sub),
      subs: [...item.subs],
      unit: item.unit,
      requested: 0,
      requestNos: [],
      section,
      ...(KEEPS_WORDS[material] ? { keeps: KEEPS_WORDS[material] } : {}),
    };
  };
  // A project orders from its type's list as it stood when the project opened (Setup > Stage
  // materials changes reach projects opened later, never the ones running).
  const openedAt = (projectId: ProjectId): number => {
    const i = events.findIndex((e) => (e.kind === "workspace.opened" || e.kind === "project.added") && (e.kind === "workspace.opened" ? e.projectId : e.project.id) === projectId);
    return i < 0 ? 0 : i;
  };
  const stageMaterialList = (projectId: ProjectId, n: number): StageMaterialLine[] =>
    stageMaterialsOfType(projectOf(projectId)?.category ?? "city-villa", n, events, openedAt(projectId))
      .map((m) => lineOf(m.material, m.sub, m.section))
      .filter((line): line is StageMaterialLine => line !== null);
  const stageMaterials = (projectId: ProjectId): StageMaterials | null => {
    const board = stageBoard(projectId);
    const open = board?.open;
    if (!board || !open) return null;
    const mine = requests.filter((r) => r.projectId === projectId && r.n === open.n).sort((a, b) => b.at.localeCompare(a.at));
    // "Already ordered this stage": every request for the material but those sent back, at the quantity approved.
    const counted = mine.filter((r) => r.approval !== "returned");
    const withAsked = (line: StageMaterialLine): StageMaterialLine => {
      const asked = counted.filter((r) => r.lines.some((l) => l.material === line.material));
      return {
        ...line,
        requested: asked.reduce((sum, r) => sum + r.lines.filter((l) => l.material === line.material).reduce((a, l) => a + (r.approvedQty[l.id] ?? l.qty), 0), 0),
        requestNos: asked.map((r) => r.no),
      };
    };
    const { regular, addons } = splitStageMaterials(stageMaterialList(projectId, open.n).map(withAsked));
    return {
      projectId,
      projectName: board.projectName,
      projectCode: board.projectCode,
      stage: open.n,
      stageName: open.name,
      work: open.work,
      lines: regular,
      addons,
      earliestNeededBy: addDays(today(), REQUEST_LEAD_DAYS),
      leadDays: REQUEST_LEAD_DAYS,
      requests: mine.map(siteRequestView),
    };
  };
  // Poetry, 19 Dec: a site engineer orders only his stage's Regular and Add-on items (any size the
  // catalogue has of them); the house's Project Manager may add anything in the catalogue
  // ("Something else"). Never on a stage on hold; at most 1,00,000 of a line.
  const checkStageOrder = (projectId: ProjectId, lines: StageOrderLine[], neededBy: string, by: PersonId): StageOrderProblem | null => {
    if (!mayAct(projectId, by)) return "not-allowed";
    const list = stageMaterials(projectId);
    if (!list) return "no-open-stage";
    if (stageOf(projectId, list.stage)?.onHold) return "on-hold";
    if (lines.length === 0) return "empty";
    const manager = isProjectManager(by);
    for (const line of lines) {
      const listed = [...list.lines, ...list.addons].find((l) => l.material === line.material);
      const offered = listed ?? (manager ? lineOf(line.material, line.sub) : null);
      if (!offered || !offered.subs.includes(line.sub)) return "not-in-list";
      if (typeof line.qty !== "number" || !Number.isFinite(line.qty) || line.qty <= 0 || line.qty > 100000) return "quantity";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(neededBy)) return "date";
    if (daysBetween(today(), neededBy) < REQUEST_LEAD_DAYS) return "lead-time";
    return null;
  };
  const checkOtherOrder = (projectId: ProjectId, lines: StageOrderLine[], neededBy: string, by: PersonId, taskId?: string | null): StageOrderProblem | null => {
    if (!mayAct(projectId, by)) return "not-allowed";
    const open = stageBoard(projectId)?.open;
    if (!open) return "no-open-stage";
    // A task named must be the open stage's: nothing is asked ahead for a stage still locked.
    if (taskId && projectOf(projectId)?.plan?.tasks.find((t) => t.id === taskId)?.milestone !== open.n) return "no-open-stage";
    if (lines.length === 0) return "empty";
    for (const line of lines) {
      const item = catalogue.find((c) => c.id === line.material);
      if (!item || !item.subs.includes(line.sub)) return "not-in-list";
      if (typeof line.qty !== "number" || !Number.isFinite(line.qty) || line.qty <= 0) return "quantity";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(neededBy)) return "date";
    if (daysBetween(today(), neededBy) < REQUEST_LEAD_DAYS) return "lead-time";
    return null;
  };
  // Procurement leads the buying (a senior on the Procurement team with nobody over him); accounts hold the finance access.
  const isProcurementLead = (me: Person | undefined) => !!me && me.role === "finance" && me.senior && !me.lead && me.teams.includes("Procurement");
  const isAccounts = (me: Person | undefined) => !!me && me.role === "finance" && me.access.includes("finance");
  const requestsReaching = (person: PersonId): RequestView[] => {
    const me = personOf(person);
    if (!me || !me.active || me.role !== "finance") return [];
    const all = isProcurementLead(me) || isAccounts(me);
    // Only requests the house's Project Manager has checked (Poetry, 19 Dec): procurement never sees one unchecked.
    return requests
      .filter((r) => !r.queued && r.approval === "approved" && r.status !== "Delivered" && (all || r.procurement.includes(person) || (projectOf(r.projectId)?.team.procurement ?? []).includes(person)))
      .sort((a, b) => b.at.localeCompare(a.at));
  };

  // ---- The weekly upload ----
  const weeklyCache = new Map<ProjectId, WeeklyProgress>();
  const weeklyProgress = (projectId: ProjectId): WeeklyProgress => {
    const cached = weeklyCache.get(projectId);
    if (cached) return cached;
    const p = projectOf(projectId);
    const board = stageBoard(projectId);
    const firstStart = board?.stages[0]?.startedOn ?? null;
    // From the final inspection on, the building is done: no more weekly photos are asked for.
    const applies = !!p && p.phase === "building" && !p.inspectedOn && !!board && !!firstStart;
    // Weeks are owed from the first Saturday the upload applied, the site's start, and (for a
    // running project brought in here) the day it joined the portal, whichever is latest.
    const from = saturdayOnOrAfter(later(later(seedRecords().progressFrom, firstStart), p?.portalFrom) ?? today());
    const mine = entries.filter((e) => e.projectId === projectId);
    const views: WeeklyEntryView[] = mine
      .map((e) => {
        const on = datePart(e.at);
        const week = saturdayOnOrBefore(on);
        const stage = board?.stages.find((s) => s.n === e.stage);
        return {
          ...e,
          projectName: p?.name ?? projectId,
          projectCode: p?.code ?? "",
          byName: personOf(e.by)?.name ?? e.by,
          week,
          weekWords: shortWeekdayDate(week),
          onTime: on === week,
          daysLate: daysBetween(week, on),
          stageName: `Stage ${e.stage}`,
          work: stage?.work ?? STAGE_LABELS[e.stage] ?? "",
          photoCount: e.photos.length + e.images.length,
        };
      })
      .reverse();
    const last = saturdayOnOrBefore(today());
    // Photos are owed only for a Saturday on which a stage was open (audit F16): between stages,
    // and after stage 10, the work may not move, so nothing is asked for and nothing counts
    // against the engineer. A week posted anyway still shows.
    const openOn = (day: string) =>
      (board?.stages ?? []).some((s) => s.startedOn !== null && s.startedOn <= day && (s.completedOn === null || s.completedOn >= day));
    // Nor for a Saturday on which the stage open was on hold (Poetry, 19 Dec): nothing may be
    // posted on a held stage, so a held week is never owed and never counts against the engineer.
    const heldOn = (day: string) =>
      (board?.stages ?? []).some((s) => {
        if (s.startedOn === null || s.startedOn > day || (s.completedOn !== null && s.completedOn < day)) return false;
        const holds = input.holds?.(projectId, s.n) ?? { changes: [], orders: [] };
        const spans = [
          ...holds.changes.map((c) => ({ from: c.raisedOn, to: c.open ? null : (c.revisedOn ?? c.clearedOn) })),
          ...(holds.orderSpans ?? holds.orders.map((o) => ({ ...o, from: o.since, to: null }))).filter((o) => o.kind !== "pause").map((o) => ({ from: o.from, to: o.to })),
        ];
        return spans.some((h) => h.from <= day && (h.to === null || h.to > day));
      });
    const owedOn = (day: string) => openOn(day) && !heldOn(day);
    const weeks: WeekRow[] = [];
    if (applies) {
      for (let week = last; week >= from; week = addDays(week, -7)) {
        const first = [...views].reverse().find((v) => v.week === week);
        if (first) weeks.push({ week, state: first.onTime ? "on-time" : "late", daysLate: first.daysLate, entryId: first.id });
        else if (!owedOn(week)) continue;
        else if (week === today()) weeks.push({ week, state: "due", daysLate: 0, entryId: null });
        else if (week === last) weeks.push({ week, state: "late", daysLate: daysBetween(week, today()), entryId: null });
        else weeks.push({ week, state: "missed", daysLate: 7, entryId: null });
      }
    }
    const open = board?.open ?? null;
    const postedLast = views.some((v) => v.week === last);
    const owedLast = last >= from && !postedLast && owedOn(last);
    // While the open stage is on hold nothing is asked for: the photos cannot be posted.
    const state: WeeklyState = !applies || open?.onHold ? "none" : owedLast ? (last === today() ? "due" : "late") : open ? "upcoming" : "none";
    const coming = last < from ? from : addDays(last, 7);
    const dueOn = state === "none" ? null : state === "upcoming" ? coming : last;
    const daysLate = state === "late" ? daysBetween(last, today()) : 0;
    const stages = board ? [...(open ? [open.n] : []), ...board.stages.filter((s) => s.state === "complete").map((s) => s.n).reverse()] : [];
    const result: WeeklyProgress = {
      projectId,
      projectName: p?.name ?? projectId,
      projectCode: p?.code ?? "",
      applies,
      state,
      dueOn,
      nextSaturday: state === "due" ? today() : coming,
      daysLate,
      marker: state === "upcoming" ? "Photos due Sat" : state === "due" ? "Photos due today" : state === "late" ? `Photos ${dayCount(daysLate)} late` : "",
      dueWords: state === "upcoming" ? `Due ${shortWeekdayDate(coming)}` : state === "due" ? "Due today" : state === "late" ? `${dayCount(daysLate)} late` : "",
      tone: state === "late" ? "late" : state === "due" ? "waiting" : state === "upcoming" ? "progress" : "locked",
      entries: views,
      latest: views[0] ?? null,
      weeks,
      stages,
      suggest: open ? { stage: open.n, percent: open.percent } : null,
      minPhotos: PROGRESS_MIN_PHOTOS,
      maxPhotos: PROGRESS_MAX_PHOTOS,
    };
    weeklyCache.set(projectId, result);
    return result;
  };
  const checkProgress = (projectId: ProjectId, progress: ProgressInput, by: PersonId): ProgressProblem | null => {
    if (!mayAct(projectId, by)) return "not-allowed";
    const weekly = weeklyProgress(projectId);
    if (!weekly.applies || weekly.stages.length === 0) return "no-site";
    const complete = (stageBoard(projectId)?.stages ?? []).filter((s) => s.state === "complete").map((s) => s.n);
    // Nothing is posted on a stage on hold (Poetry, 19 Dec).
    if (typeof progress.stage === "number" && stageOf(projectId, progress.stage)?.onHold) return "on-hold";
    return checkProgressInput(progress, weekly.stages, complete);
  };
  /** Her houses are decided by who she is, not her name (client-match.ts). */
  const isClientOf = (projectId: ProjectId, person: PersonId): boolean => {
    const p = projectOf(projectId);
    return !!p && isClientOfHouse(p, personOf(person));
  };
  const clientWeekly = (projectId: ProjectId, viewer: PersonId): ClientWeek[] => {
    const me = personOf(viewer);
    if (!me || (me.role === "client" && !isClientOf(projectId, viewer))) return [];
    return weeklyProgress(projectId).entries.map((e) => ({
      id: e.id,
      projectId,
      at: e.at,
      week: e.week,
      weekWords: e.weekWords,
      stage: e.stage,
      stageName: e.stageName,
      work: e.work,
      percent: e.percent,
      remarks: e.remarks,
      photos: e.photos,
      images: e.images,
      videos: e.videos,
      by: e.by,
      byName: e.byName,
      byTitle: personOf(e.by)?.title ?? "",
    }));
  };

  // ---- Progress, for the cards ----
  const progressCache = new Map<ProjectId, ProjectProgress>();
  const projectProgressView = (projectId: ProjectId): ProjectProgress => {
    const cached = progressCache.get(projectId);
    if (cached) return cached;
    const p = projectOf(projectId);
    const plan = p?.plan ?? null;
    const board = stageBoard(projectId);
    let result: ProjectProgress;
    if (!p || !plan || p.phase === "draft") {
      result = { projectId, percent: 0, phase: "draft", phasePercent: 0, words: "Not started", siteWords: "Not started", completeWords: completeWords(0), reported: false };
    } else if (p.phase === "handed-over") {
      result = { projectId, percent: 100, phase: "handed-over", phasePercent: 100, words: "Handed over", siteWords: "Handed over", completeWords: completeWords(100), reported: false };
    } else {
      // Each group of stages by its planned days, a stage under way by its own percent.
      const share = (list: PlanStageView[]) => {
        const total = list.reduce((sum, s) => sum + lengthOf(s), 0);
        const done = list.reduce((sum, s) => sum + (s.state === "done" ? lengthOf(s) : (lengthOf(s) * s.percent) / 100), 0);
        return total > 0 ? done / total : 0;
      };
      const design = share(plan.stages.filter((s) => s.phase === "pre-construction"));
      const build = board ? board.percent / 100 : 0;
      const close = share(plan.stages.filter((s) => s.phase === "close-out"));
      const percent = Math.max(0, Math.min(100, Math.round(SHARE.design * design + SHARE.construction * build + SHARE.closeOut * close)));
      const constructing = p.phase === "building" || (board?.complete ?? 0) > 0 || !!board?.open;
      const open = board?.open ?? null;
      // All ten stages complete: the close-out step in hand, not "Building".
      const built = !!board && board.stages.length > 0 && board.complete === board.stages.length;
      const closing = built ? (p.inspectedOn ? "Handover" : "Final inspection") : "Building";
      result = constructing
        ? {
            projectId,
            percent,
            phase: "construction",
            phasePercent: board?.percent ?? 0,
            words: open
              ? stageFigure(open.n, open.percent)
              : board?.next
                ? `${stageName(board.next.n)}: ${board.next.statusWords.toLowerCase()}`
                : closing,
            siteWords: open
              ? stageFigure(open.n, open.percent)
              : board?.next
                ? `${stageName(board.next.n)}: ${board.next.siteStatusWords.toLowerCase()}`
                : closing,
            completeWords: completeWords(percent),
            reported: !!open?.reported,
          }
        : {
            projectId,
            percent,
            phase: "design",
            phasePercent: Math.round(design * 100),
            words: `Design: ${Math.round(design * 100)}%`,
            siteWords: `Design: ${Math.round(design * 100)}%`,
            completeWords: completeWords(percent),
            reported: false,
          };
    }
    progressCache.set(projectId, result);
    return result;
  };

  const siteMarkers = (projectId: ProjectId): SiteMarker[] => {
    const board = stageBoard(projectId);
    const weekly = weeklyProgress(projectId);
    const out: SiteMarker[] = [];
    if (weekly.applies && weekly.marker) out.push({ kind: "photos", words: weekly.marker, tone: weekly.tone });
    if (projectOf(projectId)?.phase !== "building" || !board) return out;
    if (board.open?.late) out.push({ kind: "stage", words: `Stage ${board.open.n} · ${board.open.clockWords}`, tone: "late" });
    if (!board.open && board.next?.paymentDue) out.push({ kind: "payment", words: "Payment due", tone: "waiting" });
    return out;
  };

  // ---- Who was on a site, by day ----
  // The site engineers of each project as they changed: a site handed down (project.delegated)
  // or a member added to it. Worked back from the team as it stands, oldest first; "" is the
  // team before any change. A stage and a Saturday count for whoever was on the site that day,
  // so handing a site on never moves its history to the engineer who takes it over.
  const teamSteps = new Map<ProjectId, { from: string; engineers: PersonId[] }[]>();
  for (const p of projects) {
    let list = [...p.team.engineers];
    const steps: { from: string; engineers: PersonId[] }[] = [];
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.kind === "project.delegated" && e.projectId === p.id && e.line === "site") {
        steps.unshift({ from: datePart(e.at), engineers: list });
        list = [...e.was];
      } else if (e.kind === "member.added" && e.team === "Site" && e.sites.includes(p.id) && list.includes(e.personId)) {
        steps.unshift({ from: datePart(e.at), engineers: list });
        list = list.filter((id) => id !== e.personId);
      }
    }
    steps.unshift({ from: "", engineers: list });
    teamSteps.set(p.id, steps);
  }
  /** The site engineers on a project at the end of a day. */
  const engineersOn = (projectId: ProjectId, date: string): PersonId[] => {
    let found: PersonId[] = [];
    for (const step of teamSteps.get(projectId) ?? []) if (step.from <= date) found = step.engineers;
    return found;
  };

  // ---- Scores ----
  const scoreCache = new Map<PersonId, SiteScore>();
  const siteScore = (person: PersonId): SiteScore => {
    const cached = scoreCache.get(person);
    if (cached) return cached;
    const live = projects.filter((p) => p.phase !== "draft");
    // Stages complete (late or not by their clock), or open and past their due date. Each counts
    // for whoever was on the site the day it finished, or the day its time ran out if that came first.
    const countedBy = live.map((p) =>
      (stageBoard(p.id)?.stages ?? []).filter((s) => {
        if ((s.state !== "complete" && !s.late) || s.beforePortal) return false;
        const finished = s.state === "complete" ? s.completedOn : null;
        const day = finished && s.dueOn ? (finished < s.dueOn ? finished : s.dueOn) : (finished ?? s.dueOn ?? today());
        return engineersOn(p.id, day).includes(person);
      }),
    );
    // Saturdays the upload was due, each for whoever was on the site that Saturday.
    const weeksBy = live.map((p) => weeklyProgress(p.id).weeks.filter((w) => w.state !== "due" && engineersOn(p.id, w.week).includes(person)));
    const counted = countedBy.flat();
    const lateDays = counted.map((s) => s.daysLate).filter((n) => n > 0);
    const onTime = counted.length - lateDays.length;
    const share = counted.length === 0 ? 1 : onTime / counted.length;
    const daysLate = lateDays.reduce((a, b) => a + b, 0);
    const avgDaysLate = lateDays.length === 0 ? 0 : daysLate / lateDays.length;
    const timeline = Math.round(50 * share + 20 * Math.max(0, 1 - avgDaysLate / SITE_LATE_CAP_DAYS));
    const weeks = weeksBy.flat();
    const weeksOnTime = weeks.filter((w) => w.state === "on-time").length;
    const weekShare = weeks.length === 0 ? 1 : weeksOnTime / weeks.length;
    const photos = Math.round(30 * weekShare);
    const score = Math.max(0, Math.min(100, timeline + photos));
    const band: SiteScore["band"] = score >= 80 ? "good" : score >= 60 ? "fair" : "low";
    const lines: string[] = [];
    if (counted.length > 0) lines.push(`${onTime} of ${counted.length} stages on time`);
    if (lateDays.length > 0) lines.push(`Late by ${Math.round(avgDaysLate * 10) / 10} days on average`);
    if (weeks.length > 0) lines.push(`${weeksOnTime} of ${weeks.length} weeks posted on Saturday`);
    const result: SiteScore = {
      personId: person,
      score,
      timeline,
      photos,
      band,
      bandWords: band === "good" ? "Good" : band === "fair" ? "Fair" : "Low",
      tone: band === "good" ? "done" : band === "fair" ? "waiting" : "late",
      counted: counted.length,
      onTime,
      late: lateDays.length,
      onTimePercent: counted.length === 0 ? null : Math.round(share * 100),
      avgDaysLate: Math.round(avgDaysLate * 10) / 10,
      daysLate,
      weeks: weeks.length,
      weeksOnTime,
      weeksLate: weeks.length - weeksOnTime,
      sites: live.filter((p, i) => p.team.engineers.includes(person) || countedBy[i].length > 0 || weeksBy[i].length > 0).length,
      lines,
      formula: `Timelines 70: 50 × share of stages finished within their days + 20 × (1 − average days late ÷ ${SITE_LATE_CAP_DAYS}). Photos 30: share of Saturdays posted on the day.`,
    };
    scoreCache.set(person, result);
    return result;
  };
  const seesScores = (viewer: PersonId) => seesSiteScores(personOf(viewer));

  // ---- The Project Manager's lists ----
  const siteStatus = (projectId: ProjectId): SiteStatus | null => {
    const p = projectOf(projectId);
    const board = stageBoard(projectId);
    if (!p || !board) return null;
    const weekly = weeklyProgress(projectId);
    const open = board.open;
    const reasons: string[] = [];
    if (open?.late) reasons.push(`Stage ${open.n} is ${open.clockWords}`);
    if (open?.onHold) reasons.push(`Stage ${open.n} ${open.holdWords.charAt(0).toLowerCase()}${open.holdWords.slice(1)}`);
    if (weekly.state === "late") reasons.push(weekly.marker);
    const names = p.team.engineers.map(firstOf);
    return {
      projectId,
      projectName: p.name,
      projectCode: p.code,
      engineers: [...p.team.engineers],
      engineerWords: names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`,
      stage: open,
      next: board.next,
      // The Project Manager's list: the site's words, never a payment.
      words: board.siteWords,
      clockWords: open?.clockWords ?? "",
      late: !!open?.late,
      daysLate: open?.late ? open.daysLate : 0,
      weekly: { state: weekly.state, marker: weekly.marker, dueWords: weekly.dueWords, daysLate: weekly.daysLate, dueOn: weekly.dueOn, tone: weekly.tone },
      percent: projectProgressView(projectId).percent,
      status: reasons.length > 0 ? "flag" : "green",
      reasons,
      markers: siteMarkers(projectId).filter((m) => m.kind !== "payment"),
    };
  };
  const flaggedFirst = (a: SiteStatus, b: SiteStatus) =>
    Number(b.status === "flag") - Number(a.status === "flag") || b.daysLate - a.daysLate || a.projectName.localeCompare(b.projectName);
  const siteStatuses = (person: PersonId): SiteStatus[] =>
    sitesFor(person)
      .map((p) => siteStatus(p.id))
      .filter((s): s is SiteStatus => s !== null)
      .sort(flaggedFirst);

  return {
    projectManager: postHolderId("projectManager") ?? "",
    isProjectManager: (person) => isProjectManager(person),
    mayActOnSite: mayAct,
    sitesFor,
    stageBoard,
    stageOf,
    stageMaterials,
    checkStageOrder,
    checkOtherOrder,
    requestsReaching,
    weeklyProgress,
    clientWeekly,
    checkProgress,
    projectProgressView,
    siteMarkers,
    siteScoreFor: (viewer, person) => (seesScores(viewer) ? siteScore(person) : null),
    seesSiteScores: seesScores,
    siteStatuses,
  };
}

/**
 * "Site photos, Sat 7 Nov: Stage 4, first floor block work. Stage 4: 55%. 6 new photos.", the
 * thread's line for a week posted (the client reads it, so it names no staff screen). It names
 * the day it was posted, as the client's screens do, so a post made mid-week never reads as
 * last Saturday's. The stage's figure always names its stage.
 */
export function weekPostedWords(stage: number, work: string, percent: number, photos: number, at: string): string {
  const lower = work ? `${work.charAt(0).toLowerCase()}${work.slice(1)}` : "";
  return `Site photos, ${shortWeekdayDate(datePart(at))}: ${stageName(stage)}${lower ? `, ${lower}` : ""}. ${stageFigure(stage, percent)}. ${photos} new ${photos === 1 ? "photo" : "photos"}.`;
}

// ---- The phone's stage strip (step 1, D8) ----

/** One dot of the strip: its number, its state as a word and an icon (never colour alone), and its accessible name. */
type StageDot = {
  n: number;
  state: StageState;
  /** "tick" on a complete stage, "lock" on a locked one, none on the open one (its number shows). */
  mark: "tick" | "lock" | null;
  /** "Stage 4, open, day 17 of 28", "Stage 3, complete, on time", "Stage 5, locked, opens after stage 4". */
  name: string;
};

/** The strip below 768 px: ten numbered dots and one line under them. */
type StageStrip = {
  projectId: ProjectId;
  dots: StageDot[];
  /** "Stage 5 opens after stage 4" while a stage is open; else what opens next, or "All 10 stages complete". Never a payment (the strip is the site's). */
  line: string;
  /** The strip's own accessible name: "Stages: 3 complete, stage 4 open". */
  name: string;
};

const lowerFirstWord = (text: string) => (text ? `${text.charAt(0).toLowerCase()}${text.slice(1)}` : text);

/** The strip for a site's board: what the phone shows instead of the ten tiles until it is tapped open. */
export function stageStrip(board: StageBoard): StageStrip {
  const dots = board.stages.map((s): StageDot => {
    const what =
      s.state === "complete"
        ? `complete, ${lowerFirstWord(s.clockWords)}`
        : s.state === "open"
          ? `open, ${lowerFirstWord(s.clockWords)}`
          : `locked, ${lowerFirstWord(s.siteLockWords || s.siteStatusWords)}`;
    return { n: s.n, state: s.state, mark: s.state === "complete" ? "tick" : s.state === "locked" ? "lock" : null, name: `${s.name}, ${what}` };
  });
  const next = board.next;
  const line = next
    ? `${next.name} ${lowerFirstWord(next.siteLockWords || next.siteStatusWords)}`
    : board.open
      ? `${board.open.name}, ${lowerFirstWord(board.open.clockWords)}`
      : `All ${board.stages.length} stages complete`;
  const name = `Stages: ${board.complete} complete${board.open ? `, stage ${board.open.n} open` : ""}`;
  return { projectId: board.projectId, dots, line, name };
}
