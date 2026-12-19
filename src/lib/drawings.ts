/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  DRAWING_KINDS,
  FLAG_WORDS,
  LEGACY_DRAWING_IDS,
  type DrawingCommentKind,
  type DrawingEventBody,
  type DrawingFlagKind,
} from "./drawing-data";
import {
  DEFAULT_LEAD_DAYS,
  DEFAULT_PLOT_BAND,
  DRAWING_CATEGORIES,
  DRAWING_HREF,
  DUE_SOON_DAYS,
  dayWords,
  daysFor,
  drawingAssignee,
  drawingStage,
  dueFrom,
  fullBandDays,
  GATE_NOTE,
  leadDaysOf,
  plotBand,
  plotBandOf,
  RECEIVE_WAIT_DAYS,
  RECTIFY_DAYS,
  seedDrawingTemplates,
  sheetOf,
  siteWorkStart,
  stageLabel,
  validTimelineDays,
  workIndex,
  workName,
  type DrawingDiscipline,
  type DrawingTemplate,
  type PlotBandId,
} from "./drawing-schedule";
import type { ProjectView } from "./firm";
import {
  isHeadArchitect,
  mayActOnSite,
  postHolderId,
  postHolders,
  seesArchitectScores,
  type CategoryId,
  type FirmEvent,
  type Person,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { datePart, daysBetween, formatShortDate } from "./format";
import type { Tone } from "./portal";
import { defaultConstructionStart, mondayOf, type PlanAnchors } from "./workflow-plan";
import { workflowStage, workflowTask } from "./workflow-template";
import { today } from "./clock";
import { seedRecords } from "./seed";

// Drawings: every category's list as the admin left it, each project's drawing register
// (generated from its category's list when BD opened it), each drawing's timeline, the
// revisions uploaded and received in the app, engineers' flags and the Head Architect's
// answers, the gate that holds site work until its drawings are received, and each
// architect's score. Pure: worked out from the seed (drawing-data.ts) and the events recorded
// in this tab; today(), never the clock. deriveFirm calls deriveDrawings and puts the API on the
// Firm; screens read it through useFirm().
//
// The clock (Poetry, 4 Dec), stage by stage:
// - A drawing's timeline is its list's days for the project's plot-size band (the band from
//   the plot area BD entered; DEFAULT_PLOT_BAND with `bandMissing` when there is none).
// - The first stage's drawings start the day the design is approved (the plan's Planning &
//   Design stage done: every floor plan and elevation sheet approved), never before the project
//   opened (workspace.opened, or the seeded project's onboarding date); a project with no plan
//   starts at the opening (audit F25). Each later stage's drawings start the day the last
//   drawing of the stage before was first uploaded (never before that stage itself started).
//   Stages with no list drawing are skipped. Until then a drawing "Starts after stage N".
// - Due = start + timeline days. Day 1 is the day after the start; on the due date it is
//   "Due today"; after it, "N days late". An upload after the due date is late by the days between.
// - A sheet the site asked for beyond the list (an extra) runs on its own: it starts the day
//   it was asked for and does not hold the next stage.
// - Lead days only warn that the site work is near: "Needed on site in 5 days".

// ---- Types ----

/** pending: not uploaded. uploaded: the latest revision is not received yet. received: the engineer received the latest revision in the app. */
type DrawingState = "pending" | "uploaded" | "received";

type DrawingRevisionView = {
  rev: number;
  file: string;
  note?: string;
  at: string;
  by: PersonId;
  byName: string;
  receivedAt?: string;
  receivedBy?: PersonId;
  /** The flag this revision corrects. */
  flagId?: string;
};

/**
 * Since 12 Dec the Project Manager flags a drawing straight back to its architect:
 * with-architect: the drawing's architect has to answer, by a new revision or a reply.
 * with-pm: answered, back with the Project Manager to accept or flag again.
 * resolved: accepted. closed: closed as not an error (older records), or flagged again.
 * "with-head" and "with-engineer" are older states no flag takes any more (kept so older
 * screens still read); a flag once waiting on the Head Architect reads with-architect.
 */
export type DrawingFlagState = "with-head" | "with-architect" | "with-engineer" | "with-pm" | "resolved" | "closed";

/** Days before its due date that a drawing not uploaded alerts the site, which may then chase its architect (late ones too). */
export const DRAWING_ALERT_DAYS = 5;

/** The tag on the setting-out drawing, and what it stands for. Setup's list and every drawing row share them. */
export const GFC_TAG = "GFC/GA" as const;
export const GFC_WORDS = "Good for construction, general arrangement";

/** The setting-out drawing: Poetry's S.No 8 ("Working / Setting-Out Drawings"), or any sheet titled setting out. */
export function isSettingOut(d: { sno: number | null; title: string }): boolean {
  return d.sno === 8 || /setting[\s-]*out/i.test(d.title);
}

/** One query, reply or chase on a drawing. */
export type DrawingCommentView = {
  id: string;
  drawingId: string;
  kind: DrawingCommentKind;
  text: string;
  at: string;
  by: PersonId;
  byName: string;
  first: string;
  /** The site (Project Manager and site engineers), the architects, or the office (admin, BD). */
  side: "site" | "architect" | "office";
};

/**
 * A reply to a question someone asked on a drawing, until they have opened the drawing (a
 * drawing.seen of theirs after it) or written on it again. Today tells the asker with it:
 * "Ananya answered on P-201".
 */
export type DrawingAnswerView = {
  /** The reply's comment id. */
  id: string;
  drawingId: string;
  projectId: ProjectId;
  sheet: string;
  /** Who asked, and is told. */
  to: PersonId;
  /** Their question. */
  asked: string;
  text: string;
  at: string;
  by: PersonId;
  byName: string;
  first: string;
};

export type DrawingFlagView = {
  id: string;
  projectId: ProjectId;
  projectName: string;
  drawingId: string;
  sheet: string;
  title: string;
  kind: DrawingFlagKind;
  /** "Error", "Late", "Detail missing". */
  kindWords: string;
  note: string;
  /** The revision it is about; null for a late drawing not uploaded. */
  rev: number | null;
  at: string;
  /** The engineer who raised it. */
  by: PersonId;
  byName: string;
  /** The drawing's architect: the flag counts on their score. */
  architect: PersonId;
  architectName: string;
  state: DrawingFlagState;
  /** "With Vikram", "Ananya to correct", "Suresh to receive", "Corrected", "Not an error". */
  stateWords: string;
  open: boolean;
  /** Who has to act now; null once resolved or closed. */
  waitingOn: PersonId | null;
  waitingOnName: string;
  /** When it reached whoever has it now. */
  since: string;
  /** Whole days with whoever has it now. */
  days: number;
  answer?: { answer: "accept" | "close"; note?: string; at: string; by: PersonId };
  rectifiedRev?: number;
  rectifiedAt?: string;
  resolvedAt?: string;
  /** The architect's reply instead of a new revision. */
  reply?: { note: string; at: string; by: PersonId; byName: string };
  /** Flagged again by the Project Manager after the answer: this one closed, the new one open. */
  reflagged: boolean;
  tone: Tone;
};

export type DrawingView = {
  /** `${projectId}-${itemId}` ("iyer-d04"), or an extra drawing's own id ("dr-iyer-s212"). */
  id: string;
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** The list item ("d04"), or the extra drawing's id. */
  itemId: string;
  /** Poetry's S.No, or null for an extra or an added drawing. */
  sno: number | null;
  sheet: string;
  title: string;
  /** Not on the project type's list: a sheet the site asked for. */
  extra: boolean;
  stage: number;
  /** "Footing". */
  stageName: string;
  /** "Before stage 1 · footing" (drawing-schedule.ts stageLabel). */
  stageLabel: string;
  discipline: DrawingDiscipline;
  /** When to issue, in Poetry's words ("" for an extra). */
  when: string;
  /** The workflow template task it must be received before. */
  before: string;
  /** "Footing", "Ground floor roof slab". */
  beforeName: string;
  /** The construction milestone of that work. */
  milestone: number;
  /** The plan task it opens: `${projectId}-${before}`. */
  planTaskId: string;
  /** The architect who draws it. */
  by: PersonId;
  byName: string;
  /** The Project Head, accountable for it. */
  accountable: PersonId;
  // ---- Its timeline ----
  /** The project's plot-size band. */
  band: PlotBandId;
  /** "2,001 to 3,000 sq ft". */
  bandLabel: string;
  /** Days from its start to its due date: the list's days for the band (an extra: its own). */
  timelineDays: number;
  /** "5 days". */
  timelineWords: string;
  /** When its clock started (a date); null while the stage before still has drawings to upload. */
  startedOn: string | null;
  /** startedOn + timelineDays; null while not started. */
  dueOn: string | null;
  /** While not started: the stage whose drawings must all be uploaded first. null once started. */
  afterStage: number | null;
  /** dueOn once started; before that, the date it would be due if the stages before finished on time from today. */
  expectedDueOn: string;
  /** Not uploaded and not late: day N of timelineDays (1 on its first day); null otherwise. */
  dayOf: number | null;
  /** Not uploaded and started: days from today() to dueOn (0 on the due date, negative once late); null otherwise. */
  daysLeft: number | null;
  /** Days its first upload came after dueOn (0 on time, also when uploaded before its clock started); null until uploaded. */
  uploadDaysLate: number | null;
  /** waiting: not started. running: started, due later. due-today. late: not uploaded past due. on-time / uploaded-late: first upload by or after due. */
  clock: DrawingClock;
  /** "Starts after stage 3", "Day 3 of 5", "Due today", "2 days late"; once uploaded "On time" or "3 days late". */
  clockWords: string;
  /** "Due in 2 days", "Due tomorrow", "Due today", "2 days late", "Starts after stage 3"; "" once uploaded. */
  dueWords: string;
  // ---- The site warning (lead days) ----
  /** The planned start of the site work it serves (the project's plan, else the template's week). */
  neededOn: string;
  /** Days from today() to neededOn. */
  daysToSite: number;
  /** Its site warning days: its own, else its list's. */
  leadDays: number;
  /** Not received, its site work not started, and that work starts within leadDays (or has passed its planned start). */
  siteRisk: boolean;
  /** "Needed on site in 5 days", "Needed on site today", "Needed on site now"; "" without a risk. */
  siteWords: string;
  // ---- Older names ----
  /** expectedDueOn: the due date once started (sorting and older screens). */
  target: string;
  /** Days from today() to the target; negative once past. */
  daysToTarget: number;
  state: DrawingState;
  /** The latest revision uploaded; 0 when none. */
  rev: number;
  /** Oldest first. */
  revisions: DrawingRevisionView[];
  /**
   * Issued before its project joined the portal (a running project brought in): counted as
   * uploaded and received, never timed, so it stays out of the architect's score.
   */
  issuedBefore: boolean;
  /** When the latest revision was uploaded. */
  uploadedAt?: string;
  /** When the engineer received the latest revision. */
  receivedAt?: string;
  firstUploadedAt?: string;
  /** Not uploaded and past its due date. */
  overdue: boolean;
  /** Days past the due date while not uploaded, else 0. */
  daysLate: number;
  /** Not uploaded, started, due within DUE_SOON_DAYS (and not past). */
  dueSoon: boolean;
  /** Days the latest revision has waited for the engineer, else 0. */
  waitingDays: number;
  /** Oldest first. */
  flags: DrawingFlagView[];
  /** The flag still open, if any. */
  openFlag?: DrawingFlagView;
  /** "GFC/GA" on the setting-out drawing (Poetry S.No 8, or a sheet titled setting out): good for construction, general arrangement. */
  tag?: "GFC/GA";
  /** The words a screen reader says for the tag: "Good for construction, general arrangement". */
  tagWords?: string;
  /** Queries, replies and chases, oldest first. */
  comments: DrawingCommentView[];
  /** The newest query with no reply after it, and who it waits on: a site question waits on the architect, an architect's on the site. */
  openQuery?: DrawingCommentView & { waitingOn: "architect" | "site" };
  /** Replies the askers have not opened yet, one an asker (the newest), oldest first. */
  answers: DrawingAnswerView[];
  /** The site's newest chase while the drawing is not uploaded. */
  chasedAt?: string;
  chasedBy?: PersonId;
  chasedByName?: string;
  /** "Chased by Ravi, 12 Dec"; "" when nobody chased it. */
  chasedWords: string;
  /** Not uploaded and due within DRAWING_ALERT_DAYS, or late: the site is told and may chase. */
  alert: boolean;
  /** "Due in 3 days", "Due today", "2 days late"; "" without an alert. */
  alertWords: string;
  /** The latest revision is accepted by the Project Manager (state received). */
  accepted: boolean;
  flagged: boolean;
  /** An accepted error the architect has to correct. */
  correcting: boolean;
  /** "Not uploaded", "Starts after stage 3", "4 days late", "Rev 2 sent", "Received", "Flagged", "Being corrected". */
  statusWords: string;
  tone: Tone;
  // ---- For older screens (the site's first drawing list) ----
  /** The target. */
  neededBy: string;
  /** received: the latest revision is received; awaited: anything else. */
  status: "received" | "awaited";
  /** The plan tasks it opens. */
  taskIds: string[];
};

/** Where a drawing's clock stands (see DrawingView.clock). */
type DrawingClock = "waiting" | "running" | "due-today" | "late" | "on-time" | "uploaded-late";

type DrawingCounts = {
  total: number;
  /** Received. */
  done: number;
  /** Uploaded, not received yet. */
  uploaded: number;
  /** Not uploaded. */
  missing: number;
  overdue: number;
  dueSoon: number;
  flagged: number;
};

export type DrawingStageGroup = {
  no: number;
  name: string;
  /** "Before stage 1 · footing" (drawing-schedule.ts stageLabel). */
  label: string;
  drawings: DrawingView[];
  counts: DrawingCounts;
  /** When its list drawings' clock started; null while the stage before has drawings to upload. */
  startedOn: string | null;
  /** While not started: the stage it waits on. */
  afterStage: number | null;
  /** When its last list drawing was first uploaded (the next stage starts then); null until all are. */
  uploadedOn: string | null;
};

type ProjectDrawings = {
  projectId: ProjectId;
  projectName: string;
  category: CategoryId;
  /** When the register was generated: the project's opening. */
  generatedAt: string;
  /** False while the project has no plan: site dates follow its sign-up date. */
  planned: boolean;
  /** The day the first stage's clock started: the opening. */
  openedOn: string;
  /** Plot area BD entered, sq ft; null when not entered. */
  plotArea: number | null;
  band: PlotBandId;
  /** "2,001 to 3,000 sq ft". */
  bandLabel: string;
  /** No plot area: the timelines use DEFAULT_PLOT_BAND until BD enters it. */
  bandMissing: boolean;
  drawings: DrawingView[];
  stages: DrawingStageGroup[];
  counts: DrawingCounts;
  head: PersonId;
  architects: PersonId[];
  engineers: PersonId[];
  href: string;
};

type GateMissing = {
  drawingId: string;
  sheet: string;
  title: string;
  by: PersonId;
  byName: string;
  why: "not-uploaded" | "not-received" | "being-corrected";
  /** "Not uploaded", "Not accepted in the app", "Being corrected". */
  whyWords: string;
  rev: number;
  /** The drawing's due date (expected while not started). */
  target: string;
  dueOn: string | null;
  daysLate: number;
};

/** Whether a site task may start: every drawing it needs uploaded and received in the app. */
export type DrawingGate = {
  /** The plan task: `${projectId}-${templateId}`. */
  taskId: string;
  projectId: ProjectId;
  templateId: string;
  /** Work on it has begun (or it is done): a later revision does not stop it. */
  started: boolean;
  /** Not started and a drawing is missing. */
  gated: boolean;
  /** Drawings it needs that are not uploaded, not received or being corrected. */
  missing: GateMissing[];
  /** Work under way: revisions uploaded after it began that the engineer has not received. */
  toReceive: DrawingView[];
  /** "Waiting on S-04", "Waiting on 3 drawings"; "" when clear. */
  words: string;
  /** GATE_NOTE: upload and receipt in the app only. */
  note: string;
};

type ProjectDrawingSummary = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** Not uploaded, whatever the due date. */
  missing: DrawingView[];
  overdue: DrawingView[];
  /** Not uploaded, due within a week. */
  dueSoon: DrawingView[];
  toReceive: DrawingView[];
  flagged: DrawingView[];
  /** Site tasks not started that wait on drawings. */
  gatedTasks: number;
  worstDaysLate: number;
  counts: DrawingCounts;
  href: string;
};

type DrawingWaitKind = "flag" | "receive" | "overdue" | "due" | "correct";

/** One row of the Head Architect's Engineer requests or Team tasks. */
export type DrawingWaitRow = {
  id: string;
  kind: DrawingWaitKind;
  projectId: ProjectId;
  projectName: string;
  drawing: DrawingView;
  flag?: DrawingFlagView;
  /** Who it is with: the engineer who flagged, the engineer to receive, the architect who owes it. */
  who: PersonId;
  whoName: string;
  /** "Error on S-07", "Receive E-11 rev 1", "Upload P-201", "Correct FB-13". */
  what: string;
  detail?: string;
  since: string;
  days: number;
  due?: string;
  tone: Tone;
  href: string;
};

/** Drawings counted before an architect's score is a figure; until then it reads "New". */
export const SCORE_MIN_DRAWINGS = 3;

export type ArchitectScore = {
  personId: PersonId;
  /** 0 to 100: speed (60) plus accuracy (40). */
  score: number;
  /** 0 to 60: 40 × share on time + 20 × (1 − average days late ÷ 14, at least 0). */
  speed: number;
  /** 0 to 40: 40 − 2 per escalation (flags closed as not an error left out) − 6 per accepted error − 2 per slow correction, at least 0. */
  accuracy: number;
  /** "new" until SCORE_MIN_DRAWINGS drawings are counted: a new architect never shows "100 of 100". */
  band: "good" | "fair" | "low" | "new";
  /** "Good", "Fair", "Low", or "New". */
  bandWords: string;
  /** The score as a screen writes it: "86", or "New" until enough drawings are counted. */
  scoreWords: string;
  tone: Tone;
  /** Drawings uploaded, or not uploaded and past their due date. */
  counted: number;
  onTime: number;
  late: number;
  onTimePercent: number | null;
  /** Over the late ones only; 0 with none. */
  avgDaysLate: number;
  /** Flags raised against their drawings, less those closed as not an error. */
  escalations: number;
  /** Errors and missing details the Head Architect accepted. */
  errors: number;
  closedNotError: number;
  lateFlags: number;
  /** Corrections uploaded. */
  rectifications: number;
  /** Days from acceptance to the corrected revision; null with none. */
  avgRectifyDays: number | null;
  /** Corrections uploaded (or still open) more than RECTIFY_DAYS after acceptance. */
  slowRectifications: number;
  /** Short lines for the page: "21 of 26 on time", "1 error, corrected in 4 days". */
  lines: string[];
  formula: string;
};

type ArchitectStatus = {
  personId: PersonId;
  name: string;
  first: string;
  senior: boolean;
  status: "green" | "flag";
  /** Why it is flagged: "P-201 5 days late, Iyer Residence", "Correct FB-13, Bhat Residence". Empty when green. */
  reasons: string[];
  overdue: number;
  dueSoon: number;
  correcting: number;
  /** Their drawings not uploaded yet. */
  open: number;
  score: ArchitectScore;
};

type GatedTask = {
  projectId: ProjectId;
  projectName: string;
  taskId: string;
  templateId: string;
  title: string;
  milestone: number;
  plannedStart: string;
  /** Also held by its instalment. */
  locked: boolean;
  gate: DrawingGate;
};

export type DrawingsApi = {
  /** Every project type's list as the admin left it: new projects are generated from these. */
  drawingTemplates: DrawingTemplate[];
  drawingTemplate: (category: CategoryId) => DrawingTemplate;
  /** Every drawing of every opened project. */
  drawings: DrawingView[];
  drawing: (id: string) => DrawingView | undefined;
  /** A project's drawings by stage with counts; null for a draft. */
  projectDrawings: (projectId: ProjectId) => ProjectDrawings | null;
  /** Every flag, newest first. */
  drawingFlags: DrawingFlagView[];
  /** Whether a site task may start. `templateId` is the workflow task ("m1-footing"). */
  drawingGate: (projectId: ProjectId, templateId: string) => DrawingGate;
  /** An architect's drawing tasks (their task list in construction): corrections, then late, then running, then not started; by due date. */
  drawingTasksFor: (person: PersonId) => DrawingView[];
  /** Every drawing an architect draws. */
  drawingsBy: (person: PersonId) => DrawingView[];
  /** Missing (not uploaded), overdue, to receive, flagged drawings and site tasks on hold by project, worst first. Live projects. */
  drawingSummary: ProjectDrawingSummary[];
  /** The Head Architect's Engineer requests: flags to answer, and revisions the site has not received for RECEIVE_WAIT_DAYS. */
  engineerRequests: DrawingWaitRow[];
  /** The Head Architect's Team tasks: the team's drawings overdue or due within a week, and corrections. */
  teamDrawingTasks: DrawingWaitRow[];
  /** Each architect but the Head Architect: green, or a flag with reasons. */
  architectStatus: ArchitectStatus[];
  /** The score itself, for anyone: screens show it only where `seesArchitectScores(viewer)` (or use architectScoreFor). */
  architectScore: (person: PersonId) => ArchitectScore;
  /** The score when `viewer` may see architect scores (senior architects and the admin); null otherwise. */
  architectScoreFor: (viewer: PersonId, person: PersonId) => ArchitectScore | null;
  /** Senior architects (Vikram, Lakshmi) and the admin: the only people who see architect scores. Juniors see due dates and delays only. */
  seesArchitectScores: (viewer: PersonId) => boolean;
  /** A site engineer's drawings: revisions to accept, tasks waiting on drawings, flags they raised. */
  siteDrawingsFor: (person: PersonId) => { toReceive: DrawingView[]; gated: GatedTask[]; flags: DrawingFlagView[] };
  /** The site's view for older screens: every drawing of building projects that is received or due within three weeks. */
  siteDrawings: DrawingView[];
  headArchitect: PersonId;
  isHeadArchitect: (person: PersonId) => boolean;
  canUploadDrawing: (drawingId: string, person: PersonId) => boolean;
  canReceiveDrawing: (drawingId: string, person: PersonId) => boolean;
  canFlagDrawing: (drawingId: string, person: PersonId) => boolean;
  canAnswerFlag: (flagId: string, person: PersonId) => boolean;
  /** May this person reply to a flag waiting on the architect (the drawing's architect, the Project Head, the Head Architect, the admin)? */
  canReplyFlag: (flagId: string, person: PersonId) => boolean;
  /** May this person post a query or reply on a drawing: the site people and the architects on its house, and the admin. */
  canCommentDrawing: (drawingId: string, person: PersonId) => boolean;
  /** May this person chase a drawing: a site person on its house, the drawing not uploaded and due within DRAWING_ALERT_DAYS or late. */
  canChaseDrawing: (drawingId: string, person: PersonId) => boolean;
  /**
   * The house's Project Manager (Poetry, 12 Dec): the team's named manager when active, else a
   * Project Manager on its site team, else the post's first holder; null when the firm has none
   * (then its engineers, else its Project Head, accept its drawings as before).
   */
  projectManagerOf: (projectId: ProjectId) => PersonId | null;
  /** Who accepts a house's drawings: its Project Manager; with none in the firm, its engineers, else its Project Head. */
  drawingAcceptors: (projectId: ProjectId) => PersonId[];
  /** Every query, reply and chase, newest first. */
  drawingComments: DrawingCommentView[];
  /** The replies to this person's questions they have not opened yet, newest first. */
  drawingAnswersFor: (person: PersonId) => DrawingAnswerView[];
  /** The flag id the next drawing.flagged event should carry. */
  nextFlagId: string;
  /** The comment id the next drawing.comment event should carry. */
  nextCommentId: string;
};

type DrawingsInput = {
  events: FirmEvent[];
  /** Project views with plans, after openings and team changes. */
  projects: ProjectView[];
  people: Person[];
};

// ---- Lists ----

type DrawingEvent = Extract<FirmEvent, { kind: DrawingEventBody["kind"] }>;

function isDrawingEvent(e: FirmEvent): e is DrawingEvent {
  return DRAWING_KINDS.has(e.kind);
}

function copyTemplates(t: Record<CategoryId, DrawingTemplate>): Record<CategoryId, DrawingTemplate> {
  const out = {} as Record<CategoryId, DrawingTemplate>;
  for (const c of DRAWING_CATEGORIES) out[c] = { ...t[c], items: t[c].items.map((i) => ({ ...i, days: { ...i.days } })) };
  return out;
}

/** Every category's list after the admin's changes among the first `upTo` events. */
function drawingTemplatesAt(events: FirmEvent[], upTo: number = events.length): Record<CategoryId, DrawingTemplate> {
  const lists = copyTemplates(seedDrawingTemplates());
  for (const e of events.slice(0, Math.max(0, upTo))) {
    if (!e.kind.startsWith("drawing-template.") || !isDrawingEvent(e)) continue;
    if (!("category" in e)) continue;
    const t = lists[e.category];
    if (!t) continue;
    switch (e.kind) {
      case "drawing-template.added":
        // A drawing added before timelines carries no days: it takes its discipline's.
        if (!t.items.some((i) => i.id === e.item.id)) t.items.push({ ...e.item, days: fullBandDays(e.item.days, e.item.discipline) });
        break;
      case "drawing-template.edited": {
        const item = t.items.find((i) => i.id === e.itemId);
        if (item) Object.assign(item, e.patch);
        break;
      }
      case "drawing-template.removed":
        t.items = t.items.filter((i) => i.id !== e.itemId);
        break;
      case "drawing-template.moved": {
        const from = t.items.findIndex((i) => i.id === e.itemId);
        if (from < 0) break;
        const [item] = t.items.splice(from, 1);
        t.items.splice(Math.max(0, Math.min(t.items.length, e.to)), 0, item);
        break;
      }
      case "drawing-template.lead-set":
        if (e.itemId) {
          const item = t.items.find((i) => i.id === e.itemId);
          if (item) item.leadDays = e.to;
        } else t.leadDays = e.to ?? DEFAULT_LEAD_DAYS;
        break;
      case "drawing-template.days-set": {
        const item = t.items.find((i) => i.id === e.itemId);
        if (!item) break;
        for (const [band, days] of Object.entries(e.to) as [PlotBandId, number][]) if (validTimelineDays(days)) item.days[band] = days;
        break;
      }
    }
  }
  return lists;
}

/**
 * The next free number for an added drawing on a list: after the highest number Poetry's sheet,
 * the list or any drawing ever added to it has used, so a removed sheet's number is not reused.
 */
export function nextDrawingNumber(t: DrawingTemplate, events: FirmEvent[] = []): number {
  const added = events.flatMap((e) => (e.kind === "drawing-template.added" && e.category === t.category ? [e.item.number] : []));
  const sheet = seedDrawingTemplates()[t.category]?.items.map((i) => i.number) ?? [];
  return Math.max(0, ...sheet, ...added, ...t.items.map((i) => i.number)) + 1;
}

// ---- Helpers ----

function emptyCounts(): DrawingCounts {
  return { total: 0, done: 0, uploaded: 0, missing: 0, overdue: 0, dueSoon: 0, flagged: 0 };
}

function countOf(list: DrawingView[]): DrawingCounts {
  const c = emptyCounts();
  for (const d of list) {
    c.total += 1;
    if (d.state === "received") c.done += 1;
    else if (d.state === "uploaded") c.uploaded += 1;
    else c.missing += 1;
    if (d.overdue) c.overdue += 1;
    if (d.dueSoon) c.dueSoon += 1;
    if (d.flagged) c.flagged += 1;
  }
  return c;
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
}

/** A drawing id as events may carry it: older ids of the site's first list map to the register's. */
function registerDrawingId(id: string): string {
  return LEGACY_DRAWING_IDS[id] ?? id;
}

/** "S-04, Structural Drawings – Footing, Column & Foundation": for the record, from the seed lists and the events. */
export function drawingWords(drawingId: string, events: FirmEvent[]): string {
  const id = registerDrawingId(drawingId);
  const extra = seedRecords().extraDrawings.find((d) => d.id === id);
  if (extra) return `${extra.sheet}, ${extra.title}`;
  const m = /^(.+)-(d\d+|dt-[\w-]+)$/.exec(id);
  if (!m) return id;
  const itemId = m[2];
  const seeded = seedDrawingTemplates()["city-villa"].items.find((i) => i.id === itemId);
  const added = events.find((e): e is Extract<FirmEvent, { kind: "drawing-template.added" }> => e.kind === "drawing-template.added" && e.item.id === itemId);
  const item = seeded ?? added?.item;
  return item ? `${sheetOf(item)}, ${item.title}` : id;
}

// ---- The derivation ----

type Rev = { rev: number; file: string; note?: string; at: string; by: PersonId; receivedAt?: string; receivedBy?: PersonId; flagId?: string };

/** The file of a drawing a running project brought with it, issued before it joined the portal. */
const ISSUED_BEFORE_FILE = "Issued before the portal";
type FlagRec = {
  id: string;
  projectId: ProjectId;
  drawingId: string;
  kind: DrawingFlagKind;
  note: string;
  rev: number | null;
  at: string;
  by: PersonId;
  architect: PersonId;
  answer?: { answer: "accept" | "close"; note?: string; at: string; by: PersonId };
  rectifiedRev?: number;
  rectifiedAt?: string;
  resolvedAt?: string;
  reply?: { note: string; at: string; by: PersonId };
  supersededAt?: string;
};

type CommentRec = { id: string; drawingId: string; kind: DrawingCommentKind; text: string; at: string; by: PersonId };

type Base = Omit<
  DrawingView,
  | "startedOn"
  | "dueOn"
  | "afterStage"
  | "expectedDueOn"
  | "dayOf"
  | "daysLeft"
  | "uploadDaysLate"
  | "clock"
  | "clockWords"
  | "dueWords"
  | "daysToSite"
  | "siteRisk"
  | "siteWords"
  | "target"
  | "daysToTarget"
  | "neededBy"
  | "state"
  | "rev"
  | "revisions"
  | "issuedBefore"
  | "uploadedAt"
  | "receivedAt"
  | "firstUploadedAt"
  | "overdue"
  | "daysLate"
  | "dueSoon"
  | "waitingDays"
  | "flags"
  | "openFlag"
  | "flagged"
  | "correcting"
  | "statusWords"
  | "tone"
  | "status"
  | "byName"
  | "projectName"
  | "projectCode"
  | "tag"
  | "tagWords"
  | "comments"
  | "openQuery"
  | "answers"
  | "chasedAt"
  | "chasedBy"
  | "chasedByName"
  | "chasedWords"
  | "alert"
  | "alertWords"
  | "accepted"
>;

export function deriveDrawings({ events, projects, people }: DrawingsInput): DrawingsApi {
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);

  const templates = drawingTemplatesAt(events);
  const seeded = seedDrawingTemplates();

  // ---- The Project Manager of each house (D2), who accepts its drawings and flags them back ----
  const projectManagerOf = (projectId: ProjectId): PersonId | null => {
    const p = projectOf(projectId);
    if (!p) return null;
    const active = (id: PersonId | undefined) => !!id && !!personOf(id)?.active;
    const holders = postHolders("projectManager").filter(active);
    // The named manager only while active and still holding the post, as managesSite decides.
    if (p.team.manager && holders.includes(p.team.manager)) return p.team.manager;
    return p.team.engineers.find((id) => holders.includes(id)) ?? holders[0] ?? null;
  };
  // With no Project Manager in the firm, the older rule: the house's engineers, else its Project Head.
  const acceptorsOf = (projectId: ProjectId): PersonId[] => {
    const pm = projectManagerOf(projectId);
    if (pm) return [pm];
    const p = projectOf(projectId);
    if (!p) return [];
    return p.team.engineers.length > 0 ? [...p.team.engineers] : p.team.head ? [p.team.head] : [];
  };

  // ---- Each opened project's register, from its category's list as it stood when it was opened ----
  const bases: Base[] = [];
  type Generated = {
    at: string;
    openedOn: string;
    /** The day the first stage's clock starts: design approval (never before the opening); null until then. */
    clockFrom: string | null;
    /** clockFrom, or the day it is expected while the design is not approved. */
    expectedFrom: string;
    category: CategoryId;
    planned: boolean;
    plotArea: number | null;
    band: PlotBandId;
    bandMissing: boolean;
  };
  const generated = new Map<ProjectId, Generated>();
  /** An extra drawing's own start: the day the site asked for it. */
  const askedOn = new Map<string, string>();
  for (const p of projects) {
    if (p.phase === "draft") continue;
    const opened = events.findIndex((e) => e.kind === "workspace.opened" && e.projectId === p.id);
    const list = (opened >= 0 ? drawingTemplatesAt(events, opened) : seeded)[p.category];
    const preStart = p.plan?.preStart ?? mondayOf(p.signedOn ?? datePart(p.onboardedOn ?? today()));
    const anchors: PlanAnchors = { preStart, constructionStart: p.plan?.constructionStart ?? defaultConstructionStart(preStart) };
    const at = opened >= 0 ? events[opened].at : (p.onboardedOn ?? p.signedOn ?? today());
    // The band from the plot area BD entered; without one, the usual plot's band, said as missing.
    const plotArea = typeof p.plotArea === "number" && p.plotArea > 0 ? p.plotArea : null;
    const found = plotBandOf(plotArea);
    const band = found ?? DEFAULT_PLOT_BAND;
    const bandLabel = plotBand(band).label;
    // The clock starts at design approval (the floor plans and elevations all approved), never
    // before the opening; a house with no plan keeps the opening. Not approved yet: not started,
    // expected from the design's planned end.
    const design = p.plan?.stages.find((s) => s.id === "planning-design");
    const latest = (...days: string[]) => days.reduce((a, b) => (a > b ? a : b));
    const clockFrom = !design ? datePart(at) : design.state === "done" && design.doneOn ? latest(datePart(at), design.doneOn) : null;
    const expectedFrom = clockFrom ?? latest(datePart(at), design?.plannedEnd ?? datePart(at), today());
    generated.set(p.id, { at, openedOn: datePart(at), clockFrom, expectedFrom, category: p.category, planned: !!p.plan, plotArea, band, bandMissing: !found });
    // The project's own plan dates the site work; before there is a plan, the template's week.
    const startOf = (before: string) => p.plan?.tasks.find((t) => t.templateId === before)?.plannedStart ?? siteWorkStart(anchors, before);
    for (const item of list.items) {
      const stage = drawingStage(item.stage);
      const timelineDays = daysFor(item, band);
      bases.push({
        id: `${p.id}-${item.id}`,
        projectId: p.id,
        itemId: item.id,
        sno: item.sno,
        sheet: sheetOf(item),
        title: item.title,
        extra: false,
        stage: item.stage,
        stageName: stage.name,
        stageLabel: stageLabel(item.stage),
        discipline: item.discipline,
        when: item.when,
        before: item.before,
        beforeName: workName(item.before),
        milestone: workflowStage(workflowTask(item.before)?.stage ?? "m1").milestone ?? 0,
        planTaskId: `${p.id}-${item.before}`,
        by: drawingAssignee(p.team, item.discipline),
        accountable: p.team.head,
        band,
        bandLabel,
        timelineDays,
        timelineWords: dayWords(timelineDays),
        neededOn: startOf(item.before),
        leadDays: leadDaysOf(item, list),
        taskIds: [`${p.id}-${item.before}`],
      });
    }
    for (const x of seedRecords().extraDrawings.filter((d) => d.projectId === p.id)) {
      const stage = drawingStage(x.stage);
      askedOn.set(x.id, x.askedOn);
      bases.push({
        id: x.id,
        projectId: p.id,
        itemId: x.id,
        sno: null,
        sheet: x.sheet,
        title: x.title,
        extra: true,
        stage: x.stage,
        stageName: stage.name,
        stageLabel: stageLabel(x.stage),
        discipline: x.discipline,
        when: "",
        before: x.before,
        beforeName: workName(x.before),
        milestone: workflowStage(workflowTask(x.before)?.stage ?? "m1").milestone ?? 0,
        planTaskId: `${p.id}-${x.before}`,
        // The architect it names while they are active and still on the house; else whoever the
        // house's team gives that discipline (a leaver's sheets go with the house, D2).
        by: personOf(x.by)?.active && (p.team.architects.includes(x.by) || p.team.head === x.by) ? x.by : drawingAssignee(p.team, x.discipline),
        accountable: p.team.head,
        band,
        bandLabel,
        timelineDays: x.days,
        timelineWords: dayWords(x.days),
        neededOn: startOf(x.before),
        leadDays: list.leadDays,
        taskIds: [`${p.id}-${x.before}`],
      });
    }
  }
  const baseOf = new Map(bases.map((b) => [b.id, b]));

  // ---- Revisions, receipts and flags: the seed first, then this tab ----
  const revs = new Map<string, Rev[]>();
  const flags: FlagRec[] = [];
  const comments: CommentRec[] = [];
  // How many comments there were when each person last opened a drawing (drawing.seen), keyed
  // "<drawingId>|<personId>": a reply counted by then has been read. By order, not by the clock,
  // so a reply written in the same minute as the reading still counts as new.
  const seenUpTo = new Map<string, number>();
  // A running project brought in here (project.added) comes with the drawings already issued:
  // each counts as uploaded and received on site the day it joined the portal. The portal never
  // timed them, so they are left out of the architect's score (DrawingView.issuedBefore).
  // A draft "already being built" brings those of the stages already built the same way.
  const issuedBefore = (e: FirmEvent): FirmEvent[] => {
    if (e.kind !== "project.added" && !(e.kind === "workspace.opened" && e.issuedDrawings?.length)) return [];
    const pid = e.kind === "project.added" ? e.project.id : e.projectId;
    // The house's site engineer, else its Project Manager (19 Dec), else whoever brought it in.
    const receiver = (e.kind === "project.added" ? e.project.team.engineers[0] : projectOf(pid)?.team.engineers[0]) ?? (e.kind === "project.added" ? e.project.team.manager : undefined) ?? projectManagerOf(pid) ?? e.by;
    return (e.issuedDrawings ?? []).flatMap((item, i): FirmEvent[] => {
      const drawingId = item.startsWith(`${pid}-`) ? item : `${pid}-${item}`;
      return [
        { kind: "drawing.uploaded", projectId: pid, drawingId, rev: 1, file: ISSUED_BEFORE_FILE, id: `${e.id}-u${i}`, at: e.at, by: e.by },
        { kind: "drawing.received", projectId: pid, drawingId, rev: 1, id: `${e.id}-r${i}`, at: e.at, by: receiver },
      ];
    });
  };
  const all: FirmEvent[] = [...(seedRecords().drawingEvents as unknown as FirmEvent[]), ...events.flatMap((e) => [e, ...issuedBefore(e)])];
  const openFlagOf = (drawingId: string) => flags.find((f) => f.drawingId === drawingId && f.answer?.answer !== "close" && !f.resolvedAt && !f.supersededAt);
  const upload = (drawingId: string, e: { at: string; by: PersonId; file?: string; note?: string; flagId?: string; change?: boolean }) => {
    const base = baseOf.get(drawingId);
    if (!base) return;
    const list = revs.get(drawingId) ?? [];
    const rev = list.length + 1;
    list.push({ rev, file: e.file || `${base.sheet} rev ${rev}.pdf`, note: e.note || undefined, at: e.at, by: e.by, flagId: e.flagId });
    revs.set(drawingId, list);
    // A revision uploaded while a flag waits on the architect answers it (since 12 Dec there is
    // no Head Architect step: any open flag; an older one the Head Architect accepted too).
    // A client change's revision is not a correction: it answers no flag (nor counts on the score).
    const open = e.change ? undefined : openFlagOf(drawingId);
    if (open && !open.rectifiedRev) {
      open.rectifiedRev = rev;
      open.rectifiedAt = e.at;
      list[list.length - 1].flagId = open.id;
    }
  };
  for (const e of all) {
    // A client change's revised drawing (audit F20) is a new revision of each sheet it changes,
    // for the Project Manager to accept like any other; its file is the change's own upload.
    if (e.kind === "site-change.revised") {
      (e.drawingIds ?? []).forEach((d, i) =>
        upload(registerDrawingId(d), { at: e.at, by: e.by, file: e.files[i] ?? e.files[0], note: e.note ? `Client change: ${e.note}` : "Client change", change: true }),
      );
      continue;
    }
    if (e.kind === "drawing.sent") {
      // The site's first list: "sent" is an upload now; the engineer still receives it here.
      upload(registerDrawingId(e.drawingId), { at: e.at, by: e.by, file: e.file });
      continue;
    }
    if (!isDrawingEvent(e) || e.kind.startsWith("drawing-template.") || !("drawingId" in e)) continue;
    const drawingId = registerDrawingId(e.drawingId);
    const base = baseOf.get(drawingId);
    if (!base) continue;
    switch (e.kind) {
      case "drawing.uploaded":
        upload(drawingId, { at: e.at, by: e.by, file: e.file, note: e.note });
        break;
      case "drawing.rectified":
        upload(drawingId, { at: e.at, by: e.by, file: e.file, note: e.note, flagId: e.flagId });
        break;
      case "drawing.received": {
        const r = (revs.get(drawingId) ?? []).find((x) => x.rev === e.rev);
        if (!r) break;
        // A revision is accepted once; accepting it again only closes a flag the architect replied to.
        const first = !r.receivedAt;
        if (first) {
          r.receivedAt = e.at;
          r.receivedBy = e.by;
        }
        for (const f of flags) {
          if (f.drawingId !== drawingId || f.resolvedAt || f.supersededAt || f.answer?.answer === "close") continue;
          if (f.rectifiedRev !== undefined && e.rev >= f.rectifiedRev) f.resolvedAt = e.at;
          // Answered with a reply: the Project Manager's acceptance after it closes the flag.
          else if (f.reply && e.at >= f.reply.at) f.resolvedAt = e.at;
          // A late drawing flagged and not answered closes once it is received.
          else if (first && f.kind === "late" && !f.answer) f.resolvedAt = e.at;
        }
        break;
      }
      case "drawing.flag-replied": {
        const f = flags.find((x) => x.id === e.flagId);
        if (!f || f.resolvedAt || f.supersededAt || f.answer?.answer === "close" || f.drawingId !== drawingId) break;
        f.reply = { note: e.note, at: e.at, by: e.by };
        break;
      }
      case "drawing.comment":
        if (comments.some((c) => c.id === e.commentId)) break;
        comments.push({ id: e.commentId, drawingId, kind: e.type, text: e.text, at: e.at, by: e.by });
        break;
      case "drawing.seen":
        seenUpTo.set(`${drawingId}|${e.by}`, comments.length);
        break;
      case "drawing.flagged": {
        if (flags.some((f) => f.id === e.flagId)) break;
        // One open flag a drawing. Once its architect has answered (a new revision or a reply),
        // the Project Manager may flag it again: the answered one closes, the new one opens.
        const open = openFlagOf(drawingId);
        if (open && open.rectifiedRev === undefined && !open.reply) break;
        if (open) open.supersededAt = e.at;
        flags.push({
          id: e.flagId,
          projectId: base.projectId,
          drawingId,
          kind: e.flag,
          note: e.note,
          rev: e.rev ?? null,
          at: e.at,
          by: e.by,
          architect: base.by,
        });
        break;
      }
      case "drawing.flag-answered": {
        const f = flags.find((x) => x.id === e.flagId);
        if (!f || f.answer || f.resolvedAt) break;
        f.answer = { answer: e.answer, note: e.note, at: e.at, by: e.by };
        if (e.answer === "accept" && f.kind === "late") {
          // Chasing a late drawing: a revision already uploaded since the flag answers it.
          const list = revs.get(drawingId) ?? [];
          const since = list.filter((r) => r.at >= f.at).pop();
          if (since) {
            f.rectifiedRev = since.rev;
            f.rectifiedAt = since.at;
            if (since.receivedAt) f.resolvedAt = since.receivedAt;
          }
        }
        break;
      }
    }
  }

  // ---- Views ----
  // A flag once waiting on the Head Architect now waits on the drawing's architect (D3).
  const flagState = (f: FlagRec): DrawingFlagState =>
    f.answer?.answer === "close" || f.supersededAt
      ? "closed"
      : f.resolvedAt
        ? "resolved"
        : f.rectifiedRev !== undefined || f.reply
          ? "with-pm"
          : "with-architect";
  // Who accepts a house's drawings in the app: its Project Manager (acceptorsOf).
  const noProjectManager = (projectId: ProjectId) => projectManagerOf(projectId) === null;
  const acceptorOf = (projectId: ProjectId): PersonId | null => acceptorsOf(projectId)[0] ?? null;
  const flagView = (f: FlagRec): DrawingFlagView => {
    const base = baseOf.get(f.drawingId);
    const state = flagState(f);
    const waitingOn: PersonId | null = state === "with-architect" ? f.architect : state === "with-pm" ? (acceptorOf(f.projectId) ?? f.by) : null;
    const answeredAt = f.rectifiedAt && f.reply ? (f.rectifiedAt > f.reply.at ? f.rectifiedAt : f.reply.at) : (f.rectifiedAt ?? f.reply?.at);
    const since = state === "with-architect" ? (f.answer?.at ?? f.at) : state === "with-pm" ? (answeredAt ?? f.at) : (f.resolvedAt ?? f.supersededAt ?? f.answer?.at ?? f.at);
    const job = f.kind === "late" ? "upload" : f.kind === "missing" ? "add the detail" : "correct";
    const stateWords =
      state === "with-architect"
        ? `${firstOf(f.architect)} to ${job}`
        : state === "with-pm"
          ? f.rectifiedRev === undefined
            ? `${firstOf(f.reply?.by ?? f.architect)} replied · ${firstOf(waitingOn ?? f.by)} to check`
            : `${firstOf(waitingOn ?? f.by)} to accept revision ${f.rectifiedRev}`
          : state === "resolved"
            ? f.kind === "late" ? "Accepted" : f.rectifiedRev === undefined ? "Answered" : "Corrected"
            : f.supersededAt
              ? "Flagged again"
              : "Not an error";
    const open = state !== "resolved" && state !== "closed";
    return {
      id: f.id,
      projectId: f.projectId,
      projectName: projectOf(f.projectId)?.name ?? f.projectId,
      drawingId: f.drawingId,
      sheet: base?.sheet ?? f.drawingId,
      title: base?.title ?? "",
      kind: f.kind,
      kindWords: FLAG_WORDS[f.kind],
      note: f.note,
      rev: f.rev,
      at: f.at,
      by: f.by,
      byName: nameOf(f.by),
      architect: f.architect,
      architectName: nameOf(f.architect),
      state,
      stateWords,
      open,
      waitingOn,
      waitingOnName: waitingOn ? nameOf(waitingOn) : "",
      since,
      days: Math.max(0, daysBetween(datePart(since), today())),
      answer: f.answer,
      rectifiedRev: f.rectifiedRev,
      rectifiedAt: f.rectifiedAt,
      resolvedAt: f.resolvedAt,
      reply: f.reply ? { ...f.reply, byName: nameOf(f.reply.by) } : undefined,
      reflagged: !!f.supersededAt,
      tone: !open ? "done" : state === "with-architect" ? "late" : "progress",
    };
  };
  const flagViews = flags.map(flagView);

  // ---- Queries, replies and chases ----
  const sideOf = (id: PersonId): DrawingCommentView["side"] => {
    const role = personOf(id)?.role;
    return role === "site" ? "site" : role === "architect" ? "architect" : "office";
  };
  const commentViews: DrawingCommentView[] = comments.map((c) => ({ ...c, byName: nameOf(c.by), first: firstOf(c.by), side: sideOf(c.by) }));
  // The answers each asker has still to open. Replies pair with open questions the way the queue
  // shows them: each reply answers the newest question still waiting that its writer did not ask
  // (the queue shows that one first; the older one shows again once it is answered); a reply with
  // no question waiting follows up the last one answered. Someone's newer question waits afresh. An answer counts
  // until they open the drawing or write on it again.
  const answersOn = (drawingId: string, projectId: ProjectId, sheet: string): DrawingAnswerView[] => {
    const out: DrawingAnswerView[] = [];
    const answered = new Map<PersonId, { asked: number; at: number }>();
    const waiting: { to: PersonId; asked: number }[] = [];
    let lastAnswered: PersonId | null = null;
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (c.drawingId !== drawingId) continue;
      if (c.kind === "query") {
        const w = waiting.findIndex((p) => p.to === c.by);
        if (w >= 0) waiting.splice(w, 1);
        answered.delete(c.by);
        if (lastAnswered === c.by) lastAnswered = null;
        waiting.push({ to: c.by, asked: i });
      } else if (c.kind === "reply") {
        let w = -1;
        for (let k = waiting.length - 1; k >= 0; k--) if (waiting[k].to !== c.by) { w = k; break; }
        if (w >= 0) {
          const [p] = waiting.splice(w, 1);
          answered.set(p.to, { asked: p.asked, at: i });
          lastAnswered = p.to;
        } else if (lastAnswered && lastAnswered !== c.by) {
          const a = answered.get(lastAnswered);
          if (a) a.at = i;
        }
      }
    }
    for (const [to, { asked, at }] of answered) {
      // Anything of their own after the reply (a thank-you, the next question) shows they read it.
      if (comments.some((c, i) => i > at && c.drawingId === drawingId && c.by === to && c.kind !== "chase")) continue;
      if ((seenUpTo.get(`${drawingId}|${to}`) ?? 0) > at) continue;
      const reply = comments[at];
      out.push({ id: reply.id, drawingId, projectId, sheet, to, asked: comments[asked].text, text: reply.text, at: reply.at, by: reply.by, byName: nameOf(reply.by), first: firstOf(reply.by) });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  };

  // ---- The clock: stage by stage (see the top of this file) ----
  const firstUploadOn = (id: string): string | null => {
    const first = revs.get(id)?.[0];
    return first ? datePart(first.at) : null;
  };
  const later = (a: string, b: string) => (a > b ? a : b);
  type Clock = { startedOn: string | null; afterStage: number | null; expectedStart: string; afterDesign?: boolean };
  type StageClock = { startedOn: string | null; afterStage: number | null; uploadedOn: string | null };
  const clocks = new Map<string, Clock>();
  const stageClocks = new Map<ProjectId, Map<number, StageClock>>();
  for (const [projectId, g] of generated) {
    const listed = bases.filter((b) => b.projectId === projectId && !b.extra);
    const byStage = new Map<number, StageClock>();
    let prev: { no: number; startedOn: string | null; expectedStart: string; uploadedOn: string | null; expectedFinish: string } | null = null;
    for (const no of [...new Set(listed.map((b) => b.stage))].sort((a, b) => a - b)) {
      const ds = listed.filter((b) => b.stage === no);
      // The first stage starts at design approval; a later one the day the stage before was all uploaded.
      const startedOn: string | null = !prev ? g.clockFrom : prev.startedOn !== null && prev.uploadedOn !== null ? later(prev.startedOn, prev.uploadedOn) : null;
      const expectedStart: string = startedOn ?? (prev ? later(prev.expectedStart, prev.expectedFinish) : g.expectedFrom);
      const uploads = ds.map((b) => firstUploadOn(b.id));
      const uploadedOn = uploads.every((u): u is string => u !== null) ? uploads.reduce((a, u) => later(a, u), uploads[0]) : null;
      // When the stage should be done: each drawing's first upload, or its due date (never before today).
      const expectedFinish = ds.reduce((acc, b, i) => later(acc, uploads[i] ?? later(today(), dueFrom(expectedStart, b.timelineDays))), expectedStart);
      const afterStage = startedOn === null && prev ? prev.no : null;
      for (const b of ds) clocks.set(b.id, { startedOn, afterStage, expectedStart, afterDesign: startedOn === null && !prev });
      byStage.set(no, { startedOn, afterStage, uploadedOn });
      prev = { no, startedOn, expectedStart, uploadedOn, expectedFinish };
    }
    stageClocks.set(projectId, byStage);
  }
  // An extra runs on its own clock, from the day the site asked for it.
  for (const [id, on] of askedOn) clocks.set(id, { startedOn: on, afterStage: null, expectedStart: on });

  const lateWords = (days: number) => `${dayWords(days)} late`;
  const drawings: DrawingView[] = bases.map((b) => {
    const p = projectOf(b.projectId);
    const list = revs.get(b.id) ?? [];
    const latest = list[list.length - 1];
    const state: DrawingState = !latest ? "pending" : latest.receivedAt ? "received" : "uploaded";
    const pending = state === "pending";
    // Its timeline.
    const c = clocks.get(b.id) ?? { startedOn: null, afterStage: null, expectedStart: today() };
    const startedOn = c.startedOn;
    const dueOn = startedOn ? dueFrom(startedOn, b.timelineDays) : null;
    const expectedDueOn = dueOn ?? dueFrom(c.expectedStart, b.timelineDays);
    const firstOn = list[0] ? datePart(list[0].at) : null;
    const daysLeft = pending && dueOn ? daysBetween(today(), dueOn) : null;
    const overdue = daysLeft !== null && daysLeft < 0;
    const daysLate = daysLeft !== null && daysLeft < 0 ? -daysLeft : 0;
    const dayOf = startedOn && daysLeft !== null && daysLeft >= 0 ? Math.min(b.timelineDays, Math.max(1, daysBetween(startedOn, today()))) : null;
    const uploadDaysLate = firstOn === null ? null : dueOn ? Math.max(0, daysBetween(dueOn, firstOn)) : 0;
    const clock: DrawingClock = !pending
      ? uploadDaysLate ? "uploaded-late" : "on-time"
      : daysLeft === null
        ? "waiting"
        : daysLeft < 0
          ? "late"
          : daysLeft === 0
            ? "due-today"
            : "running";
    // The group before is Poetry's own drawing group, not a building stage: name it by its work.
    const waitWords =
      c.afterStage !== null
        ? `Starts after the ${drawingStage(c.afterStage).name.toLowerCase()} drawings`
        : c.afterDesign
          ? "Starts when the design is approved"
          : "Not started";
    const dueWords = !pending
      ? ""
      : daysLeft === null
        ? waitWords
        : daysLeft < 0
          ? lateWords(daysLate)
          : daysLeft === 0
            ? "Due today"
            : daysLeft === 1
              ? "Due tomorrow"
              : `Due in ${daysLeft} days`;
    const clockWords = !pending
      ? uploadDaysLate ? lateWords(uploadDaysLate) : "On time"
      : daysLeft === null
        ? waitWords
        : daysLeft < 0
          ? lateWords(daysLate)
          : daysLeft === 0
            ? "Due today"
            : `Day ${dayOf} of ${b.timelineDays}`;
    // The site warning: not received and its site work near (lead days), the work not begun.
    const daysToSite = daysBetween(today(), b.neededOn);
    const work = p?.plan?.tasks.find((t) => t.templateId === b.before);
    const workBegun = !!work && (work.state === "done" || work.state === "in-progress" || work.percent > 0);
    const siteRisk = state !== "received" && !workBegun && p?.phase !== "handed-over" && daysToSite <= b.leadDays;
    const siteWords = !siteRisk
      ? ""
      : daysToSite > 1
        ? `Needed on site in ${daysToSite} days`
        : daysToSite === 1
          ? "Needed on site tomorrow"
          : daysToSite === 0
            ? "Needed on site today"
            : "Needed on site now";
    const mine = flagViews.filter((f) => f.drawingId === b.id);
    const openFlag = mine.find((f) => f.open);
    // An error or missing detail flagged back to the architect; a late drawing flagged is still just to upload.
    const correcting = openFlag?.state === "with-architect" && openFlag.kind !== "late";
    const statusWords = correcting
      ? "Being corrected"
      : openFlag?.state === "with-pm" && state === "received"
        ? "Answered, to check"
        : state === "received"
          ? latest.rev > 1 ? `Revision ${latest.rev} accepted` : "Accepted"
          : state === "uploaded"
            ? `Revision ${latest.rev} sent`
            : overdue
              ? lateWords(daysLate)
              : startedOn
                ? "Not uploaded"
                : waitWords;
    const tone: Tone =
      correcting || overdue ? "late" : state === "received" && !openFlag ? "done" : state === "uploaded" || openFlag ? "progress" : startedOn ? "waiting" : "locked";
    // Queries, replies and chases; the newest query still waiting for a reply; the newest chase.
    const notes = commentViews.filter((c) => c.drawingId === b.id);
    // Pair replies with questions as answersOn does: a reply answers the newest question waiting
    // that its writer did not ask, so an older question shows again once the newer one is answered.
    const waitingQ: DrawingCommentView[] = [];
    for (const n of notes) {
      if (n.kind === "query") {
        const w = waitingQ.findIndex((q) => q.by === n.by);
        if (w >= 0) waitingQ.splice(w, 1);
        waitingQ.push(n);
      } else if (n.kind === "reply") {
        for (let k = waitingQ.length - 1; k >= 0; k--) if (waitingQ[k].by !== n.by) { waitingQ.splice(k, 1); break; }
      }
    }
    const lastQuery = waitingQ[waitingQ.length - 1];
    const openQuery = lastQuery ? { ...lastQuery, waitingOn: (lastQuery.side === "site" ? "architect" : "site") as "architect" | "site" } : undefined;
    const chase = pending ? [...notes].reverse().find((c) => c.kind === "chase") : undefined;
    // The site is told (and may chase) once a drawing not uploaded is due within DRAWING_ALERT_DAYS, or late.
    const alert = pending && daysLeft !== null && daysLeft <= DRAWING_ALERT_DAYS;
    const tagged = isSettingOut(b);
    return {
      ...b,
      projectName: p?.name ?? b.projectId,
      projectCode: p?.code ?? "",
      byName: nameOf(b.by),
      startedOn,
      dueOn,
      afterStage: startedOn ? null : c.afterStage,
      expectedDueOn,
      dayOf,
      daysLeft,
      uploadDaysLate,
      clock,
      clockWords,
      dueWords,
      daysToSite,
      siteRisk,
      siteWords,
      target: expectedDueOn,
      daysToTarget: daysBetween(today(), expectedDueOn),
      state,
      rev: latest?.rev ?? 0,
      revisions: list.map((r) => ({ ...r, byName: nameOf(r.by) })),
      issuedBefore: list[0]?.file === ISSUED_BEFORE_FILE,
      uploadedAt: latest?.at,
      receivedAt: latest?.receivedAt,
      firstUploadedAt: list[0]?.at,
      overdue,
      daysLate,
      dueSoon: daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
      waitingDays: state === "uploaded" && latest ? Math.max(0, daysBetween(datePart(latest.at), today())) : 0,
      flags: mine,
      openFlag,
      flagged: !!openFlag,
      correcting,
      statusWords,
      tone,
      neededBy: expectedDueOn,
      status: state === "received" ? "received" : "awaited",
      ...(tagged ? { tag: GFC_TAG, tagWords: GFC_WORDS } : {}),
      comments: notes,
      openQuery,
      answers: notes.some((c) => c.kind === "reply") ? answersOn(b.id, b.projectId, b.sheet) : [],
      chasedAt: chase?.at,
      chasedBy: chase?.by,
      chasedByName: chase?.byName,
      chasedWords: chase ? `Chased by ${chase.first}, ${formatShortDate(datePart(chase.at))}` : "",
      alert,
      alertWords: alert ? dueWords : "",
      accepted: state === "received",
    };
  });
  const drawingOf = (id: string) => drawings.find((d) => d.id === registerDrawingId(id));
  const byStageThenSheet = (a: DrawingView, b: DrawingView) =>
    a.stage - b.stage || Number(a.extra) - Number(b.extra) || (a.sno ?? 99) - (b.sno ?? 99) || a.sheet.localeCompare(b.sheet);

  // ---- Per project ----
  const registers = new Map<ProjectId, ProjectDrawings>();
  for (const p of projects) {
    const g = generated.get(p.id);
    if (!g) continue;
    const mine = drawings.filter((d) => d.projectId === p.id);
    // The list's order within a stage; extras after.
    const order = (opened: DrawingView) => mine.indexOf(opened);
    const stageNos = [...new Set(mine.map((d) => d.stage))].sort((a, b) => a - b);
    const byStage = stageClocks.get(p.id);
    registers.set(p.id, {
      projectId: p.id,
      projectName: p.name,
      category: g.category,
      generatedAt: g.at,
      planned: g.planned,
      openedOn: g.openedOn,
      plotArea: g.plotArea,
      band: g.band,
      bandLabel: plotBand(g.band).label,
      bandMissing: g.bandMissing,
      drawings: mine,
      stages: stageNos.map((no) => {
        const list = mine.filter((d) => d.stage === no).sort((a, b) => Number(a.extra) - Number(b.extra) || order(a) - order(b));
        // A stage holding only extras: their own clocks.
        const firstUploads = list.map((d) => (d.firstUploadedAt ? datePart(d.firstUploadedAt) : null));
        const own: StageClock = {
          startedOn: list.map((d) => d.startedOn).filter((x): x is string => !!x).sort()[0] ?? null,
          afterStage: null,
          uploadedOn: firstUploads.every((u): u is string => u !== null) ? firstUploads.reduce((a, u) => later(a, u), firstUploads[0]) : null,
        };
        return { no, name: drawingStage(no).name, label: stageLabel(no), drawings: list, counts: countOf(list), ...(byStage?.get(no) ?? own) };
      }),
      counts: countOf(mine),
      head: p.team.head,
      architects: [...p.team.architects],
      engineers: [...p.team.engineers],
      href: DRAWING_HREF.project(p.id),
    });
  }

  // ---- The gate ----
  const gateCache = new Map<string, DrawingGate>();
  const drawingGate = (projectId: ProjectId, templateId: string): DrawingGate => {
    const key = `${projectId}:${templateId}`;
    const cached = gateCache.get(key);
    if (cached) return cached;
    const p = projectOf(projectId);
    const taskId = `${projectId}-${templateId}`;
    const task = p?.plan?.tasks.find((t) => t.templateId === templateId);
    const started = !!task && (task.state === "done" || task.state === "in-progress" || task.percent > 0);
    const at = workIndex(templateId);
    // Every drawing needed before this work or any work before it.
    const needed = at < 0 ? [] : drawings.filter((d) => d.projectId === projectId && workIndex(d.before) >= 0 && workIndex(d.before) <= at);
    const missing: GateMissing[] = needed
      .filter((d) => d.state !== "received" || d.correcting)
      .sort(byStageThenSheet)
      .map((d) => {
        const why: GateMissing["why"] = d.correcting ? "being-corrected" : d.state === "pending" ? "not-uploaded" : "not-received";
        return {
          drawingId: d.id,
          sheet: d.sheet,
          title: d.title,
          by: d.by,
          byName: d.byName,
          why,
          whyWords: why === "not-uploaded" ? "Not uploaded" : why === "not-received" ? "Not accepted in the app" : "Being corrected",
          rev: d.rev,
          target: d.target,
          dueOn: d.dueOn,
          daysLate: d.daysLate,
        };
      });
    const gated = !started && missing.length > 0;
    const toReceive = started ? needed.filter((d) => d.state === "uploaded" && d.before === templateId) : [];
    const gate: DrawingGate = {
      taskId,
      projectId,
      templateId,
      started,
      gated,
      missing: started ? [] : missing,
      toReceive,
      words: !gated ? "" : missing.length === 1 ? `Waiting on ${missing[0].sheet}` : `Waiting on ${missing.length} drawings`,
      note: GATE_NOTE,
    };
    gateCache.set(key, gate);
    return gate;
  };

  // ---- Scores ----
  const scoreCache = new Map<PersonId, ArchitectScore>();
  const architectScore = (person: PersonId): ArchitectScore => {
    const cached = scoreCache.get(person);
    if (cached) return cached;
    // Drawings issued before their project joined the portal were never timed: left out.
    const mine = drawings.filter((d) => d.by === person && !d.issuedBefore);
    // Uploaded (late or not by its timeline), or not uploaded and past its due date.
    const counted = mine.filter((d) => d.uploadDaysLate !== null || d.overdue);
    const lateDays = counted.map((d) => d.uploadDaysLate ?? d.daysLate).filter((n) => n > 0);
    const onTime = counted.length - lateDays.length;
    const share = counted.length === 0 ? 1 : onTime / counted.length;
    const avgDaysLate = lateDays.length === 0 ? 0 : lateDays.reduce((a, b) => a + b, 0) / lateDays.length;
    const speed = Math.round(40 * share + 20 * Math.max(0, 1 - avgDaysLate / 14));
    // A flag counts against the architect only when they re-uploaded the drawing for it (12 Dec):
    // one answered with a reply, closed as not an error, or still open does not.
    const all = flagViews.filter((f) => f.architect === person);
    const against = all.filter((f) => f.rectifiedRev !== undefined && f.answer?.answer !== "close");
    const errors = against.filter((f) => f.kind !== "late");
    const closedNotError = all.filter((f) => f.answer?.answer === "close").length;
    const lateFlags = against.filter((f) => f.kind === "late").length;
    // Corrections: accepted errors and missing details (a late drawing's upload counts in speed).
    const accepted = errors;
    const fixDays = accepted.filter((f) => f.rectifiedAt).map((f) => Math.max(0, daysBetween(datePart(f.answer?.at ?? f.at), datePart(f.rectifiedAt ?? f.at))));
    const slow = accepted.filter((f) => {
      const from = datePart(f.answer?.at ?? f.at);
      const to = f.rectifiedAt ? datePart(f.rectifiedAt) : today();
      return daysBetween(from, to) > RECTIFY_DAYS;
    }).length;
    const accuracy = Math.max(0, 40 - 2 * against.length - 6 * errors.length - 2 * slow);
    const score = Math.max(0, Math.min(100, speed + accuracy));
    const band: ArchitectScore["band"] = counted.length < SCORE_MIN_DRAWINGS ? "new" : score >= 80 ? "good" : score >= 60 ? "fair" : "low";
    const avgFix = average(fixDays);
    const lines: string[] = [];
    if (counted.length > 0) lines.push(`${onTime} of ${counted.length} on time`);
    if (lateDays.length > 0) lines.push(`Late by ${Math.round(avgDaysLate * 10) / 10} days on average`);
    if (against.length > 0) lines.push(`${against.length} ${against.length === 1 ? "flag" : "flags"} from site`);
    if (errors.length > 0) lines.push(`${errors.length} ${errors.length === 1 ? "error" : "errors"} accepted`);
    if (avgFix !== null) lines.push(`Corrected in ${Math.round(avgFix * 10) / 10} days on average`);
    if (slow > 0) lines.push(`${slow} slow ${slow === 1 ? "correction" : "corrections"}`);
    const result: ArchitectScore = {
      personId: person,
      score,
      speed,
      accuracy,
      band,
      bandWords: band === "new" ? "New" : band === "good" ? "Good" : band === "fair" ? "Fair" : "Low",
      scoreWords: band === "new" ? "New" : String(score),
      tone: band === "new" ? "progress" : band === "good" ? "done" : band === "fair" ? "waiting" : "late",
      counted: counted.length,
      onTime,
      late: lateDays.length,
      onTimePercent: counted.length === 0 ? null : Math.round(share * 100),
      avgDaysLate: Math.round(avgDaysLate * 10) / 10,
      escalations: against.length,
      errors: errors.length,
      closedNotError,
      lateFlags,
      rectifications: fixDays.length,
      avgRectifyDays: avgFix === null ? null : Math.round(avgFix * 10) / 10,
      slowRectifications: slow,
      lines,
      formula: "Speed 60: 40 × share uploaded within its days + 20 × (1 − average days late ÷ 14). Accuracy 40: less 2 a flag the architect re-uploaded for, 6 an error re-uploaded, 2 a slow correction.",
    };
    scoreCache.set(person, result);
    return result;
  };

  // ---- Lists for people ----
  const live = projects.filter((p) => p.phase !== "draft" && p.phase !== "handed-over");
  const liveIds = new Set(live.map((p) => p.id));
  const openRank = (d: DrawingView) => (d.correcting ? 0 : d.overdue ? 1 : d.state === "pending" && d.startedOn ? 2 : d.state === "pending" ? 3 : d.flagged ? 4 : 5);
  const drawingTasksFor = (person: PersonId) =>
    drawings
      .filter((d) => d.by === person && liveIds.has(d.projectId) && (d.state === "pending" || d.correcting))
      .sort((a, b) => openRank(a) - openRank(b) || a.target.localeCompare(b.target) || byStageThenSheet(a, b));

  const gatedOf = (p: ProjectView): GatedTask[] => {
    const plan = p.plan;
    if (!plan || p.phase !== "building") return [];
    const cur = plan.currentMilestone ?? 1;
    return plan.tasks
      .filter((t) => t.track === "engineering" && t.milestone !== null && t.milestone >= cur && t.milestone <= cur + 1 && t.state !== "done")
      .map((t) => ({ t, gate: drawingGate(p.id, t.templateId) }))
      .filter((x) => x.gate.gated)
      .map(({ t, gate }) => ({
        projectId: p.id,
        projectName: p.name,
        taskId: t.id,
        templateId: t.templateId,
        title: t.name,
        milestone: t.milestone ?? 0,
        plannedStart: t.plannedStart,
        locked: t.state === "locked",
        gate,
      }));
  };

  const drawingSummary: ProjectDrawingSummary[] = live
    .map((p) => {
      const mine = drawings.filter((d) => d.projectId === p.id);
      const overdue = mine.filter((d) => d.overdue).sort((a, b) => b.daysLate - a.daysLate);
      return {
        projectId: p.id,
        projectName: p.name,
        projectCode: p.code,
        missing: mine.filter((d) => d.state === "pending"),
        overdue,
        dueSoon: mine.filter((d) => d.dueSoon).sort((a, b) => a.target.localeCompare(b.target)),
        toReceive: mine.filter((d) => d.state === "uploaded").sort((a, b) => b.waitingDays - a.waitingDays),
        flagged: mine.filter((d) => d.flagged),
        gatedTasks: gatedOf(p).length,
        worstDaysLate: overdue[0]?.daysLate ?? 0,
        counts: countOf(mine),
        href: DRAWING_HREF.project(p.id),
      };
    })
    .filter((s) => s.missing.length + s.toReceive.length + s.flagged.length + s.gatedTasks > 0)
    .sort(
      (a, b) =>
        b.overdue.length + b.flagged.length - (a.overdue.length + a.flagged.length) ||
        b.gatedTasks - a.gatedTasks ||
        b.worstDaysLate - a.worstDaysLate ||
        b.dueSoon.length - a.dueSoon.length ||
        a.projectName.localeCompare(b.projectName),
    );

  const row = (x: Omit<DrawingWaitRow, "projectName" | "whoName" | "days" | "href"> & { href?: string }): DrawingWaitRow => ({
    ...x,
    projectName: x.drawing.projectName,
    whoName: nameOf(x.who),
    days: Math.max(0, daysBetween(datePart(x.since), today())),
    href: x.href ?? DRAWING_HREF.drawing(x.projectId, x.drawing.id),
  });
  const byWait = (a: DrawingWaitRow, b: DrawingWaitRow) =>
    (a.tone === "late" ? 0 : 1) - (b.tone === "late" ? 0 : 1) || b.days - a.days || a.id.localeCompare(b.id);

  // The Head Architect's watch (12 Dec): flags the Project Manager sent back to an architect, and
  // revisions the Project Manager has not accepted for RECEIVE_WAIT_DAYS. He no longer answers flags.
  const engineerRequests: DrawingWaitRow[] = [
    ...flagViews
      .filter((f) => f.state === "with-architect" && liveIds.has(f.projectId))
      .flatMap((f) => {
        const d = drawingOf(f.drawingId);
        return d
          ? [row({ id: `flag:${f.id}`, kind: "flag", projectId: f.projectId, drawing: d, flag: f, who: f.architect, what: `${f.kindWords} on ${d.sheet}`, detail: f.note, since: f.at, tone: "late" })]
          : [];
      }),
    ...drawings
      .filter((d) => d.state === "uploaded" && liveIds.has(d.projectId) && (d.waitingDays >= RECEIVE_WAIT_DAYS || noProjectManager(d.projectId)))
      .map((d) =>
        row({
          id: `receive:${d.id}:${d.rev}`,
          kind: "receive",
          projectId: d.projectId,
          drawing: d,
          who: acceptorOf(d.projectId) ?? d.by,
          what: `Accept ${d.sheet} revision ${d.rev}`,
          detail: noProjectManager(d.projectId) ? "No Project Manager" : d.title,
          since: d.uploadedAt ?? today(),
          tone: "waiting",
        }),
      ),
  ].sort(byWait);

  const team = people.filter((p) => p.role === "architect" && p.active && !isHeadArchitect(p.id));
  const teamIds = new Set(team.map((p) => p.id));
  const teamDrawingTasks: DrawingWaitRow[] = [
    ...flagViews
      .filter((f) => f.state === "with-architect" && f.kind !== "late" && teamIds.has(f.architect) && liveIds.has(f.projectId))
      .flatMap((f) => {
        const d = drawingOf(f.drawingId);
        return d
          ? [row({ id: `correct:${f.id}`, kind: "correct", projectId: f.projectId, drawing: d, flag: f, who: f.architect, what: `Correct ${d.sheet}`, detail: f.answer?.note ?? f.note, since: f.answer?.at ?? f.at, tone: "late" })]
          : [];
      }),
    ...drawings
      .filter((d) => teamIds.has(d.by) && liveIds.has(d.projectId) && !d.correcting && (d.overdue || d.dueSoon))
      .map((d) =>
        row({
          id: `${d.overdue ? "overdue" : "due"}:${d.id}`,
          kind: d.overdue ? "overdue" : "due",
          projectId: d.projectId,
          drawing: d,
          who: d.by,
          what: `Upload ${d.sheet}`,
          detail: d.title,
          since: (d.overdue ? d.dueOn : d.startedOn) ?? today(),
          due: d.dueOn ?? d.target,
          tone: d.overdue ? "late" : "waiting",
        }),
      ),
  ].sort((a, b) => byWait(a, b) || (a.due ?? "").localeCompare(b.due ?? ""));

  const architectStatus: ArchitectStatus[] = team.map((p) => {
    const mine = drawings.filter((d) => d.by === p.id && liveIds.has(d.projectId));
    const overdue = mine.filter((d) => d.overdue).sort((a, b) => b.daysLate - a.daysLate);
    const correcting = mine.filter((d) => d.correcting);
    const reasons = [
      ...correcting.map((d) => `Correct ${d.sheet}, ${d.projectName}`),
      ...overdue.map((d) => `${d.sheet} ${lateWords(d.daysLate)}, ${d.projectName}`),
    ];
    return {
      personId: p.id,
      name: p.name,
      first: p.first,
      senior: p.senior,
      status: reasons.length > 0 ? "flag" : "green",
      reasons,
      overdue: overdue.length,
      dueSoon: mine.filter((d) => d.dueSoon).length,
      correcting: correcting.length,
      open: mine.filter((d) => d.state === "pending").length,
      score: architectScore(p.id),
    };
  });

  const siteDrawingsFor = (person: PersonId) => {
    // The houses the person is on, or whose drawings they accept (the Project Manager's).
    const mine = projects.filter((p) => p.phase !== "draft" && (p.team.engineers.includes(person) || acceptorsOf(p.id).includes(person)));
    const ids = new Set(mine.map((p) => p.id));
    return {
      // Only what this person accepts: the Project Manager's (D3).
      toReceive: drawings
        .filter((d) => ids.has(d.projectId) && d.state === "uploaded" && acceptorsOf(d.projectId).includes(person))
        .sort((a, b) => b.waitingDays - a.waitingDays || byStageThenSheet(a, b)),
      gated: mine.flatMap(gatedOf).sort((a, b) => a.plannedStart.localeCompare(b.plannedStart)),
      flags: flagViews.filter((f) => f.by === person).sort((a, b) => Number(b.open) - Number(a.open) || b.at.localeCompare(a.at)),
    };
  };

  const building = new Set(projects.filter((p) => p.phase === "building").map((p) => p.id));
  const siteDrawings = drawings.filter(
    (d) => building.has(d.projectId) && (d.state !== "pending" || d.flagged || d.daysToTarget <= 21),
  );

  // ---- Who may do what ----
  const isArchitect = (person: PersonId) => personOf(person)?.role === "architect";
  const isAdmin = (person: PersonId) => personOf(person)?.role === "admin" && !!personOf(person)?.active;
  /** An architect on the house: the drawing's own, its Project Head, its team architects, or the Head Architect. */
  const architectOn = (d: DrawingView, person: PersonId) => {
    const p = projectOf(d.projectId);
    return isArchitect(person) && (d.by === person || p?.team.head === person || !!p?.team.architects.includes(person) || isHeadArchitect(person));
  };
  /** A site person on the house: its engineers and its Project Manager (managesSite: each Project Manager on his own houses). */
  const siteOn = (projectId: ProjectId, person: PersonId) =>
    mayActOnSite(projectOf(projectId), personOf(person), (id) => !!personOf(id)?.active) || acceptorsOf(projectId).includes(person);
  const canUploadDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    const p = d ? projectOf(d.projectId) : undefined;
    if (!d || !p || !isArchitect(person) || p.phase === "handed-over") return false;
    return d.by === person || p.team.head === person || p.team.architects.includes(person) || isHeadArchitect(person);
  };
  // Accept: the house's Project Manager (D2, D3), a revision not accepted yet, or an answer to his flag to check.
  // Never while his flag is back with the architect to correct (or add the detail): the
  // answer comes first, then he accepts or flags again.
  const canReceiveDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    if (!d || d.rev === 0 || !acceptorsOf(d.projectId).includes(person) || projectOf(d.projectId)?.phase === "handed-over") return false;
    if (d.openFlag?.state === "with-architect" && d.openFlag.kind !== "late") return false;
    return d.state === "uploaded" || d.openFlag?.state === "with-pm";
  };
  // Flag back: the Project Manager, on a drawing uploaded, with no flag open (or one the architect has answered).
  const canFlagDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    if (!d || d.rev === 0 || !acceptorsOf(d.projectId).includes(person) || projectOf(d.projectId)?.phase === "handed-over") return false;
    return !d.openFlag || d.openFlag.state === "with-pm";
  };
  // Answer a flag (a new revision or a reply): the drawing's architect, the Project Head, the Head Architect, the admin.
  const canAnswerFlag = (flagId: string, person: PersonId) => {
    const f = flagViews.find((x) => x.id === flagId);
    const d = f ? drawingOf(f.drawingId) : undefined;
    if (!f || !d || f.state !== "with-architect") return false;
    // The Head Architect watches flags on his board; he answers only one on his own drawing.
    if (isHeadArchitect(person) && d.by !== person) return isAdmin(person);
    return architectOn(d, person) || isAdmin(person);
  };
  const canCommentDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    if (!d || projectOf(d.projectId)?.phase === "handed-over") return false;
    return siteOn(d.projectId, person) || architectOn(d, person) || isAdmin(person);
  };
  // Once a day: a drawing chased today waits for tomorrow before it is chased again. Only on a
  // house being built: before that the site has no work waiting on it (audit F17).
  const canChaseDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    const chasedToday = !!d?.chasedAt && datePart(d.chasedAt) === today();
    if (!d || projectOf(d.projectId)?.phase !== "building") return false;
    return d.state === "pending" && d.alert && !chasedToday && personOf(person)?.role === "site" && siteOn(d.projectId, person);
  };

  const templateList = DRAWING_CATEGORIES.map((c) => templates[c]);
  return {
    drawingTemplates: templateList,
    drawingTemplate: (category) => templates[category] ?? templates["city-villa"],
    drawings,
    drawing: drawingOf,
    projectDrawings: (projectId) => registers.get(projectId) ?? null,
    drawingFlags: [...flagViews].sort((a, b) => b.at.localeCompare(a.at)),
    drawingGate,
    drawingTasksFor,
    drawingsBy: (person) => drawings.filter((d) => d.by === person).sort((a, b) => a.target.localeCompare(b.target)),
    drawingSummary,
    engineerRequests,
    teamDrawingTasks,
    architectStatus,
    architectScore,
    architectScoreFor: (viewer, person) => (seesArchitectScores(personOf(viewer)) ? architectScore(person) : null),
    seesArchitectScores: (viewer) => seesArchitectScores(personOf(viewer)),
    siteDrawingsFor,
    siteDrawings,
    headArchitect: (postHolderId("headArchitect") ?? ""),
    isHeadArchitect: (person) => isHeadArchitect(person),
    canUploadDrawing,
    canReceiveDrawing,
    canFlagDrawing,
    canAnswerFlag,
    canReplyFlag: canAnswerFlag,
    canCommentDrawing,
    canChaseDrawing,
    projectManagerOf,
    drawingAcceptors: acceptorsOf,
    drawingComments: [...commentViews].sort((a, b) => b.at.localeCompare(a.at)),
    drawingAnswersFor: (person) =>
      drawings
        .flatMap((d) => d.answers)
        .filter((a) => a.to === person)
        .sort((a, b) => b.at.localeCompare(a.at)),
    nextFlagId: `fl-e${events.length + 1}`,
    nextCommentId: `dc-e${events.length + 1}`,
  };
}
