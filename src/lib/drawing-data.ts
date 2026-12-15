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
  type BandDays,
  type DrawingDiscipline,
  type DrawingTemplateItem,
} from "./drawing-schedule";

// Drawings: the event shapes, the drawings each seeded project has beyond Poetry's list, and
// what happened to every drawing before the demo, written as events so one derivation
// (drawings.ts) reads the seed and the tab alike. Fictional: every sheet, note and date is
// made up. Nothing here reads a clock.

// ---- Events ----

/**
 * error: something on the sheet is wrong. missing: a detail is not on it. late: the site is
 * waiting for it (older flags only: since 12 Dec the site chases a late drawing instead, a
 * drawing comment of type "chase", and only the Project Manager flags, error or missing).
 */
export type DrawingFlagKind = "error" | "late" | "missing";

/** The kinds the Project Manager may flag a drawing back with (Poetry, 12 Dec). */
export const PM_FLAG_KINDS: DrawingFlagKind[] = ["error", "missing"];

/** A drawing comment: a question about the sheet, a reply to one, or the site chasing a drawing not uploaded yet. */
export type DrawingCommentKind = "query" | "reply" | "chase";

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
  /**
   * The house's Project Manager accepted that revision in the app ("Accept"). Only this opens the
   * site work. Older records: the project's engineer received it. Accepting again after the
   * architect replied to a flag (no new revision) closes the flag.
   */
  | { kind: "drawing.received"; projectId: ProjectId; drawingId: string; rev: number }
  /**
   * The Project Manager flags a drawing back to its architect (error or detail missing), with a
   * comment. Older records: a site engineer flagged it to the Head Architect. `rev` is the
   * revision it is about (none for a late one).
   */
  | { kind: "drawing.flagged"; projectId: ProjectId; drawingId: string; flagId: string; flag: DrawingFlagKind; note: string; rev?: number }
  /** The drawing's architect answers a flag with a reply instead of a new revision: it goes back to the Project Manager. */
  | { kind: "drawing.flag-replied"; projectId: ProjectId; drawingId: string; flagId: string; note: string }
  /** A query on a drawing, a reply to one, or a chase for a drawing not uploaded: by the site people and architects on the house. */
  | { kind: "drawing.comment"; projectId: ProjectId; drawingId: string; commentId: string; type: DrawingCommentKind; text: string }
  /**
   * Someone who asked a question on a drawing has opened it and read the reply: the row that told
   * them of the answer clears. A marker only: not a step, never in the record.
   */
  | { kind: "drawing.seen"; projectId: ProjectId; drawingId: string }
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
  /** A drawing's own site warning days (`itemId`), or the list's default when no `itemId`. null puts a drawing back on the default. */
  | { kind: "drawing-template.lead-set"; category: CategoryId; itemId?: string; title?: string; from: number | null; to: number | null }
  /** A drawing's timeline days for one or more plot-size bands: only the bands that changed. */
  | { kind: "drawing-template.days-set"; category: CategoryId; itemId: string; title: string; from: Partial<BandDays>; to: Partial<BandDays>; reason?: string };

export type DrawingEventKind = DrawingEventBody["kind"];

export const DRAWING_KINDS = new Set<string>([
  "drawing.uploaded",
  "drawing.received",
  "drawing.flagged",
  "drawing.flag-answered",
  "drawing.rectified",
  "drawing.flag-replied",
  "drawing.comment",
  "drawing.seen",
  "drawing-template.added",
  "drawing-template.edited",
  "drawing-template.removed",
  "drawing-template.moved",
  "drawing-template.lead-set",
  "drawing-template.days-set",
] satisfies DrawingEventKind[]);

/** A seed fact in event form: the same derivation reads it and the tab's events. */
type SeedDrawingEvent = DrawingEventBody & { id: string; at: string; by: PersonId };

// ---- Drawings beyond Poetry's list ----

/**
 * A sheet a seeded project has beyond its list (the site asked for it): kept under the stage
 * it belongs with, needed before one site task. Its clock runs on its own: it starts the day
 * the site asked for it (`askedOn`) and is due `days` later, whatever its stage.
 */
type ExtraDrawingSeed = {
  id: string;
  projectId: ProjectId;
  sheet: string;
  title: string;
  stage: number;
  discipline: DrawingDiscipline;
  /** The workflow template task it is needed before. */
  before: string;
  /** The day the site asked for it: its clock starts. */
  askedOn: string;
  /** Its timeline in days. */
  days: number;
  by: PersonId;
};

export const extraDrawings: ExtraDrawingSeed[] = [
  { id: "dr-iyer-s202", projectId: "iyer", sheet: "S-202", title: "First floor roof slab reinforcement", stage: 1, discipline: "Structural", before: "m5-ff-slab", askedOn: "2026-10-27", days: 7, by: "vikram" },
  { id: "dr-iyer-s212", projectId: "iyer", sheet: "S-212", title: "Lintel and sunshade detail, first floor", stage: 4, discipline: "Structural", before: "m5-ff-slab", askedOn: "2026-11-03", days: 7, by: "ananya" },
  { id: "dr-iyer-e201", projectId: "iyer", sheet: "E-201", title: "Electrical conduit layout, first floor slab", stage: 4, discipline: "Electrical", before: "m5-ff-slab", askedOn: "2026-11-06", days: 6, by: "ananya" },
  { id: "dr-iyer-p201", projectId: "iyer", sheet: "P-201", title: "Plumbing sleeves, first floor slab", stage: 4, discipline: "Plumbing", before: "m5-ff-slab", askedOn: "2026-10-30", days: 7, by: "ananya" },
  { id: "dr-bhat-s202", projectId: "bhat", sheet: "S-202", title: "First floor roof slab reinforcement", stage: 1, discipline: "Structural", before: "m5-ff-slab", askedOn: "2026-10-21", days: 7, by: "lakshmi" },
];

/** Older drawing ids (the site's first drawing list) folded into a list drawing: old id to `${projectId}-${itemId}`. */
export const LEGACY_DRAWING_IDS: Record<string, string> = {
  "dr-iyer-a102": "iyer-d01",
  "dr-iyer-a401": "iyer-d13",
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

// The clock (drawings.ts): the first stage starts when the project opens, each later stage when
// the stage before is all uploaded, each drawing due its days later (the project's plot band).
// Most go out on time; a few are late on purpose: Iyer A-09 (2 days), Bhat A-08, E-11 and F-16
// (Karan), the cottage's S-07 (2) and A-01 (Karan, 7). Today the cottage's stage 3 and Sharma's
// stage 1 are running, and the sheets the site asked for since (extraDrawings) carry the live
// story.
const FACTS: Partial<Record<ProjectId, Fact[]>> = {
  // Opened 14 Jul 2025, 3,600 sq ft plot.
  fernandes: [
    ["d02", "2025-07-18", "2025-07-19"],
    ["d03", "2025-07-20", "2025-07-21"],
    ["d05", "2025-07-21", "2025-07-22"],
    ["d07", "2025-07-21", "2025-07-22"],
    ["d01", "2025-07-24", "2025-07-25"],
    ["d04", "2025-07-25", "2025-07-26"],
    ["d06", "2025-07-25", "2025-07-26"],
    ["d08", "2025-08-06", "2025-08-07"],
    ["d09", "2025-08-14", "2025-08-15"],
    ["d10", "2025-08-21", "2025-08-22"],
    ["d11", "2025-08-22", "2025-08-23"],
    ["d13", "2025-09-01", "2025-09-02"],
    ["d15", "2025-09-08", "2025-09-09"],
    ["d16", "2025-09-12", "2025-09-13"],
    ["d17", "2025-09-19", "2025-09-20"],
  ],
  // Opened 25 May 2026, 2,993 sq ft plot.
  iyer: [
    ["d02", "2026-05-28", "2026-05-29"],
    ["d03", "2026-05-29", "2026-05-30"],
    ["d05", "2026-05-30", "2026-06-01"],
    ["d07", "2026-05-30", "2026-06-01"],
    ["d01", "2026-06-02", "2026-06-04T12:00"],
    ["d06", "2026-06-02", "2026-06-03"],
    ["d04", "2026-06-03", "2026-06-04"],
    ["d08", "2026-06-12", "2026-06-13"],
    ["d09", "2026-06-22", "2026-06-23"],
    ["d10", "2026-06-26", "2026-06-27"],
    ["d11", "2026-06-27", "2026-06-29"],
    ["d13", "2026-07-03", "2026-07-04"],
    ["d15", "2026-07-08", "2026-07-09"],
    ["d16", "2026-07-11", "2026-07-13"],
    ["d17", "2026-07-15", "2026-07-16"],
    ["dr-iyer-s202", "2026-11-03", "2026-11-04T11:30"],
    ["dr-iyer-s212", "2026-11-10T15:00"],
  ],
  // Opened 11 May 2026, 1,800 sq ft plot.
  bhat: [
    ["d02", "2026-05-13", "2026-05-14"],
    ["d03", "2026-05-15", "2026-05-16"],
    ["d05", "2026-05-15", "2026-05-16"],
    ["d07", "2026-05-15", "2026-05-16"],
    ["d01", "2026-05-18", "2026-05-19"],
    ["d04", "2026-05-18", "2026-05-19"],
    ["d06", "2026-05-18", "2026-05-19"],
    ["d08", "2026-05-28", "2026-05-29"],
    ["d09", "2026-06-03", "2026-06-04"],
    ["d10", "2026-06-08", "2026-06-09"],
    ["d11", "2026-06-11", "2026-06-12"],
    ["d13", "2026-06-17", "2026-06-18"],
    ["d15", "2026-06-22", "2026-06-23"],
    ["d16", "2026-06-26", "2026-06-27"],
    ["d17", "2026-06-27", "2026-06-29"],
    ["dr-bhat-s202", "2026-10-28", "2026-10-29T16:00"],
  ],
  // Opened 2 Oct 2026, a quarter acre; no site engineer, so Lakshmi receives. Stage 3 runs.
  "iyer-cottage": [
    ["d02", "2026-10-08", "2026-10-08T17:00"],
    ["d03", "2026-10-10", "2026-10-12"],
    ["d05", "2026-10-11", "2026-10-12"],
    ["d07", "2026-10-13", "2026-10-14"],
    ["d04", "2026-10-16", "2026-10-17"],
    ["d06", "2026-10-17", "2026-10-19"],
    ["d01", "2026-10-24", "2026-10-26"],
    ["d08", "2026-11-09", "2026-11-10"],
  ],
};

// A null keeps a removed flag's place, so the flags after it keep their ids (fl-seed-5, -6).
const FLAGS: (FlagSeed | null)[] = [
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
  // P-201 is chased by its own late row ("5 days late") and Manjunath's question on it: a late
  // flag on top read as a fresh, ordinary row, so the sample has none.
  null,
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
    projectId: "bhat",
    item: "d07",
    flag: "error",
    note: "Riser heights do not add up to the floor height.",
    at: "2026-11-09T16:30",
    by: "ravi",
  },
];

/** A list drawing's id on a project, or an extra drawing's own id. */
function projectDrawingId(projectId: ProjectId, item: string): string {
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

/** Who drew a seeded drawing: the extra's own architect, or the usual rule (drawingAssignee). */
function seedDrawer(projectId: ProjectId, item: string): PersonId {
  const extra = extraDrawings.find((d) => d.id === item);
  if (extra) return extra.by;
  const p = projects.find((x) => x.id === projectId);
  const row = POETRY_DRAWING_SCHEDULE.find((r) => scheduleItemId(r.sno) === item);
  if (!p || !row) return "vikram";
  return drawingAssignee(p.team, row.discipline);
}

/** Who received a seeded drawing: the project's first site engineer, else its Project Head (as drawings.ts receiversOf). */
function seedEngineer(projectId: ProjectId): PersonId {
  const p = projects.find((x) => x.id === projectId);
  return p?.team.engineers[0] ?? p?.team.head ?? "suresh";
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
    if (!f) return;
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
  const facts = out.sort((a, b) => a.at.localeCompare(b.at)).map((e, i) => ({ ...e, id: `ds${i + 1}` }) as SeedDrawingEvent);
  // Manjunath's question on the plumbing sleeves (10 Nov), not answered yet. Kept after the
  // facts with its own id, so the facts keep their numbers.
  const query: SeedDrawingEvent = {
    kind: "drawing.comment",
    projectId: "iyer",
    drawingId: "dr-iyer-p201",
    commentId: "dc-seed-1",
    type: "query",
    text: "What size are the sleeves through the beam at the toilets, 75 mm or 100 mm?",
    id: "dq1",
    at: "2026-11-10T11:20",
    by: "manjunath",
  };
  return [...facts, query];
})();
