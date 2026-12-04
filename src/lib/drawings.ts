/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { TODAY } from "./demo-data";
import {
  DRAWING_ASSIGNEES,
  DRAWING_KINDS,
  extraDrawings,
  FLAG_WORDS,
  LEGACY_DRAWING_IDS,
  seedDrawingEvents,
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
  HEAD_ARCHITECT,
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
import { isSeniorArchitect, seesArchitectScores, type CategoryId, type FirmEvent, type Person, type PersonId, type ProjectId } from "./firm-data";
import { datePart, daysBetween } from "./format";
import type { Tone } from "./portal";
import { defaultConstructionStart, mondayOf, type PlanAnchors } from "./workflow-plan";
import { workflowStage, workflowTask } from "./workflow-template";

// Drawings: every category's list as the admin left it, each project's drawing register
// (generated from its category's list when BD opened it), each drawing's timeline, the
// revisions uploaded and received in the app, engineers' flags and the Head Architect's
// answers, the gate that holds site work until its drawings are received, and each
// architect's score. Pure: worked out from the seed (drawing-data.ts) and the events recorded
// in this tab; TODAY, never the clock. deriveFirm calls deriveDrawings and puts the API on the
// Firm; screens read it through useFirm().
//
// The clock (Poetry, 4 Dec), stage by stage:
// - A drawing's timeline is its list's days for the project's plot-size band (the band from
//   the plot area BD entered; DEFAULT_PLOT_BAND with `bandMissing` when there is none).
// - The first stage's drawings start the day the project opened (workspace.opened, or the
//   seeded project's onboarding date). Each later stage's drawings start the day the last
//   drawing of the stage before was first uploaded (never before that stage itself started).
//   Stages with no list drawing are skipped. Until then a drawing "Starts after stage N".
// - Due = start + timeline days. Day 1 is the day after the start; on the due date it is
//   "Due today"; after it, "N days late". An upload after the due date is late by the days between.
// - A sheet the site asked for beyond the list (an extra) runs on its own: it starts the day
//   it was asked for and does not hold the next stage.
// - Lead days only warn that the site work is near: "Needed on site in 5 days".

// ---- Types ----

/** pending: not uploaded. uploaded: the latest revision is not received yet. received: the engineer received the latest revision in the app. */
export type DrawingState = "pending" | "uploaded" | "received";

export type DrawingRevisionView = {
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
 * with-head: the Head Architect has to answer. with-architect: accepted, the drawing's
 * architect has to upload a corrected revision. with-engineer: corrected, the engineer has to
 * receive it. resolved: the correction (or, for a late flag, the drawing) was received.
 * closed: the Head Architect closed it as not an error.
 */
export type DrawingFlagState = "with-head" | "with-architect" | "with-engineer" | "resolved" | "closed";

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
  /** "Stage 2, Footing". */
  stageLabel: string;
  discipline: DrawingDiscipline;
  /** When to issue, in Poetry's words ("" for an extra). */
  when: string;
  /** The workflow template task it must be received before. */
  before: string;
  /** "Footing", "GF roof slab". */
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
  /** Not uploaded and started: days from TODAY to dueOn (0 on the due date, negative once late); null otherwise. */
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
  /** Days from TODAY to neededOn. */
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
  /** Days from TODAY to the target; negative once past. */
  daysToTarget: number;
  state: DrawingState;
  /** The latest revision uploaded; 0 when none. */
  rev: number;
  /** Oldest first. */
  revisions: DrawingRevisionView[];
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
export type DrawingClock = "waiting" | "running" | "due-today" | "late" | "on-time" | "uploaded-late";

export type DrawingCounts = {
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
  /** "Stage 2, Footing". */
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

export type ProjectDrawings = {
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

export type GateMissing = {
  drawingId: string;
  sheet: string;
  title: string;
  by: PersonId;
  byName: string;
  why: "not-uploaded" | "not-received" | "being-corrected";
  /** "Not uploaded", "Not received in the app", "Being corrected". */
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

export type ProjectDrawingSummary = {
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

export type DrawingWaitKind = "flag" | "receive" | "overdue" | "due" | "correct";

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

export type ArchitectScore = {
  personId: PersonId;
  /** 0 to 100: speed (60) plus accuracy (40). */
  score: number;
  /** 0 to 60: 40 × share on time + 20 × (1 − average days late ÷ 14, at least 0). */
  speed: number;
  /** 0 to 40: 40 − 2 per escalation (flags closed as not an error left out) − 6 per accepted error − 2 per slow correction, at least 0. */
  accuracy: number;
  band: "good" | "fair" | "low";
  /** "Good", "Fair", "Low". */
  bandWords: string;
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

export type ArchitectStatus = {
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

export type GatedTask = {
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
  /** An architect the admin marked senior. */
  isSeniorArchitect: (person: PersonId) => boolean;
  /** A site engineer's drawings: revisions to receive, tasks waiting on drawings, flags they raised. */
  siteDrawingsFor: (person: PersonId) => { toReceive: DrawingView[]; gated: GatedTask[]; flags: DrawingFlagView[] };
  /** The site's view for older screens: every drawing of building projects that is received or due within three weeks. */
  siteDrawings: DrawingView[];
  headArchitect: PersonId;
  isHeadArchitect: (person: PersonId) => boolean;
  canUploadDrawing: (drawingId: string, person: PersonId) => boolean;
  canReceiveDrawing: (drawingId: string, person: PersonId) => boolean;
  canFlagDrawing: (drawingId: string, person: PersonId) => boolean;
  canAnswerFlag: (flagId: string, person: PersonId) => boolean;
  canEditDrawingTemplates: (person: PersonId) => boolean;
  /** The flag id the next drawing.flagged event should carry. */
  nextFlagId: string;
};

export type DrawingsInput = {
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
export function drawingTemplatesAt(events: FirmEvent[], upTo: number = events.length): Record<CategoryId, DrawingTemplate> {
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
export function registerDrawingId(id: string): string {
  return LEGACY_DRAWING_IDS[id] ?? id;
}

/** "S-04, Structural Drawings – Footing, Column & Foundation": for the record, from the seed lists and the events. */
export function drawingWords(drawingId: string, events: FirmEvent[]): string {
  const id = registerDrawingId(drawingId);
  const extra = extraDrawings.find((d) => d.id === id);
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
};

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
>;

export function deriveDrawings({ events, projects, people }: DrawingsInput): DrawingsApi {
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);

  const templates = drawingTemplatesAt(events);
  const seeded = seedDrawingTemplates();

  // ---- Each opened project's register, from its category's list as it stood when it was opened ----
  const bases: Base[] = [];
  type Generated = {
    at: string;
    openedOn: string;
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
    const preStart = p.plan?.preStart ?? mondayOf(p.signedOn ?? datePart(p.onboardedOn ?? TODAY));
    const anchors: PlanAnchors = { preStart, constructionStart: p.plan?.constructionStart ?? defaultConstructionStart(preStart) };
    const at = opened >= 0 ? events[opened].at : (p.onboardedOn ?? p.signedOn ?? TODAY);
    // The band from the plot area BD entered; without one, the usual plot's band, said as missing.
    const plotArea = typeof p.plotArea === "number" && p.plotArea > 0 ? p.plotArea : null;
    const found = plotBandOf(plotArea);
    const band = found ?? DEFAULT_PLOT_BAND;
    const bandLabel = plotBand(band).label;
    generated.set(p.id, { at, openedOn: datePart(at), category: p.category, planned: !!p.plan, plotArea, band, bandMissing: !found });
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
        by: drawingAssignee(p.team, item.discipline, DRAWING_ASSIGNEES[p.id]?.[item.id]),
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
    for (const x of extraDrawings.filter((d) => d.projectId === p.id)) {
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
        by: x.by,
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
  const all: FirmEvent[] = [...(seedDrawingEvents as unknown as FirmEvent[]), ...events];
  const openFlagOf = (drawingId: string) => flags.find((f) => f.drawingId === drawingId && f.answer?.answer !== "close" && !f.resolvedAt);
  const upload = (drawingId: string, e: { at: string; by: PersonId; file?: string; note?: string; flagId?: string }) => {
    const base = baseOf.get(drawingId);
    if (!base) return;
    const list = revs.get(drawingId) ?? [];
    const rev = list.length + 1;
    list.push({ rev, file: e.file || `${base.sheet} rev ${rev}.pdf`, note: e.note || undefined, at: e.at, by: e.by, flagId: e.flagId });
    revs.set(drawingId, list);
    // A revision uploaded while an accepted flag waits answers it.
    const open = openFlagOf(drawingId);
    if (open && open.answer?.answer === "accept" && !open.rectifiedRev) {
      open.rectifiedRev = rev;
      open.rectifiedAt = e.at;
      list[list.length - 1].flagId = open.id;
    }
  };
  for (const e of all) {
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
        if (!r || r.receivedAt) break;
        r.receivedAt = e.at;
        r.receivedBy = e.by;
        for (const f of flags) {
          if (f.drawingId !== drawingId || f.resolvedAt || f.answer?.answer === "close") continue;
          if (f.rectifiedRev !== undefined && e.rev >= f.rectifiedRev) f.resolvedAt = e.at;
          // A late drawing flagged and not answered closes once it is received.
          else if (f.kind === "late" && !f.answer) f.resolvedAt = e.at;
        }
        break;
      }
      case "drawing.flagged":
        if (openFlagOf(drawingId) || flags.some((f) => f.id === e.flagId)) break;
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
  const flagState = (f: FlagRec): DrawingFlagState =>
    f.answer?.answer === "close" ? "closed" : f.resolvedAt ? "resolved" : f.rectifiedRev ? "with-engineer" : f.answer ? "with-architect" : "with-head";
  // Who receives a project's drawings in the app: its site engineers; with none on the team, the
  // Project Head, who then holds the site work, so the gate can still open.
  const receiversOf = (projectId: ProjectId): PersonId[] => {
    const p = projectOf(projectId);
    if (!p) return [];
    return p.team.engineers.length > 0 ? p.team.engineers : [p.team.head];
  };
  const noEngineer = (projectId: ProjectId) => (projectOf(projectId)?.team.engineers.length ?? 0) === 0;
  const engineerOf = (projectId: ProjectId): PersonId | null => receiversOf(projectId)[0] ?? null;
  const flagView = (f: FlagRec): DrawingFlagView => {
    const base = baseOf.get(f.drawingId);
    const state = flagState(f);
    const waitingOn: PersonId | null =
      state === "with-head" ? HEAD_ARCHITECT : state === "with-architect" ? f.architect : state === "with-engineer" ? (engineerOf(f.projectId) ?? f.by) : null;
    const since = state === "with-head" ? f.at : state === "with-architect" ? (f.answer?.at ?? f.at) : state === "with-engineer" ? (f.rectifiedAt ?? f.at) : (f.resolvedAt ?? f.answer?.at ?? f.at);
    const stateWords =
      state === "with-head"
        ? `With ${firstOf(HEAD_ARCHITECT)}`
        : state === "with-architect"
          ? `${firstOf(f.architect)} to ${f.kind === "late" ? "upload" : "correct"}`
          : state === "with-engineer"
            ? `${firstOf(waitingOn ?? f.by)} to receive`
            : state === "resolved"
              ? f.kind === "late" ? "Received" : "Corrected"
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
      days: Math.max(0, daysBetween(datePart(since), TODAY)),
      answer: f.answer,
      rectifiedRev: f.rectifiedRev,
      rectifiedAt: f.rectifiedAt,
      resolvedAt: f.resolvedAt,
      tone: !open ? "done" : state === "with-head" || state === "with-architect" ? "late" : "progress",
    };
  };
  const flagViews = flags.map(flagView);

  // ---- The clock: stage by stage (see the top of this file) ----
  const firstUploadOn = (id: string): string | null => {
    const first = revs.get(id)?.[0];
    return first ? datePart(first.at) : null;
  };
  const later = (a: string, b: string) => (a > b ? a : b);
  type Clock = { startedOn: string | null; afterStage: number | null; expectedStart: string };
  type StageClock = { startedOn: string | null; afterStage: number | null; uploadedOn: string | null };
  const clocks = new Map<string, Clock>();
  const stageClocks = new Map<ProjectId, Map<number, StageClock>>();
  for (const [projectId, g] of generated) {
    const listed = bases.filter((b) => b.projectId === projectId && !b.extra);
    const byStage = new Map<number, StageClock>();
    let prev: { no: number; startedOn: string | null; expectedStart: string; uploadedOn: string | null; expectedFinish: string } | null = null;
    for (const no of [...new Set(listed.map((b) => b.stage))].sort((a, b) => a - b)) {
      const ds = listed.filter((b) => b.stage === no);
      // The first stage starts at the opening; a later one the day the stage before was all uploaded.
      const startedOn: string | null = !prev ? g.openedOn : prev.startedOn !== null && prev.uploadedOn !== null ? later(prev.startedOn, prev.uploadedOn) : null;
      const expectedStart: string = startedOn ?? (prev ? later(prev.expectedStart, prev.expectedFinish) : g.openedOn);
      const uploads = ds.map((b) => firstUploadOn(b.id));
      const uploadedOn = uploads.every((u): u is string => u !== null) ? uploads.reduce((a, u) => later(a, u), uploads[0]) : null;
      // When the stage should be done: each drawing's first upload, or its due date (never before today).
      const expectedFinish = ds.reduce((acc, b, i) => later(acc, uploads[i] ?? later(TODAY, dueFrom(expectedStart, b.timelineDays))), expectedStart);
      const afterStage = startedOn === null && prev ? prev.no : null;
      for (const b of ds) clocks.set(b.id, { startedOn, afterStage, expectedStart });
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
    const c = clocks.get(b.id) ?? { startedOn: null, afterStage: null, expectedStart: TODAY };
    const startedOn = c.startedOn;
    const dueOn = startedOn ? dueFrom(startedOn, b.timelineDays) : null;
    const expectedDueOn = dueOn ?? dueFrom(c.expectedStart, b.timelineDays);
    const firstOn = list[0] ? datePart(list[0].at) : null;
    const daysLeft = pending && dueOn ? daysBetween(TODAY, dueOn) : null;
    const overdue = daysLeft !== null && daysLeft < 0;
    const daysLate = daysLeft !== null && daysLeft < 0 ? -daysLeft : 0;
    const dayOf = startedOn && daysLeft !== null && daysLeft >= 0 ? Math.min(b.timelineDays, Math.max(1, daysBetween(startedOn, TODAY))) : null;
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
    const waitWords = c.afterStage !== null ? `Starts after stage ${c.afterStage}` : "Not started";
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
    const daysToSite = daysBetween(TODAY, b.neededOn);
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
    // An accepted error or missing detail; a chased late drawing is still just to upload.
    const correcting = openFlag?.state === "with-architect" && openFlag.kind !== "late";
    const statusWords = correcting
      ? "Being corrected"
      : openFlag?.state === "with-head"
        ? "Flagged"
        : state === "received"
          ? latest.rev > 1 ? `Rev ${latest.rev} received` : "Received"
          : state === "uploaded"
            ? `Rev ${latest.rev} sent`
            : overdue
              ? lateWords(daysLate)
              : startedOn
                ? "Not uploaded"
                : waitWords;
    const tone: Tone =
      correcting || openFlag?.state === "with-head" || overdue ? "late" : state === "received" ? "done" : state === "uploaded" ? "progress" : startedOn ? "waiting" : "locked";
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
      daysToTarget: daysBetween(TODAY, expectedDueOn),
      state,
      rev: latest?.rev ?? 0,
      revisions: list.map((r) => ({ ...r, byName: nameOf(r.by) })),
      uploadedAt: latest?.at,
      receivedAt: latest?.receivedAt,
      firstUploadedAt: list[0]?.at,
      overdue,
      daysLate,
      dueSoon: daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
      waitingDays: state === "uploaded" && latest ? Math.max(0, daysBetween(datePart(latest.at), TODAY)) : 0,
      flags: mine,
      openFlag,
      flagged: !!openFlag,
      correcting,
      statusWords,
      tone,
      neededBy: expectedDueOn,
      status: state === "received" ? "received" : "awaited",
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
          whyWords: why === "not-uploaded" ? "Not uploaded" : why === "not-received" ? "Not received in the app" : "Being corrected",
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
    const mine = drawings.filter((d) => d.by === person);
    // Uploaded (late or not by its timeline), or not uploaded and past its due date.
    const counted = mine.filter((d) => d.uploadDaysLate !== null || d.overdue);
    const lateDays = counted.map((d) => d.uploadDaysLate ?? d.daysLate).filter((n) => n > 0);
    const onTime = counted.length - lateDays.length;
    const share = counted.length === 0 ? 1 : onTime / counted.length;
    const avgDaysLate = lateDays.length === 0 ? 0 : lateDays.reduce((a, b) => a + b, 0) / lateDays.length;
    const speed = Math.round(40 * share + 20 * Math.max(0, 1 - avgDaysLate / 14));
    // Flags the Head Architect closed as not an error do not count against the architect.
    const all = flagViews.filter((f) => f.architect === person);
    const against = all.filter((f) => f.state !== "closed");
    const errors = against.filter((f) => f.kind !== "late" && f.answer?.answer === "accept");
    const closedNotError = all.length - against.length;
    const lateFlags = against.filter((f) => f.kind === "late").length;
    // Corrections: accepted errors and missing details (a late drawing's upload counts in speed).
    const accepted = errors;
    const fixDays = accepted.filter((f) => f.rectifiedAt).map((f) => Math.max(0, daysBetween(datePart(f.answer?.at ?? f.at), datePart(f.rectifiedAt ?? f.at))));
    const slow = accepted.filter((f) => {
      const from = datePart(f.answer?.at ?? f.at);
      const to = f.rectifiedAt ? datePart(f.rectifiedAt) : TODAY;
      return daysBetween(from, to) > RECTIFY_DAYS;
    }).length;
    const accuracy = Math.max(0, 40 - 2 * against.length - 6 * errors.length - 2 * slow);
    const score = Math.max(0, Math.min(100, speed + accuracy));
    const band: ArchitectScore["band"] = score >= 80 ? "good" : score >= 60 ? "fair" : "low";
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
      bandWords: band === "good" ? "Good" : band === "fair" ? "Fair" : "Low",
      tone: band === "good" ? "done" : band === "fair" ? "waiting" : "late",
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
      formula: "Speed 60: 40 × share uploaded within its days + 20 × (1 − average days late ÷ 14). Accuracy 40: less 2 a flag (not those closed as no error), 6 an accepted error, 2 a slow correction.",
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
    days: Math.max(0, daysBetween(datePart(x.since), TODAY)),
    href: x.href ?? DRAWING_HREF.drawing(x.projectId, x.drawing.id),
  });
  const byWait = (a: DrawingWaitRow, b: DrawingWaitRow) =>
    (a.tone === "late" ? 0 : 1) - (b.tone === "late" ? 0 : 1) || b.days - a.days || a.id.localeCompare(b.id);

  const engineerRequests: DrawingWaitRow[] = [
    ...flagViews
      .filter((f) => f.state === "with-head" && liveIds.has(f.projectId))
      .flatMap((f) => {
        const d = drawingOf(f.drawingId);
        return d
          ? [row({ id: `flag:${f.id}`, kind: "flag", projectId: f.projectId, drawing: d, flag: f, who: f.by, what: `${f.kindWords} on ${d.sheet}`, detail: f.note, since: f.at, tone: "late" })]
          : [];
      }),
    ...drawings
      .filter((d) => d.state === "uploaded" && liveIds.has(d.projectId) && (d.waitingDays >= RECEIVE_WAIT_DAYS || noEngineer(d.projectId)))
      .map((d) =>
        row({
          id: `receive:${d.id}:${d.rev}`,
          kind: "receive",
          projectId: d.projectId,
          drawing: d,
          who: engineerOf(d.projectId) ?? d.by,
          what: `Receive ${d.sheet} rev ${d.rev}`,
          detail: noEngineer(d.projectId) ? "No site engineer" : d.title,
          since: d.uploadedAt ?? TODAY,
          tone: "waiting",
        }),
      ),
  ].sort(byWait);

  const team = people.filter((p) => p.role === "architect" && p.active && p.id !== HEAD_ARCHITECT);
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
          since: (d.overdue ? d.dueOn : d.startedOn) ?? TODAY,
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
    const mine = projects.filter((p) => p.team.engineers.includes(person) && p.phase !== "draft");
    const ids = new Set(mine.map((p) => p.id));
    return {
      toReceive: drawings.filter((d) => ids.has(d.projectId) && d.state === "uploaded").sort((a, b) => b.waitingDays - a.waitingDays || byStageThenSheet(a, b)),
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
  const canUploadDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    const p = d ? projectOf(d.projectId) : undefined;
    if (!d || !p || !isArchitect(person) || p.phase === "handed-over") return false;
    if (d.openFlag?.state === "with-engineer") return false;
    // An error or missing detail waits for the Head Architect's answer before a new revision.
    if (d.openFlag?.state === "with-head" && d.openFlag.kind !== "late") return false;
    return d.by === person || p.team.head === person || p.team.architects.includes(person) || person === HEAD_ARCHITECT;
  };
  const canReceiveDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    return !!d && d.state === "uploaded" && receiversOf(d.projectId).includes(person);
  };
  const canFlagDrawing = (drawingId: string, person: PersonId) => {
    const d = drawingOf(drawingId);
    return !!d && !d.flagged && !!projectOf(d.projectId)?.team.engineers.includes(person) && projectOf(d.projectId)?.phase !== "handed-over";
  };
  const canAnswerFlag = (flagId: string, person: PersonId) =>
    person === HEAD_ARCHITECT && flagViews.some((f) => f.id === flagId && f.state === "with-head");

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
    isSeniorArchitect: (person) => isSeniorArchitect(personOf(person)),
    siteDrawingsFor,
    siteDrawings,
    headArchitect: HEAD_ARCHITECT,
    isHeadArchitect: (person) => person === HEAD_ARCHITECT,
    canUploadDrawing,
    canReceiveDrawing,
    canFlagDrawing,
    canAnswerFlag,
    canEditDrawingTemplates: (person) => personOf(person)?.role === "admin",
    nextFlagId: `fl-e${events.length + 1}`,
  };
}
