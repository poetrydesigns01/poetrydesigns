/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { activeDataset, activeShift, SAMPLE_DAY, type Dataset } from "./dataset";
import { saturdayShift, shiftStamp } from "./clock";
import { formatDate, formatShortDate, formatTime, shortWeekdayDate } from "./format";
import * as bd from "./bd-data";
import * as demo from "./demo-data";
import * as drawing from "./drawing-data";
import * as firmData from "./firm-data";
import * as portal from "./portal-data";
import * as pricing from "./pricing-data";
import * as site from "./site-data";
import * as change from "./change-data";
import { ACCOUNTS } from "./demo-accounts";

// The records a tab starts from, for its dataset (lib/dataset.ts). The derivations read every
// sample record through seed() and never import the record arrays themselves, so on empty
// data nothing from the sample can reach a screen. The firm's settings (catalogue, templates,
// spec sheets, rack rates, stage materials, the fee rule, the office's contact) are not records:
// both datasets start from them, and the admin edits them in Setup.
//
// The sample is written around one base day (SAMPLE_DAY, 11 Nov 2026). A tab tells it on the
// day it started, so seed() hands out a copy with every date moved by the tab's shift
// (lib/clock.ts): each exact ISO day or stamp ("2026-11-09", "2026-11-09T10:15"), wherever it
// sits in a record (keys too), so fields added later move with the rest. Ids that only hold a
// date ("wk-iyer-2026-10-24") stay as they are. The weekly site uploads move by whole weeks
// instead (saturdayShift), so they stay on Saturdays. Dates inside sample words are written as
// tokens and spelt out for the moved day: "{{2026-11-09}}" reads "9 Nov" (see sampleWords).

export type SeedSet = {
  dataset: Dataset;
  // ---- firm-data.ts ----
  people: firmData.Person[];
  projects: firmData.ProjectSeed[];
  receipts: typeof firmData.seedReceipts;
  bills: typeof firmData.seedBills;
  requests: typeof firmData.seedRequests;
  pos: typeof firmData.seedPos;
  requestNumbers: string[];
  revisions: typeof firmData.seedRevisions;
  registerNotes: typeof firmData.registerNotes;
  tasks: typeof firmData.seedTasks;
  time: typeof firmData.seedTime;
  /** The site engineers' sign-ins and sign-outs before the record began (Poetry, 19 Dec). */
  signIns: typeof firmData.seedSignIns;
  performance: typeof firmData.performance;
  courses: typeof firmData.courses;
  credits: typeof firmData.seedCredits;
  additions: typeof firmData.seedAdditions;
  posts: typeof firmData.seedPosts;
  log: typeof firmData.seedLog;
  designSummaries: typeof firmData.designSummaries;
  drafts: firmData.Draft[];
  vendors: firmData.Vendor[];
  // ---- demo-data.ts: Iyer Residence as Meera sees it ----
  client: typeof demo.client;
  project: typeof demo.project;
  milestones: demo.Milestone[];
  designs: demo.Design[];
  changes: demo.Change[];
  iyerCredits: typeof demo.credits;
  iyerTasks: demo.Task[];
  // ---- portal-data.ts ----
  designItems: typeof portal.seedDesignItems;
  threadReads: typeof portal.seedThreadReads;
  workOrders: typeof portal.seedWorkOrders;
  siteTasks: typeof portal.seedSiteTasks;
  // ---- bd-data.ts ----
  prospects: typeof bd.seedProspects;
  projectAdvisors: Record<string, firmData.PersonId>;
  projectPhones: Record<string, string>;
  deskEvents: typeof bd.seedDeskEvents;
  contacts: typeof bd.seedContacts;
  appraisalPeriod: typeof bd.APPRAISAL_PERIOD;
  // ---- drawing-data.ts ----
  drawingEvents: typeof drawing.seedDrawingEvents;
  extraDrawings: typeof drawing.extraDrawings;
  // ---- pricing-data.ts ----
  pricingEvents: typeof pricing.seedPricingEvents;
  rateEvents: typeof pricing.seedRateEvents;
  projectSpecs: Record<string, (typeof pricing.PROJECT_SPECS)[string]>;
  // ---- site-data.ts ----
  progress: typeof site.seedProgress;
  /** The first Saturday the weekly upload applied to every site ("" on empty data: from each site's start). */
  progressFrom: string;
  // ---- change-data.ts: client changes on site and instructions to site ----
  siteChangeEvents: typeof change.seedSiteChangeEvents;
  instructionEvents: typeof change.seedInstructionEvents;
};

/** The sample as written, every date on its base day. seed() hands out moved copies (sampleSet). */
const SAMPLE_BASE: SeedSet = {
  dataset: "sample",
  people: firmData.people,
  projects: firmData.projects,
  receipts: firmData.seedReceipts,
  bills: firmData.seedBills,
  requests: firmData.seedRequests,
  pos: firmData.seedPos,
  requestNumbers: firmData.REQUEST_NUMBERS,
  revisions: firmData.seedRevisions,
  registerNotes: firmData.registerNotes,
  tasks: firmData.seedTasks,
  time: firmData.seedTime,
  signIns: firmData.seedSignIns,
  performance: firmData.performance,
  courses: firmData.courses,
  credits: firmData.seedCredits,
  additions: firmData.seedAdditions,
  posts: firmData.seedPosts,
  log: firmData.seedLog,
  designSummaries: firmData.designSummaries,
  drafts: firmData.seedDrafts,
  vendors: firmData.vendors,
  client: demo.client,
  project: demo.project,
  milestones: demo.milestones,
  designs: demo.designs,
  changes: demo.changes,
  iyerCredits: demo.credits,
  iyerTasks: demo.tasks,
  designItems: portal.seedDesignItems,
  threadReads: portal.seedThreadReads,
  workOrders: portal.seedWorkOrders,
  siteTasks: portal.seedSiteTasks,
  prospects: bd.seedProspects,
  projectAdvisors: bd.projectAdvisors,
  projectPhones: bd.projectPhones,
  deskEvents: bd.seedDeskEvents,
  contacts: bd.seedContacts,
  appraisalPeriod: bd.APPRAISAL_PERIOD,
  drawingEvents: drawing.seedDrawingEvents,
  extraDrawings: drawing.extraDrawings,
  pricingEvents: pricing.seedPricingEvents,
  rateEvents: pricing.seedRateEvents,
  projectSpecs: pricing.PROJECT_SPECS,
  progress: site.seedProgress,
  progressFrom: site.PROGRESS_FROM,
  siteChangeEvents: change.seedSiteChangeEvents,
  instructionEvents: change.seedInstructionEvents,
};

// ---- Dates inside sample words ----

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Nov" or "November" for an ISO day. */
function monthOf(day: string, long = false): string {
  const name = MONTHS[Number(day.slice(5, 7)) - 1] ?? "";
  return long ? name : name.slice(0, 3);
}

/** "May to Nov 2026", or across a new year "Dec 2026 to May 2027". */
function monthRange(from: string, to: string): string {
  const year = (day: string) => day.slice(0, 4);
  return year(from) === year(to)
    ? `${monthOf(from)} to ${monthOf(to)} ${year(to)}`
    : `${monthOf(from)} ${year(from)} to ${monthOf(to)} ${year(to)}`;
}

/** One token's words for a moved day: the formats sample words use. */
function tokenWords(at: string, format: string, until: string | null): string {
  switch (format) {
    case "date":
      return formatDate(at); // "1 Nov 2026"
    case "weekday-time":
      return `${shortWeekdayDate(at)}, ${formatTime(at)}`; // "Fri 13 Nov, 12:00 pm"
    case "month":
      return monthOf(at, true); // "November"
    case "month-year":
      return `${monthOf(at, true)} ${at.slice(0, 4)}`; // "November 2026"
    case "month-range":
      return until ? monthRange(at, until) : monthOf(at); // "May to Nov 2026"
    default:
      return formatShortDate(at); // "9 Nov"
  }
}

/** "{{2026-11-09}}", "{{2026-11-13T12:00|weekday-time}}", "{{2026-05-01..2026-11-11|month-range}}". */
const TOKEN = /\{\{(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?)(?:\.\.(\d{4}-\d{2}-\d{2}))?(?:\|([a-z-]+))?\}\}/g;

/**
 * Sample words with their date tokens spelt out for days moved by `shift` (the tab's shift by
 * default): "Rohan noted on {{2026-11-09}}" reads "Rohan noted on 9 Nov" on the base day and
 * "Rohan noted on 10 Dec" 31 days on. Formats: none ("9 Nov"), "date" ("9 Nov 2026"),
 * "weekday-time" ("Mon 9 Nov, 6:00 pm"), "month" ("November"), "month-year" ("November 2026"),
 * "month-range" over "from..to" ("May to Nov 2026"). Words with no token come back as they are.
 */
export function sampleWords(text: string, shift: number = activeShift()): string {
  if (!text.includes("{{")) return text;
  return text.replace(TOKEN, (_whole, at: string, until: string | undefined, format: string | undefined) =>
    tokenWords(shiftStamp(at, shift), format ?? "", until ? shiftStamp(until, shift) : null),
  );
}

// ---- The sample, moved ----

/** True for an array's or an object literal's kind of value: what the move copies through. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** A deep copy of sample records with every exact ISO day or stamp (values and keys) moved by `days`, and every date token spelt out. */
function moved<T>(value: T, days: number): T {
  if (typeof value === "string") return shiftStamp(sampleWords(value, days), days) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => moved(item, days)) as unknown as T;
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[shiftStamp(key, days)] = moved(item, days);
    return out as T;
  }
  return value;
}

const sampleSets = new Map<number, SeedSet>();

/**
 * The sample told `shift` days after its base day: every date moved by `shift`, except the
 * weekly site uploads (`progress[].at`, `progressFrom`), which move by whole weeks
 * (saturdayShift) so they stay on Saturdays. The site staff's own photo posts tell the same site
 * work as those uploads, so they move by the same whole weeks and keep their order with them
 * (a post about a pour before the Saturday photos of it); one that would land after
 * the tab's day is held on it. Worked out once per shift.
 */
function sampleSet(shift: number): SeedSet {
  const known = sampleSets.get(shift);
  if (known) return known;
  const weeks = saturdayShift(shift);
  const { progress, progressFrom, posts, ...rest } = SAMPLE_BASE;
  const site = new Set(SAMPLE_BASE.people.filter((p) => p.role === "site").map((p) => p.id));
  const day = shiftStamp(SAMPLE_DAY, shift);
  const byWeeks = (at: string) => {
    const next = shiftStamp(at, weeks);
    return next.slice(0, 10) > day ? `${day}${next.slice(10)}` : next;
  };
  const set: SeedSet = {
    ...moved(rest, shift),
    progress: progress.map((entry) => ({ ...moved(entry, shift), at: shiftStamp(entry.at, weeks) })),
    progressFrom: shiftStamp(progressFrom, weeks),
    posts: posts.map((post) => (site.has(post.by) && post.photos.length > 0 ? { ...moved(post, shift), at: byWeeks(post.at) } : moved(post, shift))),
  };
  sampleSets.set(shift, set);
  return set;
}

/** The staff who can sign in, as Poetry's own people: no clients, and nobody they report to who is not here. */
function staffWhoSignIn(): firmData.Person[] {
  const ids = new Set<string>(ACCOUNTS.filter((a) => a.role !== "client").map((a) => a.person));
  return firmData.people
    .filter((p) => p.role !== "client" && ids.has(p.id))
    .map((p) => ({ ...p, lead: p.lead && ids.has(p.lead) ? p.lead : undefined, teams: [...p.teams], access: [...p.access] }));
}

const EMPTY: SeedSet = {
  dataset: "empty",
  people: staffWhoSignIn(),
  projects: [],
  receipts: [],
  bills: [],
  requests: [],
  pos: [],
  requestNumbers: [],
  revisions: [],
  registerNotes: [],
  tasks: [],
  time: [],
  signIns: [],
  performance: [],
  courses: {},
  credits: [],
  additions: [],
  posts: [],
  log: [],
  designSummaries: [],
  drafts: [],
  vendors: [],
  client: { name: "", firstName: "", coOwner: "" },
  project: {
    code: "",
    layout: "",
    plotNo: "",
    name: "",
    category: "",
    address: "",
    plotArea: 0,
    builtUpArea: 0,
    ratePerSqFt: 0,
    agreementSignedOn: "",
    initialEstimate: 0,
    builtUpTo: 0,
    handoverOn: "",
  },
  milestones: [],
  designs: [],
  changes: [],
  iyerCredits: { preConstruction: { granted: 0, used: 0 }, construction: { granted: 0, used: 0 }, entries: [] },
  iyerTasks: [],
  designItems: [],
  threadReads: [],
  workOrders: [],
  siteTasks: [],
  prospects: [],
  projectAdvisors: {},
  projectPhones: {},
  deskEvents: [],
  contacts: [],
  appraisalPeriod: { from: "", to: "", label: "" },
  drawingEvents: [],
  extraDrawings: [],
  pricingEvents: [],
  rateEvents: [],
  projectSpecs: {},
  progress: [],
  progressFrom: "",
  siteChangeEvents: [],
  instructionEvents: [],
};

/**
 * The records of a dataset: the sample moved by `shift` days (the tab's shift by default; a
 * prerender list of ids may pass 0), or empty data.
 */
export function seedFor(dataset: Dataset, shift: number = activeShift()): SeedSet {
  return dataset === "empty" ? EMPTY : sampleSet(shift);
}

/** The records of the tab's dataset, on the tab's day. Derivations only; screens read the firm (useFirm) or the projection. */
export function seed(): SeedSet {
  return seedFor(activeDataset());
}

/** seed() under a name that no derivation uses for a local. */
export const seedRecords = seed;
