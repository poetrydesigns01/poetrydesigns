/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { projects, type CategoryId, type PersonId, type ProjectId } from "./firm-data";
import {
  drawingAssignee,
  itemFromRow,
  POETRY_DRAWING_SCHEDULE,
  scheduleItemId,
  sheetOf,
  type DrawingDiscipline,
  type DrawingTemplateItem,
} from "./drawing-schedule";

// Drawings: the event shapes, the drawings each seeded project has beyond Poetry's list, and
// what happened to every drawing before the demo, written as events so one derivation
// (drawings.ts) reads the seed and the tab alike. Fictional: every sheet, note and date is
// made up. Nothing here reads a clock.

// ---- Events ----

/** error: something on the sheet is wrong. late: the site is waiting for it. missing: a detail is not on it. */
export type DrawingFlagKind = "error" | "late" | "missing";

export const FLAG_WORDS: Record<DrawingFlagKind, string> = {
  error: "Error",
  late: "Late",
  missing: "Detail missing",
};

/** What the admin may change on a drawing of a category's list. */
export type DrawingTemplatePatch = Partial<Pick<DrawingTemplateItem, "title" | "stage" | "when" | "discipline" | "before">>;

export type DrawingEventBody =
  // ---- A project's drawings ----
  /** An architect uploads a revision in the app: rev 1, then 2, ... */
  | { kind: "drawing.uploaded"; projectId: ProjectId; drawingId: string; rev: number; file: string; note?: string }
  /** The project's site engineer received that revision in the app. Only this opens the site work. */
  | { kind: "drawing.received"; projectId: ProjectId; drawingId: string; rev: number }
  /** A site engineer flags a drawing to the Head Architect. `rev` is the revision it is about (none for a late one). */
  | { kind: "drawing.flagged"; projectId: ProjectId; drawingId: string; flagId: string; flag: DrawingFlagKind; note: string; rev?: number }
  /** The Head Architect accepts the flag (the drawing's architect corrects it) or closes it as not an error. */
  | { kind: "drawing.flag-answered"; projectId: ProjectId; drawingId: string; flagId: string; answer: "accept" | "close"; note?: string }
  /** The architect's corrected revision, answering an accepted flag. The flag closes once the engineer receives it. */
  | { kind: "drawing.rectified"; projectId: ProjectId; drawingId: string; flagId: string; rev: number; file: string; note?: string }
  // ---- The admin's lists, one per project type (Setup) ----
  | { kind: "drawing-template.added"; category: CategoryId; item: DrawingTemplateItem; reason?: string }
  | { kind: "drawing-template.edited"; category: CategoryId; itemId: string; title: string; patch: DrawingTemplatePatch; reason?: string }
  | { kind: "drawing-template.removed"; category: CategoryId; itemId: string; title: string; reason: string }
  /** `to` is the drawing's new place in the list, from 0. */
  | { kind: "drawing-template.moved"; category: CategoryId; itemId: string; title: string; from: number; to: number }
  /** A drawing's own lead days (`itemId`), or the list's default when no `itemId`. null puts a drawing back on the default. */
  | { kind: "drawing-template.lead-set"; category: CategoryId; itemId?: string; title?: string; from: number | null; to: number | null };

export type DrawingEventKind = DrawingEventBody["kind"];

export const DRAWING_KINDS = new Set<string>([
  "drawing.uploaded",
  "drawing.received",
  "drawing.flagged",
  "drawing.flag-answered",
  "drawing.rectified",
  "drawing-template.added",
  "drawing-template.edited",
  "drawing-template.removed",
  "drawing-template.moved",
  "drawing-template.lead-set",
] satisfies DrawingEventKind[]);

/** A seed fact in event form: the same derivation reads it and the tab's events. */
export type SeedDrawingEvent = DrawingEventBody & { id: string; at: string; by: PersonId };

// ---- Drawings beyond Poetry's list ----

/**
 * A sheet a seeded project has beyond its list (the site asked for it): kept under the stage
 * it belongs with, needed before one site task. `target` is its own date.
 */
export type ExtraDrawingSeed = {
  id: string;
  projectId: ProjectId;
  sheet: string;
  title: string;
  stage: number;
  discipline: DrawingDiscipline;
  /** The workflow template task it is needed before. */
  before: string;
  target: string;
  by: PersonId;
};

export const extraDrawings: ExtraDrawingSeed[] = [
  { id: "dr-iyer-s202", projectId: "iyer", sheet: "S-202", title: "First floor roof slab reinforcement", stage: 1, discipline: "Structural", before: "m5-ff-slab", target: "2026-11-09", by: "vikram" },
  { id: "dr-iyer-s212", projectId: "iyer", sheet: "S-212", title: "Lintel and sunshade detail, first floor", stage: 4, discipline: "Structural", before: "m5-ff-slab", target: "2026-11-09", by: "ananya" },
  { id: "dr-iyer-e201", projectId: "iyer", sheet: "E-201", title: "Electrical conduit layout, first floor slab", stage: 4, discipline: "Electrical", before: "m5-ff-slab", target: "2026-11-12", by: "ananya" },
  { id: "dr-iyer-p201", projectId: "iyer", sheet: "P-201", title: "Plumbing sleeves, first floor slab", stage: 4, discipline: "Plumbing", before: "m5-ff-slab", target: "2026-11-06", by: "ananya" },
  { id: "dr-nair-a140", projectId: "nair", sheet: "A-140", title: "Plaster bands and drip moulds", stage: 7, discipline: "Architectural", before: "m8-plastering", target: "2026-09-21", by: "ananya" },
  { id: "dr-nair-a130", projectId: "nair", sheet: "A-130", title: "Bathroom tile elevations", stage: 7, discipline: "Architectural", before: "m9-flooring", target: "2026-11-09", by: "karan" },
  { id: "dr-nair-a150", projectId: "nair", sheet: "A-150", title: "Door schedule", stage: 7, discipline: "Architectural", before: "m9-doors", target: "2026-11-24", by: "karan" },
  { id: "dr-bhat-s202", projectId: "bhat", sheet: "S-202", title: "First floor roof slab reinforcement", stage: 1, discipline: "Structural", before: "m5-ff-slab", target: "2026-10-28", by: "lakshmi" },
];

/** Older drawing ids (the site's first drawing list) folded into a list drawing: old id to `${projectId}-${itemId}`. */
export const LEGACY_DRAWING_IDS: Record<string, string> = {
  "dr-iyer-a102": "iyer-d01",
  "dr-iyer-a401": "iyer-d13",
  "dr-nair-a121": "nair-d15",
  "dr-dsouza-a101": "dsouza-d01",
};

/** Who draws a list drawing where it is not the usual (see drawingAssignee): project, item id, person. */
export const DRAWING_ASSIGNEES: Partial<Record<ProjectId, Record<string, PersonId>>> = {
  nair: { d13: "karan", d16: "karan", d17: "karan" },
  dsouza: { d10: "karan", d11: "karan" },
};

// ---- What happened before the demo ----

/** One drawing's upload and receipt: [item id, uploaded, received?]. A plain date gets 11:30 for the upload and 16:00 for the receipt. */
type Fact = [item: string, uploaded: string, received?: string];

type FlagSeed = {
  projectId: ProjectId;
  /** A list item id ("d11") or an extra drawing's id. */
  item: string;
  flag: DrawingFlagKind;
  note: string;
  at: string;
  by: PersonId;
  answer?: { answer: "accept" | "close"; note: string; at: string };
  /** The corrected revision and when the engineer received it. */
  fix?: { at: string; received?: string; note?: string };
};

const FACTS: Partial<Record<ProjectId, Fact[]>> = {
  fernandes: [
    ["d01", "2025-08-28", "2025-08-29"],
    ["d02", "2025-08-29", "2025-08-30"],
    ["d03", "2025-08-29", "2025-08-30"],
    ["d04", "2025-09-03", "2025-09-04"],
    ["d05", "2025-09-18", "2025-09-19"],
    ["d06", "2025-10-16", "2025-10-17"],
    ["d07", "2025-10-20", "2025-10-21"],
    ["d08", "2025-09-08", "2025-09-08T17:00"],
    ["d09", "2025-09-26", "2025-09-27"],
    ["d10", "2025-10-24", "2025-10-25"],
    ["d11", "2025-10-30", "2025-10-31"],
    ["d13", "2026-01-14", "2026-01-15"],
    ["d15", "2026-05-08", "2026-05-09"],
    ["d16", "2026-06-12", "2026-06-13"],
    ["d17", "2026-06-14", "2026-06-15"],
  ],
  iyer: [
    ["d01", "2026-07-10", "2026-07-17T12:00"],
    ["d02", "2026-07-09", "2026-07-10"],
    ["d03", "2026-07-09", "2026-07-10"],
    ["d04", "2026-07-13", "2026-07-14"],
    ["d05", "2026-07-31", "2026-08-01"],
    ["d06", "2026-08-28", "2026-08-29"],
    ["d07", "2026-09-02", "2026-09-03"],
    ["d08", "2026-07-17", "2026-07-18"],
    ["d09", "2026-08-08", "2026-08-10"],
    ["d10", "2026-09-04", "2026-09-05"],
    ["d11", "2026-09-10", "2026-09-11"],
    ["dr-iyer-s202", "2026-11-03", "2026-11-04T11:30"],
    ["dr-iyer-s212", "2026-11-10T15:00"],
  ],
  nair: [
    ["d01", "2026-03-13", "2026-03-14"],
    ["d02", "2026-03-12", "2026-03-13"],
    ["d03", "2026-03-12", "2026-03-13"],
    ["d04", "2026-03-16", "2026-03-17"],
    ["d05", "2026-04-06", "2026-04-07"],
    ["d06", "2026-05-01", "2026-05-02"],
    ["d07", "2026-05-04", "2026-05-05"],
    ["d08", "2026-03-20", "2026-03-21"],
    ["d09", "2026-04-17", "2026-04-18"],
    ["d10", "2026-05-11", "2026-05-12"],
    ["d11", "2026-05-13", "2026-05-14"],
    ["d13", "2026-08-10", "2026-08-11"],
    ["d15", "2026-10-15", "2026-10-16T15:00"],
    ["dr-nair-a140", "2026-09-18", "2026-09-19T17:20"],
  ],
  dsouza: [
    ["d01", "2026-08-28", "2026-09-02T12:00"],
    ["d02", "2026-08-27", "2026-08-28"],
    ["d03", "2026-08-27", "2026-08-28"],
    ["d04", "2026-08-31", "2026-09-01"],
    ["d05", "2026-09-18", "2026-09-19"],
    ["d06", "2026-10-16", "2026-10-17"],
    ["d07", "2026-11-06", "2026-11-07"],
    ["d08", "2026-09-04", "2026-09-05"],
    ["d09", "2026-09-25", "2026-09-26"],
    ["d10", "2026-10-26", "2026-10-27"],
    ["d11", "2026-11-04"],
  ],
  bhat: [
    ["d01", "2026-06-26", "2026-06-27"],
    ["d02", "2026-06-25", "2026-06-26"],
    ["d03", "2026-06-25", "2026-06-26"],
    ["d04", "2026-06-29", "2026-06-30"],
    ["d05", "2026-07-17", "2026-07-18"],
    ["d06", "2026-08-20", "2026-08-21"],
    ["d07", "2026-08-14", "2026-08-15"],
    ["d08", "2026-07-09", "2026-07-10"],
    ["d09", "2026-08-01", "2026-08-03"],
    ["d10", "2026-08-24", "2026-08-25"],
    ["d11", "2026-08-28", "2026-08-29"],
    ["d13", "2026-11-02", "2026-11-03"],
    ["dr-bhat-s202", "2026-10-28", "2026-10-29T16:00"],
  ],
};

const FLAGS: FlagSeed[] = [
  {
    projectId: "fernandes",
    item: "d11",
    flag: "missing",
    note: "Fan points are not marked in the bedrooms.",
    at: "2025-11-02T10:00",
    by: "suresh",
    answer: { answer: "close", note: "Fan points are on sheet 2 of E-11, sent with it.", at: "2025-11-03T12:00" },
  },
  {
    projectId: "iyer",
    item: "d11",
    flag: "error",
    note: "Kitchen sockets are on the wrong wall.",
    at: "2026-09-12T10:30",
    by: "suresh",
    answer: { answer: "accept", note: "Move them to the counter wall.", at: "2026-09-12T18:00" },
    fix: { at: "2026-09-16T12:00", received: "2026-09-16T17:00", note: "Sockets moved to the counter wall." },
  },
  {
    projectId: "iyer",
    item: "d06",
    flag: "missing",
    note: "Slab drop at the toilets is not shown.",
    at: "2026-09-30T09:40",
    by: "suresh",
    answer: { answer: "close", note: "The drop is on sheet 2 of S-06. Shown to Suresh on site.", at: "2026-10-01T11:00" },
  },
  {
    projectId: "nair",
    item: "d13",
    flag: "error",
    note: "Skylight frame is 100 mm bigger than the slab opening.",
    at: "2026-08-12T09:15",
    by: "suresh",
    answer: { answer: "accept", note: "Match the frame to the opening on S-06.", at: "2026-08-12T17:00" },
    fix: { at: "2026-08-18T15:00", received: "2026-08-19T10:00", note: "Frame sized to the opening." },
  },
  {
    projectId: "nair",
    item: "dr-nair-a130",
    flag: "late",
    note: "Tiling crew starts on 30 Nov. We need the bathroom elevations.",
    at: "2026-11-10T10:00",
    by: "suresh",
  },
  {
    projectId: "bhat",
    item: "d13",
    flag: "error",
    note: "Kitchen window sill at 750 mm clashes with the counter.",
    at: "2026-11-05T11:20",
    by: "ravi",
    answer: { answer: "accept", note: "Raise the kitchen sill to 1,050 mm.", at: "2026-11-06T11:00" },
  },
  {
    projectId: "dsouza",
    item: "d07",
    flag: "error",
    note: "Riser heights do not add up to the floor height.",
    at: "2026-11-09T16:30",
    by: "ravi",
  },
];

/** A list drawing's id on a project, or an extra drawing's own id. */
export function projectDrawingId(projectId: ProjectId, item: string): string {
  return item.startsWith("dr-") ? item : `${projectId}-${item}`;
}

/** The sheet a seeded file is named after. */
function seedSheet(projectId: ProjectId, item: string): string {
  const extra = extraDrawings.find((d) => d.id === item);
  if (extra) return extra.sheet;
  const row = POETRY_DRAWING_SCHEDULE.find((r) => scheduleItemId(r.sno) === item);
  return row ? sheetOf(itemFromRow(row)) : item;
}

function stamp(at: string, time: string): string {
  return at.length > 10 ? at : `${at}T${time}`;
}

/** Who drew a seeded drawing: the extra's own architect, the project's override, or the usual rule. */
function seedDrawer(projectId: ProjectId, item: string): PersonId {
  const extra = extraDrawings.find((d) => d.id === item);
  if (extra) return extra.by;
  const p = projects.find((x) => x.id === projectId);
  const row = POETRY_DRAWING_SCHEDULE.find((r) => scheduleItemId(r.sno) === item);
  if (!p || !row) return "vikram";
  return drawingAssignee(p.team, row.discipline, DRAWING_ASSIGNEES[projectId]?.[item]);
}

function seedEngineer(projectId: ProjectId): PersonId {
  return projects.find((x) => x.id === projectId)?.team.engineers[0] ?? "suresh";
}

/** Every drawing fact before the demo, as events, oldest first. */
export const seedDrawingEvents: SeedDrawingEvent[] = (() => {
  const out: (DrawingEventBody & { at: string; by: PersonId })[] = [];
  for (const [projectId, facts] of Object.entries(FACTS) as [ProjectId, Fact[]][]) {
    for (const [item, uploaded, received] of facts) {
      const drawingId = projectDrawingId(projectId, item);
      const file = `${seedSheet(projectId, item)} rev 1.pdf`;
      out.push({ kind: "drawing.uploaded", projectId, drawingId, rev: 1, file, at: stamp(uploaded, "11:30"), by: seedDrawer(projectId, item) });
      if (received) out.push({ kind: "drawing.received", projectId, drawingId, rev: 1, at: stamp(received, "16:00"), by: seedEngineer(projectId) });
    }
  }
  FLAGS.forEach((f, i) => {
    const drawingId = projectDrawingId(f.projectId, f.item);
    const flagId = `fl-seed-${i + 1}`;
    const uploaded = FACTS[f.projectId]?.some(([item]) => item === f.item);
    out.push({
      kind: "drawing.flagged",
      projectId: f.projectId,
      drawingId,
      flagId,
      flag: f.flag,
      note: f.note,
      rev: uploaded ? 1 : undefined,
      at: f.at,
      by: f.by,
    });
    if (f.answer)
      out.push({ kind: "drawing.flag-answered", projectId: f.projectId, drawingId, flagId, answer: f.answer.answer, note: f.answer.note, at: f.answer.at, by: "vikram" });
    if (f.fix) {
      const file = `${seedSheet(f.projectId, f.item)} rev 2.pdf`;
      out.push({ kind: "drawing.rectified", projectId: f.projectId, drawingId, flagId, rev: 2, file, note: f.fix.note, at: f.fix.at, by: seedDrawer(f.projectId, f.item) });
      if (f.fix.received) out.push({ kind: "drawing.received", projectId: f.projectId, drawingId, rev: 2, at: f.fix.received, by: f.by });
    }
  });
  return out
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((e, i) => ({ ...e, id: `ds${i + 1}` }) as SeedDrawingEvent);
})();
