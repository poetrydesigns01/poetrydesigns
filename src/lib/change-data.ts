/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ChatImage, PersonId, ProjectId } from "./firm-data";

// Client changes on site and instructions to site (Poetry, 12 Dec), as data: the event shapes,
// their words, and what the sample holds before the record begins, written as events so one
// derivation (site-changes.ts, instructions.ts) reads the seed and the tab alike. Every date is
// on the sample's base day (lib/dataset.ts SAMPLE_DAY); seed() moves them with the tab's day.
// Fictional: every note is made up. Nothing here reads a clock.

// ---- Client changes on site ----

/** How procurement or accounts sent the client the payment link for a change. */
export type ChangeLinkVia = "whatsapp" | "email" | "sms" | "in-person";

export const CHANGE_LINK_VIA_WORDS: Record<ChangeLinkVia, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  sms: "SMS",
  "in-person": "In person",
};

export const CHANGE_LINK_VIAS: ChangeLinkVia[] = ["whatsapp", "email", "sms", "in-person"];

/**
 * Closed without a change: the client withdrew it (before approving), the architect, BD or admin
 * closed it with a note, or (after she approved, until she marks it paid) the admin, the Business
 * Head or the Project Head cancelled it with a note: she did not pay, or changed her mind. Once she
 * marks it paid, procurement confirms the money or says it was not received (back to her to pay).
 */
export type ChangeCloseOutcome = "withdrawn" | "no-change" | "cancelled";

export type SiteChangeEventBody =
  /** The client asks for a change at a construction stage: what, where, and a photo if she has one. Its stage is held. */
  | { kind: "site-change.raised"; projectId: ProjectId; changeId: string; n: number; what: string; where: string; photo?: ChatImage }
  /** Closed with no change: withdrawn by the client, closed by the architect, BD or the admin (with a note), or cancelled after approval (with a note). */
  | { kind: "site-change.closed"; projectId: ProjectId; changeId: string; outcome: ChangeCloseOutcome; note?: string }
  /** The architect's summary and the revised cost of the work, before GST (0 when it costs nothing). */
  | { kind: "site-change.costed"; projectId: ProjectId; changeId: string; summary: string; amount: number }
  /** The client approves the cost, or declines it (the change closes). */
  | { kind: "site-change.decided"; projectId: ProjectId; changeId: string; decision: "approved" | "declined"; note?: string }
  /** Procurement or accounts recorded that the payment link went to the client (no payment provider is called). */
  | { kind: "site-change.link-sent"; projectId: ProjectId; changeId: string; via: ChangeLinkVia; note?: string }
  /** The client says she has paid, with an optional UTR or reference. */
  | { kind: "site-change.paid"; projectId: ProjectId; changeId: string; ref?: string }
  /** Procurement (or accounts, or the admin) confirms the money came in on `on`: the hold clears. */
  | { kind: "site-change.payment-confirmed"; projectId: ProjectId; changeId: string; on: string; ref?: string }
  /** Procurement (or accounts, or the admin) did not find the money she marked paid, with a note: the change goes back to her to pay. */
  | { kind: "site-change.payment-not-received"; projectId: ProjectId; changeId: string; note: string }
  /** The architect uploads the revised drawings or specs: the site's item turns green and work resumes. */
  | { kind: "site-change.revised"; projectId: ProjectId; changeId: string; files: string[]; note: string; drawingIds?: string[] }
  /** A staff message on the change (the site, the architect, BD, the admin): never shown to the client. */
  | { kind: "site-change.message"; projectId: ProjectId; changeId: string; messageId: string; text: string }
  /** A staff person read the messages on the change (their "answered on the change" row clears). A marker, never in the record. */
  | { kind: "site-change.read"; projectId: ProjectId; changeId: string };

export type SiteChangeEventKind = SiteChangeEventBody["kind"];

export const SITE_CHANGE_KINDS = new Set<string>([
  "site-change.raised",
  "site-change.closed",
  "site-change.costed",
  "site-change.decided",
  "site-change.link-sent",
  "site-change.paid",
  "site-change.payment-confirmed",
  "site-change.payment-not-received",
  "site-change.revised",
  "site-change.message",
  "site-change.read",
] satisfies SiteChangeEventKind[]);

// ---- Instructions to site ----

/**
 * What an instruction is: do (work to do or redo, "the client changed this window to a door,
 * redo it"), stop / pause / hold (orders that hold the stage while in force) or material (a
 * material change). `change` is a client change's hold, made by the portal (instructions.ts), never sent.
 */
/** "question": the site asks the architect something not tied to one drawing (audit F41), sent by the site, answered by the architect. */
export type InstructionKind = "do" | "stop" | "pause" | "hold" | "material" | "change" | "question";

/** The kinds a person may send. */
export type SentInstructionKind = Exclude<InstructionKind, "change">;

export const SENT_INSTRUCTION_KINDS: SentInstructionKind[] = ["do", "stop", "pause", "hold", "material"];

export const INSTRUCTION_KIND_WORDS: Record<InstructionKind, string> = {
  do: "Instruction",
  stop: "Stop work",
  pause: "Pause work",
  hold: "Hold",
  material: "Material change",
  change: "Client change",
  question: "Question",
};

/** A material change: the catalogue item, its size, and what it changes from and to ("4 inch" to "6 inch"). */
export type InstructionMaterial = { material: string; sub?: string; from?: string; to?: string };

export type InstructionEventBody =
  /** An architect, the Head Architect, the house's Project Manager or the admin sends an instruction for one stage. */
  | {
      kind: "instruction.sent";
      projectId: ProjectId;
      instructionId: string;
      n: number;
      /** The instruction's own kind (the event's `kind` is "instruction.sent"). */
      type: SentInstructionKind;
      text: string;
      material?: InstructionMaterial;
      to: PersonId[];
    }
  /** A recipient starts it, pauses it (with a reason) or marks it done. `instructionId` may be a hold's ("hold:<changeId>") once work resumes. */
  | { kind: "instruction.state"; projectId: ProjectId; instructionId: string; state: "doing" | "paused" | "done"; note?: string }
  /** An order (stop, pause, hold) lifted, or an instruction withdrawn: no longer in force. A question closed by its asker. */
  | { kind: "instruction.lifted"; projectId: ProjectId; instructionId: string; note?: string }
  /** An answer: the sender to the reason a recipient paused it (audit F40), or the architect to the site's question (F41). */
  | { kind: "instruction.answered"; projectId: ProjectId; instructionId: string; note: string };

export type InstructionEventKind = InstructionEventBody["kind"];

export const INSTRUCTION_KINDS = new Set<string>(["instruction.sent", "instruction.state", "instruction.lifted", "instruction.answered"] satisfies InstructionEventKind[]);

// ---- The sample, before the record begins ----

/** A seed fact in event form: the same derivation reads it and the tab's events. */
type SeedEvent<T> = T & { id: string; at: string; by: PersonId };

/**
 * Bhat Residence: Sunil Bhat asked on 8 Nov for the kitchen window on the west wall to become a
 * door to the utility area. It is with Lakshmi, the Project Head, and holds stage 4. Sunil is not
 * a person in the portal: `by` names him and the views fall back to the house's first client.
 * Iyer Residence: Meera asked on 9 Nov for a skylight over the staircase, in the first floor roof
 * slab (stage 5, not open yet). It is with Vikram, the Project Head, to cost: a change on site,
 * the one way she asks for a change once the house is being built.
 */
export const seedSiteChangeEvents: SeedEvent<SiteChangeEventBody>[] = [
  {
    id: "sc-seed-1",
    kind: "site-change.raised",
    projectId: "bhat",
    changeId: "sc-bhat-1",
    n: 4,
    what: "Make the kitchen window a door to the utility area",
    where: "Kitchen, west wall",
    at: "2026-11-08T19:40",
    by: "sunil-bhat",
  },
  {
    id: "sc-seed-2",
    kind: "site-change.raised",
    projectId: "iyer",
    changeId: "sc-iyer-1",
    n: 5,
    what: "Skylight over the staircase",
    where: "Staircase, first floor roof slab",
    at: "2026-11-09T21:10",
    by: "meera",
  },
];

/**
 * Iyer Residence: Vikram's instruction to Suresh and Harish (10 Nov), not started yet. Bhat
 * Residence: Lakshmi's material change (9 Nov) to Ravi and Manjunath, which Ravi started the same day.
 */
export const seedInstructionEvents: SeedEvent<InstructionEventBody>[] = [
  {
    id: "in-seed-1",
    kind: "instruction.sent",
    projectId: "bhat",
    instructionId: "in-bhat-1",
    n: 4,
    type: "material",
    text: "Use 6-inch blocks for the first floor partition walls",
    material: { material: "blocks", from: "4 inch", to: "6 inch" },
    to: ["ravi", "manjunath"],
    at: "2026-11-09T11:00",
    by: "lakshmi",
  },
  {
    id: "in-seed-2",
    kind: "instruction.state",
    projectId: "bhat",
    instructionId: "in-bhat-1",
    state: "doing",
    at: "2026-11-09T15:30",
    by: "ravi",
  },
  {
    id: "in-seed-3",
    kind: "instruction.sent",
    projectId: "iyer",
    instructionId: "in-iyer-1",
    n: 4,
    type: "do",
    text: "Shift the study window 300 mm right, as in the revised plan",
    to: ["suresh", "harish"],
    at: "2026-11-10T17:15",
    by: "vikram",
  },
];
