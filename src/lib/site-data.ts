/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { CatalogueUnit, ChatImage, PersonId, PhotoKind, ProjectId } from "./firm-data";

// The Project Manager's module, as data: the ten construction stages in a few words, the
// materials each stage orders from, the weekly Saturday upload (its limits, its event and the
// weeks posted before the record begins) and the reminder rule Setup lists. Pure data and
// types: site-stages.ts works out the board, the clocks and the scores from it.

// ---- The ten stages ----

/**
 * Each construction stage by its one name, the plan's own (workflow-template.ts): "First floor
 * block work". Every screen uses this one name, the client's included; there is no shorter
 * site form ("FF block work"), so nobody has to learn two (audit F48).
 */
export const STAGE_LABELS: Record<number, string> = {
  1: "Footing and plinth",
  2: "Ground floor block work",
  3: "Ground floor roof slab",
  4: "First floor block work",
  5: "First floor roof slab",
  6: "Second floor block work and roof slab",
  7: "Plumbing and electrical",
  8: "Plastering",
  9: "Flooring and doors",
  10: "Windows, painting and finishes",
};

/** A stage's days late count in full up to this many: a week late and the timeline part of a score is gone. */
export const SITE_LATE_CAP_DAYS = 7;

// ---- Materials by stage ----

/** One material a stage orders: a catalogue item and the size it usually takes. The unit is the catalogue's. */
type StageMaterialPreset = {
  /** A catalogue id: "cement", "steel", "sand", "aggregate", "blocks", "wire", "tiles", "conduit". */
  material: string;
  /** The size or grade offered first: "OPC 53 grade". The engineer may pick another of the item's sizes. */
  sub: string;
  /** The catalogue's unit when the list was written, for a screen with no catalogue to hand. */
  unit: CatalogueUnit;
};

/**
 * The site's own word for a catalogue material, shown on a stage's list beside the catalogue's
 * name: Poetry's site teams call coarse aggregate "jelly". The request still records the catalogue item.
 */
export const SITE_MATERIAL_WORDS: Record<string, string> = { aggregate: "Jelly" };

const preset = (material: string, sub: string, unit: CatalogueUnit): StageMaterialPreset => ({ material, sub, unit });
const CONCRETE: StageMaterialPreset[] = [
  preset("sand", "M-sand for concrete", "cu ft"),
  preset("steel", "12 mm", "kg"),
  preset("cement", "OPC 53 grade", "bags"),
  preset("aggregate", "20 mm", "cu ft"),
];
const SLAB: StageMaterialPreset[] = [
  preset("steel", "12 mm", "kg"),
  preset("steel", "8 mm", "kg"),
  preset("wire", "18 gauge", "kg"),
  preset("cement", "OPC 53 grade", "bags"),
  preset("aggregate", "20 mm", "cu ft"),
  preset("sand", "M-sand for concrete", "cu ft"),
  preset("conduit", "25 mm", "lengths"),
];
const BLOCK_WORK: StageMaterialPreset[] = [
  preset("blocks", "6 inch", "nos"),
  preset("blocks", "4 inch", "nos"),
  preset("cement", "OPC 43 grade", "bags"),
  preset("sand", "M-sand for concrete", "cu ft"),
];

/**
 * What each stage orders, in the order the list shows. Stage 1 is Poetry's own example: sand,
 * steel, cement and jelly (the catalogue's aggregate). The rest follow the work of the stage.
 * Anything else goes through the full request form ("Other material").
 */
const STAGE_MATERIALS: Record<number, StageMaterialPreset[]> = {
  1: CONCRETE,
  2: BLOCK_WORK,
  3: SLAB,
  4: BLOCK_WORK,
  5: SLAB,
  6: [preset("blocks", "6 inch", "nos"), preset("blocks", "4 inch", "nos"), ...SLAB],
  7: [
    preset("conduit", "25 mm", "lengths"),
    preset("conduit", "20 mm", "lengths"),
    preset("cement", "OPC 43 grade", "bags"),
    preset("sand", "P-sand for plastering", "cu ft"),
  ],
  8: [preset("cement", "PPC", "bags"), preset("sand", "P-sand for plastering", "cu ft")],
  9: [
    preset("tiles", "Vitrified 600 × 600 mm", "sq ft"),
    preset("tiles", "Vitrified 800 × 800 mm", "sq ft"),
    preset("tiles", "Anti-skid 300 × 300 mm", "sq ft"),
    preset("cement", "PPC", "bags"),
    preset("sand", "M-sand for concrete", "cu ft"),
  ],
  10: [
    preset("blocks", "6 inch", "nos"),
    preset("cement", "PPC", "bags"),
    preset("sand", "P-sand for plastering", "cu ft"),
    preset("tiles", "Anti-skid 300 × 300 mm", "sq ft"),
  ],
};

/** The materials stage n orders (none for a number that is not a stage). */
export function stagePresets(n: number): StageMaterialPreset[] {
  return STAGE_MATERIALS[n] ?? [];
}

/**
 * The Add-ons every stage offers besides its Regular list (Poetry, 19 Dec): the small tools and
 * sundries a site runs through, from the catalogue's "Tools and sundries". The admin edits them
 * per stage in Setup > Stage materials.
 */
const STAGE_ADDONS: StageMaterialPreset[] = [
  preset("chisel", "Standard", "nos"),
  preset("mug", "Standard", "nos"),
  preset("tub", "Standard", "nos"),
  preset("micro-cement", "Standard", "kg"),
];

/** The Add-ons stage n offers by default (the same small set on every stage). */
export function stageAddonPresets(n: number): StageMaterialPreset[] {
  return n >= 1 && n <= 10 ? STAGE_ADDONS.map((p) => ({ ...p })) : [];
}

/** A material that keeps only so long once delivered, as a hint beside its quantity: cement about 90 days. */
export const KEEPS_WORDS: Record<string, string> = { cement: "Keeps about 90 days" };

// ---- The weekly upload ----

/** Photos a week's upload needs at least. */
export const PROGRESS_MIN_PHOTOS = 5;
/** Photos a week's upload may carry at most (Poetry asked for five or six; a few more are allowed). */
export const PROGRESS_MAX_PHOTOS = 8;
/** Videos a week's upload may name. The video itself is not kept: its name, length and one frame are. */
export const PROGRESS_MAX_VIDEOS = 2;
/** The longest remarks, in characters. They are written for the client. */
export const PROGRESS_REMARKS_MAX = 400;
/** The first Saturday the weekly upload applied to every site. */
export const PROGRESS_FROM = "2026-10-24";

/** Every drawn site photo there is: a week's `photos` may name only these. */
export const PHOTO_KINDS: readonly PhotoKind[] = ["slab-pour", "shuttering", "curing", "columns", "blocks", "tiles", "steel", "sand"];

/** A video named in a week's upload. Only its name, its length and one small frame are kept. */
export type ProgressVideo = {
  /** The file name as picked: "first-floor-walkround.mp4". */
  name: string;
  /** Its length in whole seconds; 0 when the browser could not read it. */
  seconds: number;
  /** One frame as a small JPEG, when the browser could draw one. */
  poster?: ChatImage;
};

/** What the engineer fills in for a week. */
export type ProgressInput = {
  /** The stage the photos are of (1 to 10): the site's open stage, or one already complete. */
  stage: number;
  /** How far that stage has got, 0 to 100. This is the figure the progress bars show. */
  percent: number;
  /** A line or two for the client. */
  remarks: string;
  /** The drawn site photos (the app's own tiles), when the device has none to give. */
  photos?: PhotoKind[];
  /** Photos from the device, each made small first (progress-media.ts). */
  images?: ChatImage[];
  videos?: ProgressVideo[];
};

/** One week's upload as recorded. `photos` and `images` together are its photos. */
export type ProgressEntry = {
  id: string;
  projectId: ProjectId;
  stage: number;
  percent: number;
  remarks: string;
  photos: PhotoKind[];
  images: ChatImage[];
  videos: ProgressVideo[];
  by: PersonId;
  at: string;
};

/** The site events: a week's photos posted. Completing a stage stays `stage.done`; ordering stays `request.raised`. */
export type SiteEventBody = {
  kind: "progress.posted";
  projectId: ProjectId;
  stage: number;
  percent: number;
  remarks: string;
  photos: PhotoKind[];
  images?: ChatImage[];
  videos?: ProgressVideo[];
};

export type SiteEventKind = SiteEventBody["kind"];

export const SITE_KINDS = new Set<string>(["progress.posted"]);

function week(
  projectId: ProjectId,
  at: string,
  by: PersonId,
  stage: number,
  percent: number,
  remarks: string,
  photos: PhotoKind[],
  videos: ProgressVideo[] = [],
): ProgressEntry {
  return { id: `wk-${projectId}-${at.slice(0, 10)}`, projectId, stage, percent, remarks, photos, images: [], videos, by, at };
}

/**
 * The weeks posted before the record begins, oldest first: one on each side of Iyer's stage
 * change, and Bhat Residence's last on 31 Oct, with nothing for 7 Nov, so its photos are late.
 */
export const seedProgress: ProgressEntry[] = [
  // Iyer Residence: the ground floor roof slab finished on 28 Oct; the first floor walls since.
  // The stage 3 week is four days before the stage change and the stage 4 week ten days after
  // it, so a tab's whole-week move (at most three days off its day shift) keeps every upload
  // inside its stage.
  week("iyer", "2026-10-24T17:10", "manjunath", 3, 95, "The roof slab is cast and curing. The shuttering comes off this week.", [
    "curing",
    "slab-pour",
    "shuttering",
    "columns",
    "steel",
  ]),
  week(
    "iyer",
    "2026-11-07T17:25",
    "manjunath",
    4,
    55,
    "The walls are at lintel level on three sides. The door frames go in next week.",
    ["blocks", "columns", "blocks", "steel", "sand", "blocks"],
    [{ name: "first-floor-walkround.mp4", seconds: 42 }],
  ),
  // Bhat Residence: nothing for 7 Nov.
  week("bhat", "2026-10-31T18:10", "ravi", 4, 55, "The front walls are at lintel level. The rear rooms are still at sill level.", [
    "blocks",
    "blocks",
    "columns",
    "sand",
    "blocks",
  ]),
];

// ---- The Saturday reminder (a rule only: nothing here sends anything) ----

/** A reminder Setup lists: who is reminded, and when. A phone alert needs a notification service; until then it shows in the app. */
export type SiteReminderRule = {
  id: string;
  /** "Saturday, 8:00 am". */
  when: string;
  /** What it is about. */
  what: string;
  /** Who is reminded. */
  to: string;
  /** Who is told when it is missed. */
  then: string;
  /** Where it shows in the app today. */
  shows: string;
  /** What a phone alert still needs. */
  phone: string;
};

export const siteReminderRules: SiteReminderRule[] = [
  {
    id: "weekly-photos",
    when: "Saturday, 8:00 am",
    what: "Post the week's site photos",
    to: "The site's engineers",
    then: "The Project Manager, once a week is missed",
    shows: "On Today and on the project's card",
    phone: "A phone alert follows once the notification service is connected",
  },
];
