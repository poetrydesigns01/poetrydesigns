/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { CategoryId, PersonId, ProjectId } from "./firm-data";
import { addDays } from "./format";
import { TASK_START_WEEKS, weekStart, type PlanAnchors } from "./workflow-plan";
import { WORKFLOW_TASKS, workflowStage, workflowTask } from "./workflow-template";
import { drawingGroupName } from "./words";

// Poetry's stage-wise drawing schedule: the drawings the architects issue to the project team
// at site, at a macro level, from their "Stage-wise drawing schedule" sheet. Each project type
// (category) has its own list, every one seeded from this sheet and kept by the admin in
// Setup (drawing-template events, derived in drawings.ts). A project's drawing register is
// generated from its category's list when BD opens it. Pure: nothing here reads a clock.
//
// Decisions where the sheet is silent (also in the notes for screen work):
// - Each stage maps to the site work it must come before (`DRAWING_STAGES.before`), a task of
//   the workflow template: Stage 1 Pre-start before m1 earthwork and setting out, Stage 2
//   Footing before m1 footing, Stage 3 Plinth beam before m1 plinth, Stage 4 Block work before
//   m2 ground floor block work, Stage 5 TF block work before m6 second floor block work (the
//   top floor's block work in the template), Stage 7 Flooring before m9 flooring and Stage 8
//   Finishing before m10 painting.
// - A drawing may name its own site work, where the sheet's "when to issue" says so: the
//   plinth beam layout (5) before m1 plinth; the roof slab and staircase drawings (6, 7)
//   before m3 ground floor roof slab, their site warning 35 days ahead (from the footing
//   stage); landscape and external works (17) before m10 compound wall.
// - Within milestone 1 the site work follows on over its weeks (`WORK_WEEKS`, the plan's
//   TASK_START_WEEKS), so the plan and the site dates agree.
// - Sheet numbers are the discipline's letter and Poetry's S.No ("S-04").
//
// Timelines (Poetry, 4 Dec): each drawing has a number of days, not a fixed date. The days
// depend on the plot size: four bands of plot area (`PLOT_BANDS`), the band filled in from the
// plot area BD entered for the project. Each list item carries its days for every band
// (`days`), seeded below and kept by the admin in Setup. The clock (worked out in drawings.ts)
// runs stage by stage: the first stage's drawings start when the project opens; each later
// stage's drawings start the day the last drawing of the stage before was uploaded; a drawing
// is due its days after its start. Lead days now only warn that the site work is near
// ("Needed on site in 5 days"); they no longer set a due date.

/**
 * Days before its site work that a drawing not yet received shows as needed on site, when
 * neither the drawing nor its list sets one. A warning only: the timeline sets the due date.
 */
export const DEFAULT_LEAD_DAYS = 7;

// ---- Plot-size bands and timelines ----

export type PlotBandId = "up-to-2000" | "2001-3000" | "3001-5000" | "above-5000";

type PlotBand = {
  id: PlotBandId;
  /** "Up to 2,000 sq ft". */
  label: string;
  /** "Up to 2,000": for a column head or a chip. */
  short: string;
  /** Plot area in sq ft, inclusive; `max` null for the last band. */
  min: number;
  max: number | null;
};

/** Plot area bands, smallest first. A drawing's days are set for each. */
export const PLOT_BANDS: PlotBand[] = [
  { id: "up-to-2000", label: "Up to 2,000 sq ft", short: "Up to 2,000", min: 0, max: 2000 },
  { id: "2001-3000", label: "2,001 to 3,000 sq ft", short: "2,001 to 3,000", min: 2001, max: 3000 },
  { id: "3001-5000", label: "3,001 to 5,000 sq ft", short: "3,001 to 5,000", min: 3001, max: 5000 },
  { id: "above-5000", label: "Above 5,000 sq ft", short: "Above 5,000", min: 5001, max: null },
];

export const PLOT_BAND_IDS: PlotBandId[] = PLOT_BANDS.map((b) => b.id);

/**
 * The band a project uses while its plot area is not entered: 2,001 to 3,000 sq ft, the usual
 * 40 x 60 ft Bengaluru plot. The project's drawings then say the plot area is missing (`bandMissing`).
 */
export const DEFAULT_PLOT_BAND: PlotBandId = "2001-3000";

export function plotBand(id: PlotBandId): PlotBand {
  return PLOT_BANDS.find((b) => b.id === id) ?? PLOT_BANDS[1];
}

/** The band of a plot area in sq ft; null when there is no area (0, negative or not entered). */
export function plotBandOf(area: number | null | undefined): PlotBandId | null {
  if (typeof area !== "number" || !Number.isFinite(area) || area <= 0) return null;
  if (area <= 2000) return "up-to-2000";
  if (area <= 3000) return "2001-3000";
  if (area <= 5000) return "3001-5000";
  return "above-5000";
}

/** A drawing's days for each band. */
export type BandDays = Record<PlotBandId, number>;

/** The fewest and most days a drawing's timeline may have. */
export const MIN_TIMELINE_DAYS = 1;
export const MAX_TIMELINE_DAYS = 120;

/** A whole number of days the admin may set. */
export function validTimelineDays(days: unknown): days is number {
  return typeof days === "number" && Number.isInteger(days) && days >= MIN_TIMELINE_DAYS && days <= MAX_TIMELINE_DAYS;
}

/** "5 days", "1 day". */
export function dayWords(days: number): string {
  return `${days} ${Math.abs(days) === 1 ? "day" : "days"}`;
}

function bandDays(values: [number, number, number, number]): BandDays {
  return { "up-to-2000": values[0], "2001-3000": values[1], "3001-5000": values[2], "above-5000": values[3] };
}

/**
 * Starting days for Poetry's sheet, by S.No, smallest band first: simple layouts a few days,
 * working and structural drawings more, bigger plots more. The admin changes them in Setup.
 */
const SNO_DAYS: Record<number, [number, number, number, number]> = {
  1: [7, 9, 12, 15], // Architectural floor plans
  2: [3, 4, 5, 6], // Column layout
  3: [4, 5, 7, 9], // Footing layout and details
  4: [7, 9, 12, 15], // Structural: footing, column, foundation
  5: [4, 5, 7, 9], // Plinth beam layout
  6: [7, 9, 12, 15], // Roof slab and beam structural
  7: [4, 5, 7, 9], // Staircase details
  8: [8, 10, 13, 16], // Working and setting-out drawings
  9: [6, 8, 10, 12], // Elevations and 3D views
  10: [5, 6, 8, 10], // Plumbing layout
  11: [5, 6, 8, 10], // Electrical layout
  13: [6, 8, 10, 12], // Grills, windows, doors, skylights
  15: [5, 6, 8, 10], // Tile layout and flooring
  16: [3, 4, 5, 6], // Painting codes and colours
  17: [5, 7, 9, 12], // Landscape and external works
};

/** Where a project type needs more days than the sheet's start: a farmhouse's landscape. */
const CATEGORY_DAYS: Partial<Record<CategoryId, Record<number, [number, number, number, number]>>> = {
  farmhouse: { 17: [7, 9, 12, 15] },
};

/** Starting days by discipline, for a drawing the admin adds without days. */
const DISCIPLINE_DAYS: Record<DrawingDiscipline, [number, number, number, number]> = {
  Architectural: [6, 8, 10, 12],
  Structural: [6, 8, 10, 12],
  "Structural / Architectural": [5, 6, 8, 10],
  Plumbing: [5, 6, 8, 10],
  Electrical: [5, 6, 8, 10],
  Fabrication: [6, 8, 10, 12],
  Finishes: [4, 5, 7, 9],
  Landscape: [5, 7, 9, 12],
};

/** The days a new drawing of a discipline starts with. */
export function defaultBandDays(discipline: DrawingDiscipline): BandDays {
  return bandDays(DISCIPLINE_DAYS[discipline] ?? DISCIPLINE_DAYS.Architectural);
}

/** A list item's days with every band filled (an older added drawing may carry none). */
export function fullBandDays(days: Partial<BandDays> | undefined, discipline: DrawingDiscipline): BandDays {
  const base = defaultBandDays(discipline);
  for (const id of PLOT_BAND_IDS) if (validTimelineDays(days?.[id])) base[id] = days?.[id] as number;
  return base;
}

/** A drawing's days for a band. */
export function daysFor(item: Pick<DrawingTemplateItem, "days" | "discipline">, band: PlotBandId): number {
  const days = item.days?.[band];
  return validTimelineDays(days) ? days : defaultBandDays(item.discipline)[band];
}

/**
 * The Head Architect: answers engineers' flags on drawings, sees every project's drawings and
 * the architects' status. Vikram leads the studio (the juniors work under him).
 */
export const HEAD_ARCHITECT: PersonId = "vikram";

/** Days a revision may wait for the engineer to receive it before it shows on the Head Architect's list. */
export const RECEIVE_WAIT_DAYS = 3;

/** Days the architect has to correct a drawing once the Head Architect accepts an error. */
export const RECTIFY_DAYS = 3;

/** Days ahead a drawing counts as due soon (team tasks, summaries). */
export const DUE_SOON_DAYS = 7;

export type DrawingDiscipline =
  | "Architectural"
  | "Structural"
  | "Structural / Architectural"
  | "Plumbing"
  | "Electrical"
  | "Fabrication"
  | "Finishes"
  | "Landscape";

export const DISCIPLINES: DrawingDiscipline[] = [
  "Architectural",
  "Structural",
  "Structural / Architectural",
  "Plumbing",
  "Electrical",
  "Fabrication",
  "Finishes",
  "Landscape",
];

/** The sheet letter of each discipline: "S-04". */
const DISCIPLINE_PREFIX: Record<DrawingDiscipline, string> = {
  Architectural: "A",
  Structural: "S",
  "Structural / Architectural": "S",
  Plumbing: "P",
  Electrical: "E",
  Fabrication: "FB",
  Finishes: "F",
  Landscape: "L",
};

/** Structural sheets are drawn by the Project Head; the rest by the team architect. */
function drawnByHead(discipline: DrawingDiscipline): boolean {
  return discipline === "Structural" || discipline === "Structural / Architectural";
}

// ---- Stages ----

type DrawingStage = {
  /** Poetry's stage number. There is no Stage 6 in the sheet. */
  no: number;
  /** "Footing". */
  name: string;
  /** The workflow template task it must come before. */
  before: string;
};

export const DRAWING_STAGES: DrawingStage[] = [
  { no: 1, name: "Setting out", before: "m1-earthwork" },
  { no: 2, name: "Footing", before: "m1-footing" },
  { no: 3, name: "Plinth beam", before: "m1-plinth" },
  { no: 4, name: "Block work", before: "m2-gf-blocks" },
  { no: 5, name: "TF block work", before: "m6-sf-blocks" },
  { no: 7, name: "Flooring", before: "m9-flooring" },
  { no: 8, name: "Finishing", before: "m10-painting" },
];

export function drawingStage(no: number): DrawingStage {
  return DRAWING_STAGES.find((s) => s.no === no) ?? DRAWING_STAGES[0];
}

/**
 * The construction stage (1 to 10) a drawing group is needed before: the stage of the site
 * work it comes before. Poetry's sheet numbers its groups 1 to 8 on its own; people read
 * "Stage" only for the ten building stages, so groups are named by when they are needed.
 */
export function neededBeforeStage(no: number): number {
  const before = drawingStage(no).before;
  const t = workflowTask(before);
  return (t ? workflowStage(t.stage).milestone : null) ?? 1;
}

/**
 * A drawing group's name, by when it is needed (step 1, D5): "Before stage 1 · Footing",
 * "Before stage 6 · TF block work". Never "Stage 5 TF block work" or "Stage 1, Pre-start".
 */
export function stageLabel(no: number): string {
  const name = drawingStage(no).name;
  // The work's name as written ("TF block work", never "tF block work").
  return `${drawingGroupName(neededBeforeStage(no))} · ${name}`;
}

/** Construction weeks the milestone 1 work starts in (the plan's own); other tasks start with their milestone. */
const WORK_WEEKS: Record<string, number> = TASK_START_WEEKS;

/** The construction week a site task is planned to start. */
function workWeek(templateId: string): number {
  if (WORK_WEEKS[templateId]) return WORK_WEEKS[templateId];
  const t = workflowTask(templateId);
  return t ? workflowStage(t.stage).from : 1;
}

/** Site work a drawing can be needed before: the template's engineering tasks of the construction milestones, in order. */
const GATED_WORK: { id: string; name: string; milestone: number }[] = WORKFLOW_TASKS.filter(
  (t) => t.track === "engineering" && workflowStage(t.stage).milestone !== null,
).map((t) => ({ id: t.id, name: t.name, milestone: workflowStage(t.stage).milestone ?? 0 }));

/** The order of site work, for "this drawing is needed by this task or any after it". -1 when not site work. */
export function workIndex(templateId: string): number {
  return GATED_WORK.findIndex((w) => w.id === templateId);
}

/** Where Poetry's sheet and the template name the same work differently: Stage 5 is "TF block work". */
const WORK_WORDS: Record<string, string> = { "m6-sf-blocks": "Top floor (SF) block work" };

/** The site work's name: "Footing", "GF roof slab". */
export function workName(templateId: string): string {
  return WORK_WORDS[templateId] ?? workflowTask(templateId)?.name ?? templateId;
}

/**
 * Design-track plan tasks the drawing register stands for (technical drawings, MEP drawings):
 * the architect's lists show the register's drawings in their place, so there is one set of
 * drawing tasks.
 */
export const REGISTER_PLAN_TASKS: ReadonlySet<string> = new Set(["pi-floor-plans", "pi-elevations", "pi-sections", "pi-structural", "m1-mep"]);

// ---- Poetry's sheet ----

/** One row of Poetry's sheet as printed. S.No 12 and 14 are not in the sheet. */
type ScheduleRow = { sno: number; stage: number; drawing: string; when: string; discipline: DrawingDiscipline };

export const POETRY_DRAWING_SCHEDULE: ScheduleRow[] = [
  { sno: 1, stage: 1, drawing: "Architectural Floor Plans", when: "Before starting the project", discipline: "Architectural" },
  { sno: 2, stage: 1, drawing: "Column Layout Drawing", when: "Before setting out / starting foundation work", discipline: "Structural" },
  { sno: 3, stage: 1, drawing: "Footing Layout & Details", when: "Before setting out / starting foundation work", discipline: "Structural" },
  {
    sno: 4,
    stage: 1,
    drawing: "Structural Drawings – Footing, Column & Foundation",
    when: "Before setting out / starting foundation work",
    discipline: "Structural",
  },
  { sno: 5, stage: 1, drawing: "Plinth Beam Layout & Structural Details", when: "During footing stage, before the related work", discipline: "Structural" },
  { sno: 6, stage: 1, drawing: "Roof Slab / Beam Structural Drawings", when: "During footing stage, before the related work", discipline: "Structural" },
  {
    sno: 7,
    stage: 1,
    drawing: "Staircase Structural Details / Sections",
    when: "During footing stage, before the related work",
    discipline: "Structural / Architectural",
  },
  { sno: 8, stage: 2, drawing: "Working / Setting-Out Drawings", when: "During footing stage, before the related work", discipline: "Architectural" },
  {
    sno: 9,
    stage: 3,
    drawing: "Elevation Drawings & 3D Views",
    when: "Before / during plinth beam stage, for elevation coordination",
    discipline: "Architectural",
  },
  { sno: 10, stage: 4, drawing: "Plumbing Layout – Water Supply & Sanitary Lines", when: "During block work", discipline: "Plumbing" },
  { sno: 11, stage: 4, drawing: "Electrical Layout – Switches, Sockets & Conduits", when: "During block work", discipline: "Electrical" },
  {
    sno: 13,
    stage: 5,
    drawing: "Grill, Window & Door frames & Shutter Details & Skylight details",
    when: "During TF block work",
    discipline: "Fabrication",
  },
  { sno: 15, stage: 7, drawing: "Tile Layout & Flooring Details & Hand railings", when: "During plastering work", discipline: "Finishes" },
  { sno: 16, stage: 8, drawing: "Painting Codes, Colour Schedule & Finish Details", when: "During flooring work", discipline: "Finishes" },
  { sno: 17, stage: 8, drawing: "Landscape & External Development Details", when: "During flooring work", discipline: "Landscape" },
];

/** Drawings that name their own site work and site warning days, by S.No (see the decisions above). */
const ROW_OVERRIDES: Record<number, { before?: string; leadDays?: number }> = {
  5: { before: "m1-plinth", leadDays: 14 },
  6: { before: "m3-gf-slab", leadDays: 35 },
  7: { before: "m3-gf-slab", leadDays: 35 },
  17: { before: "m10-compound" },
};

// ---- A category's list ----

/** One drawing on a category's list. */
export type DrawingTemplateItem = {
  /** Stable: "d04" for Poetry's S.No 4; "dt-e12" for one the admin added. A project's drawing is `${projectId}-${id}`. */
  id: string;
  /** Poetry's S.No, or null for a drawing the admin added. */
  sno: number | null;
  /** The number on the sheet: the S.No, or the next number for an added drawing. */
  number: number;
  stage: number;
  title: string;
  /** When to issue, in the sheet's words. */
  when: string;
  discipline: DrawingDiscipline;
  /** The workflow template task that cannot start until it is received. */
  before: string;
  /** Its own site warning (days before its site work), or null for the list's. */
  leadDays: number | null;
  /** Its timeline: days from its start to its due date, for each plot-size band. */
  days: BandDays;
};

export type DrawingTemplate = {
  category: CategoryId;
  /** Site warning days for drawings that set none. */
  leadDays: number;
  /** In order. */
  items: DrawingTemplateItem[];
};

export const DRAWING_CATEGORIES: CategoryId[] = ["city-villa", "farmhouse", "eco", "cement-blocks"];

/** The id of Poetry's S.No n: "d04". */
export function scheduleItemId(sno: number): string {
  return `d${String(sno).padStart(2, "0")}`;
}

/** Poetry's sheet as a list item, with the project type's starting days. */
export function itemFromRow(row: ScheduleRow, category: CategoryId = "city-villa"): DrawingTemplateItem {
  const o = ROW_OVERRIDES[row.sno] ?? {};
  const days = CATEGORY_DAYS[category]?.[row.sno] ?? SNO_DAYS[row.sno];
  return {
    id: scheduleItemId(row.sno),
    sno: row.sno,
    number: row.sno,
    stage: row.stage,
    title: row.drawing,
    when: row.when,
    discipline: row.discipline,
    before: o.before ?? drawingStage(row.stage).before,
    leadDays: o.leadDays ?? null,
    days: days ? bandDays(days) : defaultBandDays(row.discipline),
  };
}

/** Every category's list as seeded: Poetry's sheet for each project type (a farmhouse's landscape takes longer) until the admin changes one. */
export function seedDrawingTemplates(): Record<CategoryId, DrawingTemplate> {
  const out = {} as Record<CategoryId, DrawingTemplate>;
  for (const category of DRAWING_CATEGORIES)
    out[category] = { category, leadDays: DEFAULT_LEAD_DAYS, items: POETRY_DRAWING_SCHEDULE.map((row) => itemFromRow(row, category)) };
  return out;
}

/** "S-04", "FB-13". */
export function sheetOf(item: Pick<DrawingTemplateItem, "discipline" | "number">): string {
  return `${DISCIPLINE_PREFIX[item.discipline]}-${String(item.number).padStart(2, "0")}`;
}

/**
 * Who draws a drawing on a project: structural sheets the Project Head, the rest the first
 * architect on the team (the Project Head when there is none).
 */
export function drawingAssignee(team: { head: PersonId; architects: PersonId[] }, discipline: DrawingDiscipline): PersonId {
  if (drawnByHead(discipline)) return team.head;
  return team.architects[0] ?? team.head;
}

/** The site warning days a drawing uses: its own, else its list's. */
export function leadDaysOf(item: Pick<DrawingTemplateItem, "leadDays">, template: Pick<DrawingTemplate, "leadDays">): number {
  return item.leadDays ?? template.leadDays;
}

/** When the site work starts by the template's weeks (a project without a plan): the Monday of its construction week. */
export function siteWorkStart(anchors: PlanAnchors, before: string): string {
  return weekStart(anchors, "construction", workWeek(before));
}

/** The date `days` after `start`: a drawing's due date from its start and timeline. */
export function dueFrom(start: string, days: number): string {
  return addDays(start, days);
}

// ---- Where screens link (screens may move; change them here) ----

export const DRAWING_HREF = {
  /** A project's drawings, by stage (the design area's Drawings section, beside Tasks). */
  project: (id: ProjectId) => `/staff/projects/${id}/drawings`,
  /** One drawing on its project's list. */
  drawing: (projectId: ProjectId, drawingId: string) => `/staff/projects/${projectId}/drawings#${drawingId}`,
  /** An architect's own drawing tasks. */
  architect: "/staff/architect/tasks",
  /** The Head Architect's Today. */
  head: "/staff/architect",
  /** The architects' status and scores. */
  team: "/staff/architect/team",
  /** The site engineer's drawings: to receive, tasks waiting on drawings, flags raised. */
  site: "/staff/site/drawings",
  siteProject: (id: ProjectId) => `/staff/site/drawings?project=${id}`,
  /** The admin's lists, in Setup. */
  setup: "/staff/admin/setup",
};

/** Said wherever the gate stops site work. */
export const GATE_NOTE = "Work starts only once the drawing is uploaded and received here. Phone or WhatsApp does not count.";
