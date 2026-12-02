/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { CategoryId, PersonId, ProjectId } from "./firm-data";
import { addDays } from "./format";
import { TASK_START_WEEKS, weekStart, type PlanAnchors } from "./workflow-plan";
import { WORKFLOW_TASKS, workflowStage, workflowTask } from "./workflow-template";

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
//   before m3 ground floor roof slab, with 35 lead days so they go out during the footing
//   stage; landscape and external works (17) before m10 compound wall.
// - Within milestone 1 the site work follows on over its weeks (`WORK_WEEKS`, the plan's
//   TASK_START_WEEKS), so the plan and the target dates agree.
// - Target date = planned start of the site work it serves (the project's plan task, else the
//   template's week) minus its lead days (default 7, "early enough for review and approval").
// - Sheet numbers are the discipline's letter and Poetry's S.No ("S-04").

/** Poetry's sheet note, kept with the list. */
export const SCHEDULE_NOTE =
  "This is a recommended coordination sequence. Issue each drawing early enough for review and approval before the related site activity begins.";

/** Days before the site work a drawing is due, when neither the drawing nor its list sets one. */
export const DEFAULT_LEAD_DAYS = 7;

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
export const DISCIPLINE_PREFIX: Record<DrawingDiscipline, string> = {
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
export function drawnByHead(discipline: DrawingDiscipline): boolean {
  return discipline === "Structural" || discipline === "Structural / Architectural";
}

// ---- Stages ----

export type DrawingStage = {
  /** Poetry's stage number. There is no Stage 6 in the sheet. */
  no: number;
  /** "Footing". */
  name: string;
  /** The workflow template task it must come before. */
  before: string;
};

export const DRAWING_STAGES: DrawingStage[] = [
  { no: 1, name: "Pre-start", before: "m1-earthwork" },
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

/** "Stage 2, Footing". */
export function stageLabel(no: number): string {
  return `Stage ${no}, ${drawingStage(no).name}`;
}

/** Construction weeks the milestone 1 work starts in (the plan's own); other tasks start with their milestone. */
export const WORK_WEEKS: Record<string, number> = TASK_START_WEEKS;

/** The construction week a site task is planned to start. */
export function workWeek(templateId: string): number {
  if (WORK_WEEKS[templateId]) return WORK_WEEKS[templateId];
  const t = workflowTask(templateId);
  return t ? workflowStage(t.stage).from : 1;
}

/** Site work a drawing can be needed before: the template's engineering tasks of the construction milestones, in order. */
export const GATED_WORK: { id: string; name: string; milestone: number }[] = WORKFLOW_TASKS.filter(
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
export type ScheduleRow = { sno: number; stage: number; drawing: string; when: string; discipline: DrawingDiscipline };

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

/** Drawings that name their own site work and lead days, by S.No (see the decisions above). */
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
  /** Its own lead days, or null for the list's. */
  leadDays: number | null;
};

export type DrawingTemplate = {
  category: CategoryId;
  /** Lead days for drawings that set none. */
  leadDays: number;
  /** In order. */
  items: DrawingTemplateItem[];
};

export const DRAWING_CATEGORIES: CategoryId[] = ["city-villa", "farmhouse", "eco", "cement-blocks"];

/** The id of Poetry's S.No n: "d04". */
export function scheduleItemId(sno: number): string {
  return `d${String(sno).padStart(2, "0")}`;
}

/** Poetry's sheet as a list item. */
export function itemFromRow(row: ScheduleRow): DrawingTemplateItem {
  const o = ROW_OVERRIDES[row.sno] ?? {};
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
  };
}

/** Every category's list as seeded: Poetry's sheet, the same for each project type until the admin changes one. */
export function seedDrawingTemplates(): Record<CategoryId, DrawingTemplate> {
  const out = {} as Record<CategoryId, DrawingTemplate>;
  for (const category of DRAWING_CATEGORIES)
    out[category] = { category, leadDays: DEFAULT_LEAD_DAYS, items: POETRY_DRAWING_SCHEDULE.map(itemFromRow) };
  return out;
}

/** "S-04", "FB-13". */
export function sheetOf(item: Pick<DrawingTemplateItem, "discipline" | "number">): string {
  return `${DISCIPLINE_PREFIX[item.discipline]}-${String(item.number).padStart(2, "0")}`;
}

/**
 * Who draws a drawing on a project: structural sheets the Project Head, the rest the first
 * architect on the team (the Project Head when there is none). `override` is a seed's or a
 * drawing's own choice.
 */
export function drawingAssignee(
  team: { head: PersonId; architects: PersonId[] },
  discipline: DrawingDiscipline,
  override?: PersonId,
): PersonId {
  if (override) return override;
  if (drawnByHead(discipline)) return team.head;
  return team.architects[0] ?? team.head;
}

/** The lead days a drawing uses: its own, else its list's. */
export function leadDaysOf(item: Pick<DrawingTemplateItem, "leadDays">, template: Pick<DrawingTemplate, "leadDays">): number {
  return item.leadDays ?? template.leadDays;
}

/** When a drawing is due: the planned start of the site work it serves, less its lead days. */
export function drawingTarget(anchors: PlanAnchors, before: string, leadDays: number): string {
  return addDays(weekStart(anchors, "construction", workWeek(before)), -leadDays);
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
  /** An architect's score with its parts. */
  performance: (person: PersonId) => `/staff/admin/performance/${person}`,
};

/** Said wherever the gate stops site work. */
export const GATE_NOTE = "Work starts only once the drawing is uploaded and received here. Phone or WhatsApp does not count.";
