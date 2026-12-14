/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { clientPhase } from "./clean-start";
import { today } from "./clock";
import type { Firm, ProjectView } from "./firm";
import type { ClientDetailField, ClientDocumentFile, FirmEvent, MeetingMode, PersonId, ProjectId } from "./firm-data";
import { addDays, formatShortDate } from "./format";
import { PROGRESS_MEDIA_ERROR_WORDS, PROGRESS_NO_ROOM_HELP } from "./progress-media";
import { prepareThumbnail } from "./thumbnail";
import type { ClientDetailsView, MeetingView, ProjectDocumentsView } from "./onboard";

// A new client's "Getting started" (E): three tasks kept in the record (check her details, book
// the first design meeting, send the documents Poetry needs), the slots she may book, the list of
// documents, and how a file is made small enough to keep in the tab. Pure, but for
// prepareDocumentFile (browser only: call it from a handler).

// ---- Who is new ----

/**
 * Whether the client is new on this house (the rule the client home uses): a house brought in
 * while being built (`portalFrom`), or a house in design she joined through an invite made here.
 * The sample's clients have no invite, so they are never new.
 */
/**
 * Whether a first design meeting still makes sense for the house: it is in design and was not
 * brought in while already being built. A house past design has no meeting task (E2).
 */
export function needsDesignMeeting(project: ProjectView | null | undefined): boolean {
  return !!project && !project.portalFrom && clientPhase(project) === "design";
}

export function isNewClient(firm: Pick<Firm, "inviteOf">, project: ProjectView | null | undefined, personId: PersonId | null | undefined): boolean {
  if (!project || !personId) return false;
  return !!project.portalFrom || (clientPhase(project) === "design" && !!firm.inviteOf(personId));
}

// ---- Details ----

/** The words for each detail, as a label and in "Phone updated by the client, 12 Dec". */
export const CLIENT_DETAIL_WORDS: Record<ClientDetailField, string> = {
  name: "Name",
  phone: "Phone",
  email: "Email",
  address: "Site address",
};

/** The details in the order the task shows them. */
export const CLIENT_DETAIL_FIELDS: ClientDetailField[] = ["name", "phone", "email", "address"];

/** Why a details change was refused, next to the field. */
export type ClientDetailsProblem = "not-allowed" | "name" | "phone" | "email" | "email-taken" | "address";

export const CLIENT_DETAILS_PROBLEM_WORDS: Record<ClientDetailsProblem, string> = {
  "not-allowed": "Only the homeowner can change these.",
  name: "Enter your name",
  phone: "Phone needs 10 digits",
  email: "This email looks wrong",
  "email-taken": "Another homeowner uses this email",
  address: "Enter the site address",
};

// ---- The first design meeting ----

/** One time the client may ask for: "2026-12-15T11:00". */
export type MeetingSlot = {
  /** "2026-12-15T11:00": what the writers take. */
  at: string;
  day: string;
  time: "11:00" | "16:00";
  /** "Tue 15 Dec, 11:00". */
  words: string;
  /** "Tue 15 Dec". */
  dayWords: string;
};

/** The two times a day the office offers. */
export const MEETING_TIMES = ["11:00", "16:00"] as const;

/** How many working days ahead the client may book. */
export const MEETING_DAYS = 5;

export const MEETING_MODE_WORDS: Record<MeetingMode, string> = { office: "At the office", video: "Video call" };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function weekdayOf(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

/** "Tue 15 Dec" for a day. */
export function meetingDayWords(day: string): string {
  return `${WEEKDAYS[weekdayOf(day)] ?? ""} ${formatShortDate(day)}`.trim();
}

/** "Tue 15 Dec, 11:00" for a slot ("2026-12-15T11:00"); "" for anything else. */
export function slotWords(at: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(at);
  return m ? `${meetingDayWords(m[1])}, ${m[2]}` : "";
}

/**
 * The slots offered from a day (the store's day by default): the next `days` working days after
 * it, Monday to Saturday, at 11:00 and 16:00, earliest first. The client books from the next
 * MEETING_DAYS; staff moving a meeting may pick from twice as many.
 */
export function meetingSlots(day: string = today(), days: number = MEETING_DAYS): MeetingSlot[] {
  const slots: MeetingSlot[] = [];
  let d = day;
  let found = 0;
  for (let guard = 0; found < days && guard < 31; guard++) {
    d = addDays(d, 1);
    if (weekdayOf(d) === 0) continue;
    found++;
    for (const time of MEETING_TIMES) slots.push({ at: `${d}T${time}`, day: d, time, words: `${meetingDayWords(d)}, ${time}`, dayWords: meetingDayWords(d) });
  }
  return slots;
}

/** Whether `at` is one of the slots offered from `day` within `days` working days. */
export function isOfferedSlot(at: string, day: string = today(), days: number = MEETING_DAYS): boolean {
  return meetingSlots(day, days).some((s) => s.at === at);
}

// ---- Documents ----

/** One document Poetry needs from a new client. */
export type DocumentItem = {
  id: DocumentId;
  name: string;
  required: boolean;
  /** Most files kept for it. */
  max: number;
  /** "pdf-or-image": a PDF or photos of its pages; "image": photos only. */
  accepts: "pdf-or-image" | "image";
};

export type DocumentId = "sale-deed" | "khata" | "tax-receipt" | "encumbrance" | "site-photos" | "soil-test" | "building-plan";

/** The documents Poetry needs, in the order the client sends them. Done when every required one has a file. */
export const DOCUMENTS_WE_NEED: readonly DocumentItem[] = [
  { id: "sale-deed", name: "Sale deed", required: true, max: 6, accepts: "pdf-or-image" },
  { id: "khata", name: "Khata certificate and extract", required: true, max: 6, accepts: "pdf-or-image" },
  { id: "tax-receipt", name: "Latest property tax receipt", required: true, max: 6, accepts: "pdf-or-image" },
  { id: "encumbrance", name: "Encumbrance certificate", required: true, max: 6, accepts: "pdf-or-image" },
  { id: "site-photos", name: "Site photos", required: true, max: 4, accepts: "image" },
  { id: "soil-test", name: "Soil test report", required: false, max: 6, accepts: "pdf-or-image" },
  { id: "building-plan", name: "Approved building plan", required: false, max: 6, accepts: "pdf-or-image" },
];

/** A document of the list, or undefined. */
export function documentItem(id: string): DocumentItem | undefined {
  return DOCUMENTS_WE_NEED.find((d) => d.id === id);
}

/** The MIME types a document may be: a PDF or a photo. */
export const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;

/** For the file input's accept attribute. */
export const DOCUMENT_ACCEPT = "application/pdf,image/*";
export const PHOTO_ACCEPT = "image/*";

/** Files above this are refused before they are read (only the name, size and a small picture are kept). */
export const DOCUMENT_MAX_BYTES = 25 * 1024 * 1024;
/** The most characters one file's picture may take. */
const DOCUMENT_THUMB_MAX_CHARS = 40_000;
/** The most characters every document picture in the tab may take together. */
const DOCUMENT_THUMB_BUDGET = 500_000;
/** The most characters the tab's whole record may take once a file is added (as the weekly photos). */
const DOCUMENT_RECORD_LIMIT = 2_300_000;
/** Longest side of a document's picture, and its JPEG quality. */
const DOCUMENT_THUMB_SIDE = 240;
const DOCUMENT_THUMB_QUALITY = 0.6;

export type DocumentProblem = "not-allowed" | "unknown" | "type" | "too-large" | "too-many" | "no-room" | "unreadable";

/** The words for a refused file (the photo limits' own words where they apply). */
export const DOCUMENT_PROBLEM_WORDS: Record<DocumentProblem, string> = {
  "not-allowed": "Only the homeowner can send documents.",
  unknown: "This document is not on the list.",
  type: "Choose a PDF or a photo",
  "too-large": PROGRESS_MEDIA_ERROR_WORDS["too-large"],
  "too-many": "No more files for this one",
  "no-room": PROGRESS_MEDIA_ERROR_WORDS["no-room"],
  unreadable: PROGRESS_MEDIA_ERROR_WORDS.unreadable,
};

/** The words for a refused file on this document: a photos-only one asks for a photo, not "a PDF or a photo". */
export function documentProblemWords(problem: DocumentProblem, item: Pick<DocumentItem, "accepts">): string {
  return problem === "type" && item.accepts === "image" ? PROGRESS_MEDIA_ERROR_WORDS["not-image"] : DOCUMENT_PROBLEM_WORDS[problem];
}

/** What to do when a file is refused for want of room. */
export const DOCUMENT_NO_ROOM_HELP = PROGRESS_NO_ROOM_HELP;

/** What a writer takes for one file: as prepareDocumentFile gives it. The store adds the id. */
export type DocumentFileInput = Omit<ClientDocumentFile, "id">;

/** Whether a MIME type is a photo. */
export function isImageType(type: string): boolean {
  return type.startsWith("image/");
}

/** Whether a file of this type may go on this document. */
export function acceptsType(item: DocumentItem, type: string): boolean {
  if (item.accepts === "image") return isImageType(type);
  return type === "application/pdf" || isImageType(type);
}

/** "2.4 MB", "640 KB". */
export function fileSizeWords(bytes: number): string {
  if (!(bytes > 0)) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** A picture a document may keep: a small JPEG data URL. */
export function validDocumentThumb(thumb: unknown): thumb is string {
  return typeof thumb === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb) && thumb.length <= DOCUMENT_THUMB_MAX_CHARS;
}

/** Characters the tab's document pictures take now. */
function documentThumbChars(events: FirmEvent[]): number {
  let total = 0;
  for (const e of events) if (e.kind === "document.uploaded" && e.file.thumb) total += e.file.thumb.length;
  return total;
}

/**
 * Whether one more file fits the tab (`recordChars` long now): its picture within the documents'
 * own budget, and the whole record under its limit. Without a picture (a PDF) only the record counts.
 */
export function documentFits(events: FirmEvent[], recordChars: number, file: DocumentFileInput): { fits: boolean; thumbFits: boolean } {
  const thumb = file.thumb?.length ?? 0;
  const base = file.name.length + 200;
  const thumbFits = thumb === 0 || (documentThumbChars(events) + thumb <= DOCUMENT_THUMB_BUDGET && recordChars + base + thumb <= DOCUMENT_RECORD_LIMIT);
  return { fits: recordChars + base <= DOCUMENT_RECORD_LIMIT, thumbFits };
}

/**
 * Reads a chosen file for a document (browser only): a PDF or a photo, at most DOCUMENT_MAX_BYTES.
 * A photo gets a small JPEG picture (thumbnail.ts, DOCUMENT_THUMB_SIDE on the long side); one the
 * browser cannot draw (HEIC on most) is kept without one. A PDF keeps its name, size and type only.
 */
export async function prepareDocumentFile(
  file: File,
  item: DocumentItem,
): Promise<{ ok: true; file: DocumentFileInput } | { ok: false; reason: DocumentProblem }> {
  const type = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
  if (!acceptsType(item, type)) return { ok: false, reason: "type" };
  if (file.size > DOCUMENT_MAX_BYTES) return { ok: false, reason: "too-large" };
  const base: DocumentFileInput = { name: (file.name || (isImageType(type) ? "photo.jpg" : "document.pdf")).slice(0, 160), size: file.size, type };
  if (!isImageType(type)) return { ok: true, file: base };
  const thumb = await prepareThumbnail(file, { maxSide: DOCUMENT_THUMB_SIDE, quality: DOCUMENT_THUMB_QUALITY, maxBytes: DOCUMENT_MAX_BYTES });
  return { ok: true, file: thumb.ok && validDocumentThumb(thumb.dataUrl) ? { ...base, thumb: thumb.dataUrl } : base };
}

// ---- Getting started ----

export type StartTaskKey = "details" | "meeting" | "documents";

/** One task of the checklist with its state, for the card and the checklist page. */
export type StartTask =
  | { key: "details"; title: string; done: boolean; details: ClientDetailsView }
  | { key: "meeting"; title: string; done: boolean; meeting: MeetingView | null; slots: MeetingSlot[] }
  | { key: "documents"; title: string; done: boolean; documents: ProjectDocumentsView };

export type GettingStarted = {
  /** The client is new on this house (isNewClient). */
  isNew: boolean;
  /** Show the checklist (and the home card): new, and not every task done. */
  show: boolean;
  tasks: StartTask[];
  done: number;
  total: number;
  /** "1 of 3 done". */
  words: string;
};

/** The task titles. */
export const START_TASK_TITLES: Record<StartTaskKey, string> = {
  details: "Check your details",
  meeting: "Book your first design meeting",
  documents: "Send your documents",
};

/** Where the checklist lives. */
export const CLIENT_START_HREF = "/client/start";

/**
 * A client's "Getting started" on one house (E): her details confirmed or changed, the first
 * design meeting asked for (confirmed or not), and every required document with a file. Null
 * when she is not a client of the house. `show` is false once all three are done, and for a
 * client who is not new (the sample's).
 */
export function gettingStarted(firm: Firm, projectId: ProjectId, personId: PersonId): GettingStarted | null {
  const project = firm.project(projectId);
  const details = firm.clientDetails(projectId, personId);
  const documents = firm.documentsFor(projectId, personId);
  if (!project || !details || !documents) return null;
  const meeting = firm.designMeeting(projectId);
  // A house already past design (brought in while being built) has no first design meeting to book.
  const tasks: StartTask[] = [
    { key: "details", title: START_TASK_TITLES.details, done: details.done, details },
    ...(needsDesignMeeting(project) || meeting
      ? [{ key: "meeting" as const, title: START_TASK_TITLES.meeting, done: !!meeting, meeting, slots: meetingSlots() }]
      : []),
    { key: "documents", title: START_TASK_TITLES.documents, done: documents.complete, documents },
  ];
  const done = tasks.filter((t) => t.done).length;
  const isNew = isNewClient(firm, project, personId);
  return { isNew, show: isNew && done < tasks.length, tasks, done, total: tasks.length, words: `${done} of ${tasks.length} done` };
}
