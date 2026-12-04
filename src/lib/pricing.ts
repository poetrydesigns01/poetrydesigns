/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { TODAY } from "./demo-data";
import {
  addOnAmount,
  addOnFormula,
  contractValue,
  gapNote,
  priced,
  respread,
  type Priced,
  type RespreadRow,
  type SpreadRow,
} from "./estimate";
import type { DraftView } from "./firm";
import {
  BUSINESS_HEAD,
  isBusinessHead,
  seedReceipts,
  type CategoryId,
  type DraftId,
  type FirmEvent,
  type MilestoneState,
  type Person,
  type PersonId,
  type ProjectId,
  type ProjectSeed,
} from "./firm-data";
import { addDays, datePart, inr } from "./format";
import {
  PRICING_KINDS,
  PROJECT_SPECS,
  REVISED_PRESETS,
  SEED_RACK_RATES,
  pricingIdOf,
  rackRateFields,
  seedPricingEvents,
  type DraftSpecChange,
  type PricingEventBody,
  type RackRateField,
  type RackRateId,
  type RackRateSeed,
  type RevisedAddOnInput,
  type RevisedPreset,
} from "./pricing-data";
import { PROJECT_HREF } from "./project-routes";
import {
  copySheet,
  findLine,
  SPEC_IDS,
  SPEC_SHEETS,
  tierLabel,
  type SpecId,
  type SpecLine,
  type SpecLineStatus,
  type SpecSection,
  type SpecSheet,
} from "./spec-sheets";

// Specs and revised pricing, worked out from the seed and this tab's events: the master
// sheets as the admin left them, the sheet each project signed on with its client's changed
// lines, the sheet a draft is pricing on, each project's revised pricing (its figures, its new
// schedule and where it stands) and the add-on rack rates. Revised pricing is prepared by a
// business executive and approved by the Business Head before the client sees it; his own
// goes straight to the client. Its final figure is the Net cost: the contract stays as signed
// (Poetry, 4 Dec), so never call it a new or changed contract value. Pure: TODAY, never the clock.

// ---- Where rows link (screens may move; change them here) ----

export const PRICING_HREF = {
  /**
   * Staff prepare, send and answer revised pricing here: its section on the project's Estimate
   * tab, under the signed estimate (the Revised pricing tab, /pricing, was merged into it).
   */
  staff: (id: ProjectId) => PROJECT_HREF.revisedPricing(id),
  /**
   * The client reads and approves revised pricing here, for whichever of her houses it is. (The
   * cottage's old pages, /client/farm-cottage, redirect to /client in next.config.ts.)
   */
  client: "/client/pricing",
  /** The client approves the new payment schedule here, under the new instalments. */
  clientSchedule: "/client/pricing#schedule",
};

// ---- Sheet views ----

export type SpecLineView = SpecLine & {
  sectionId: string;
  /** Changed for this client. */
  changed: boolean;
  /** The sheet's own line, when changed: to compare. */
  standard?: { particular: string; spec: string; status: SpecLineStatus };
  /** Who changed it, when and why. A change not saved yet has none of them. */
  change?: { by?: PersonId; at?: string; reason?: string };
};

export type SpecSectionView = Omit<SpecSection, "lines"> & { lines: SpecLineView[] };

/** A sheet as one client has it: their rate, the tier it names, and every line with their changes marked. */
export type SpecSheetView = {
  specId: SpecId;
  code: string;
  name: string;
  title: string;
  /** This client's rate per sq ft before GST: as signed, or as entered in onboarding. */
  rate: number;
  /** The sheet's own rate. */
  sheetRate: number;
  /** "₹2,600 spec", from this client's rate. */
  tierLabel: string;
  category: CategoryId;
  designFee: SpecSheet["designFee"];
  ntMargin: number;
  notes: string[];
  footer: string;
  sections: SpecSectionView[];
  /** The lines changed for this client, in sheet order. */
  changed: SpecLineView[];
};

/** A line change as views take it; a saved one carries who and when. */
export type LineChange = DraftSpecChange & { by?: PersonId; at?: string };

/** A sheet with a client's changed lines marked. Pure: step 2 can preview changes not saved yet. */
export function specSheetView(sheet: SpecSheet, rate: number, changes: LineChange[] = []): SpecSheetView {
  const byLine = new Map(changes.map((c) => [c.lineId, c]));
  const sections: SpecSectionView[] = sheet.sections.map((section) => ({
    ...section,
    lines: section.lines.map((line): SpecLineView => {
      const c = byLine.get(line.id);
      const next = c
        ? { ...line, spec: c.spec, particular: c.particular ?? line.particular, status: c.status ?? line.status }
        : line;
      const changed = !!c && (next.spec !== line.spec || next.particular !== line.particular || next.status !== line.status);
      return {
        ...next,
        sectionId: section.id,
        changed,
        standard: changed ? { particular: line.particular, spec: line.spec, status: line.status } : undefined,
        change: changed && c ? { by: c.by, at: c.at, reason: c.reason } : undefined,
      };
    }),
  }));
  return {
    specId: sheet.id,
    code: sheet.code,
    name: sheet.name,
    title: sheet.title,
    rate,
    sheetRate: sheet.rate,
    tierLabel: tierLabel(rate),
    category: sheet.category,
    designFee: { ...sheet.designFee },
    ntMargin: sheet.ntMargin,
    notes: [...sheet.notes],
    footer: sheet.footer,
    sections,
    changed: sections.flatMap((s) => s.lines.filter((l) => l.changed)),
  };
}

// ---- Revised pricing views ----

/**
 * draft (with staff) -> submitted (with the Business Head) -> sent (with the client) ->
 * approved; the Business Head may decline it back to draft, the client may return it.
 */
export type RevisedPricingState = "draft" | "submitted" | "sent" | "returned" | "approved";

export type RevisedAddOnView = RevisedAddOnInput &
  Priced & {
    /** "64 sq ft × ₹1,250"; none for a lump sum. */
    formula?: string;
  };

export type RevisedPricingStep = {
  /** "head-approved" also sends it to the client; "sent" is the Business Head's own send. */
  kind: "saved" | "submitted" | "head-approved" | "head-declined" | "sent" | "withdrawn" | "returned" | "approved" | "schedule-approved";
  at: string;
  by: PersonId;
  note?: string;
  type?: "question" | "change";
};

export type RevisedPricingView = {
  /** "rp-<project>": one per project. */
  id: string;
  projectId: ProjectId;
  projectName: string;
  state: RevisedPricingState;
  /** "Draft", "With Rohan", "Rohan declined", "With Meera", "Meera asked a question", "Meera sent it back", "Approved, Addendum 1". */
  stateWords: string;
  /** Who moves next: the executive ("staff"), the Business Head ("head"), the client; null once approved with its schedule. */
  waitingOn: "staff" | "head" | "client" | null;
  /** The client sees it: sent, returned or approved (never a draft or one with the Business Head). */
  forClient: boolean;
  /** Per sq ft before GST: the signed rate, which revised pricing never changes. */
  rate: number;
  specId: SpecId | null;
  /** Built-up area, sq ft: as signed (or as last approved) and as designed. */
  area: { before: number; after: number; change: number };
  /** The final area at the signed rate. */
  areaValue: Priced;
  addOns: RevisedAddOnView[];
  addOnsValue: Priced;
  /**
   * The contract value as signed (before GST, its GST, with GST). The contract stays the same:
   * this is the only figure to label "Contract value".
   */
  contract: Priced;
  /** The net cost before this pricing: the signed contract value plus any earlier addenda. Label it "Was" or "Net cost before". */
  previous: Priced;
  /** The Net cost: final area × the signed rate + add-ons. Never a "new contract value". The same figure as `netCost`. */
  next: Priced;
  /** The final figure, labelled "Net cost": `next` under its own name (no other money). */
  netCost: Priced;
  /** next − previous, each figure signed. */
  difference: Priced;
  /** The sign-up and ten instalments on the net cost; billed and paid rows keep their amounts. */
  schedule: RespreadRow[];
  /** `note` in amounts before GST (beside the estimate); `noteWithGst` beside the with-GST instalments. */
  gap: { amount: number; into: number | null; note: string | null; noteWithGst: string | null };
  /** The addendum it becomes on approval: 1 more than the project's last. */
  addendumNo: number;
  /** "Addendum 1". */
  addendum: string;
  /** The line for the client, from the last save. */
  note?: string;
  createdAt: string;
  createdBy: PersonId;
  savedAt: string;
  savedBy: PersonId;
  /** Who prepared it: the last save's person. Their Today has its declines and the client's questions. */
  preparedBy: PersonId;
  /** Sent to the Business Head (state "submitted"), with the line for the client. */
  submittedAt?: string;
  submittedBy?: PersonId;
  submitNote?: string;
  /** The Business Head's approval of what reaches the client; `own` when he sent his own. */
  headApproval?: { at: string; by: PersonId; note?: string; own: boolean };
  /** The Business Head's decline, shown while it is back in draft for rework. */
  declined?: { at: string; by: PersonId; note: string };
  /** When it reached the client (the Business Head's approval or his own send). */
  sentAt?: string;
  /** Who the client hears it from: the executive who submitted it, or the Business Head for his own. */
  sentBy?: PersonId;
  /** A line sent with it (an answer to a question, say). */
  sentNote?: string;
  /** The day it was last sent, and 15 days on. */
  issuedOn?: string;
  validUntil?: string;
  approvedAt?: string;
  approvedBy?: PersonId;
  approvalNote?: string;
  /** Null until approved. */
  scheduleState: "waiting" | "approved" | null;
  scheduleApprovedAt?: string;
  /** The client's last question or send-back. */
  returned?: { at: string; by: PersonId; type: "question" | "change"; note: string };
  /** Every step, oldest first. */
  steps: RevisedPricingStep[];
};

// ---- The API ----

export type PricingApi = {
  /** The five master sheets as the admin left them, in order: what a new project is priced on. */
  specs: SpecSheet[];
  spec: (id: SpecId) => SpecSheet;
  /** What choosing a spec in onboarding sets: its rate (still editable) and its category. */
  specDefaults: (id: SpecId) => { specId: SpecId; category: CategoryId; rate: number };
  /** The sheet a project signed on, with its client's changed lines marked. Null for a draft. */
  projectSpec: (id: ProjectId) => SpecSheetView | null;
  /** The sheet a draft prices on (the master as it stands) with the lines changed in step 2; null until a spec is chosen. */
  draftSpec: (id: DraftId) => SpecSheetView | null;
  /** Every project's revised pricing, oldest first. */
  revisedPricing: RevisedPricingView[];
  revisedPricingOf: (id: string) => RevisedPricingView | undefined;
  /** A project's revised pricing (one per project), or null. */
  revisedPricingFor: (projectId: ProjectId) => RevisedPricingView | null;
  /**
   * Whether the project's Estimate tab shows the revised pricing section under the signed
   * estimate: it has one, or may have one (invited or in design, after design and before
   * construction). The Revised pricing tab drew on the same rule.
   */
  showsRevisedPricing: (projectId: ProjectId) => boolean;
  /**
   * May this person prepare revised pricing on the project? Business development only (the
   * executives, and the Business Head), before construction. The Project Head, finance and the
   * admin read it.
   */
  canPrice: (projectId: ProjectId, person: PersonId) => boolean;
  /** What this person can do to the project's revised pricing now. */
  pricingActions: (projectId: ProjectId, person: PersonId) => PricingActions;
  /** Revised pricing waiting on the Business Head (submitted), longest waiting first. */
  pricingForHead: RevisedPricingView[];
  /** Poetry's add-on rack rates as the admin left them (Setup). Empty ones need a figure on each line. */
  rackRates: RackRateView[];
  rackRate: (id: RackRateId) => RackRateView;
  /** A preset as a new add-on line for the project, at the rack rate as it stands. */
  presetAddOn: (preset: RevisedPreset, id: string, projectId: ProjectId) => RevisedAddOnInput;
  /** May this person change a line of the project's sheet for its client (BD, Project Head, admin)? */
  canChangeSpec: (projectId: ProjectId, person: PersonId) => boolean;
};

/**
 * What a person can do to a project's revised pricing now. `send` moves it on: to the client
 * for the Business Head (his own, recorded as approved by him), to the Business Head for an
 * executive (the same as `submit`); `forward` says which.
 */
export type PricingActions = {
  save: boolean;
  submit: boolean;
  send: boolean;
  forward: "client" | "head" | null;
  withdraw: boolean;
  /** The Business Head approves a submitted one: it goes to the client. */
  approve: boolean;
  /** The Business Head declines a submitted one, with a note. */
  decline: boolean;
};

/** A rack rate as it stands, with who changed it last. */
export type RackRateView = RackRateSeed & {
  /** A figure the line needs is not entered: lines priced on it need one typed in. */
  empty: boolean;
  /** "₹1,50,000", "₹35,000 · ₹60,000 eco", "₹2,000 per ft + ₹3,00,000", "₹1,200 per sq ft", "Not set". */
  words: string;
  changed?: { at: string; by: PersonId; reason?: string };
  history: { at: string; by: PersonId; field: RackRateField; from: number | null; to: number | null; reason?: string }[];
};

export type PricingInput = {
  events: FirmEvent[];
  /** Project seeds as this tab left them (openings, team changes), before revised pricing is applied. */
  seeds: ProjectSeed[];
  drafts: DraftView[];
  people: Person[];
};

/** The phases revised pricing belongs to: after the design, before construction. */
const PRICING_PHASES = new Set<ProjectSeed["phase"]>(["invited", "in-design"]);

/** A row billed or paid on the old amount keeps it. */
const BILLED: MilestoneState[] = ["raised", "approved", "part-paid", "paid"];

type PricingEvent = Extract<FirmEvent, { kind: PricingEventBody["kind"] }>;

export function isPricingEvent(event: FirmEvent): event is PricingEvent {
  return PRICING_KINDS.has(event.kind);
}

// ---- Master sheets ----

function applySpecEvent(sheets: Record<SpecId, SpecSheet>, e: FirmEvent): void {
  if (e.kind === "spec.rate-set") {
    if (e.to > 0) sheets[e.specId].rate = e.to;
  } else if (e.kind === "spec.line-edited") {
    const found = findLine(sheets[e.specId], e.lineId);
    if (!found) return;
    if (e.patch.particular !== undefined) found.line.particular = e.patch.particular;
    if (e.patch.spec !== undefined) found.line.spec = e.patch.spec;
    if (e.patch.status !== undefined) found.line.status = e.patch.status;
  } else if (e.kind === "spec.line-added") {
    const section = sheets[e.specId].sections.find((s) => s.id === e.sectionId);
    if (section && !findLine(sheets[e.specId], e.line.id)) section.lines.push({ ...e.line });
  } else if (e.kind === "spec.line-removed") {
    const found = findLine(sheets[e.specId], e.lineId);
    if (found) found.section.lines = found.section.lines.filter((l) => l.id !== e.lineId);
  }
}

/** The master sheets after the admin's changes among the first `upto` events. */
function mastersAt(events: FirmEvent[], upto: number): Record<SpecId, SpecSheet> {
  const sheets = Object.fromEntries(SPEC_IDS.map((id) => [id, copySheet(SPEC_SHEETS[id])])) as Record<SpecId, SpecSheet>;
  for (let i = 0; i < upto && i < events.length; i++) applySpecEvent(sheets, events[i]);
  return sheets;
}

// ---- The derivation ----

type Rec = {
  id: string;
  projectId: ProjectId;
  state: RevisedPricingState;
  area: number;
  addOns: RevisedAddOnInput[];
  note?: string;
  createdAt: string;
  createdBy: PersonId;
  savedAt: string;
  savedBy: PersonId;
  submittedAt?: string;
  submittedBy?: PersonId;
  submitNote?: string;
  headApproval?: RevisedPricingView["headApproval"];
  declined?: RevisedPricingView["declined"];
  sentAt?: string;
  sentBy?: PersonId;
  sentNote?: string;
  approvedAt?: string;
  approvedBy?: PersonId;
  approvalNote?: string;
  /** Position of the approval among the tab's events (-1 for a seeded one). */
  approvedTabIndex?: number;
  scheduleApprovedAt?: string;
  returned?: RevisedPricingView["returned"];
  steps: RevisedPricingStep[];
};

type Effect = {
  projectId: ProjectId;
  revision: ProjectSeed["revisions"][number];
  area: number;
  amounts: Map<number, number>;
};

export function derivePricing({ events, seeds, drafts, people }: PricingInput): {
  api: PricingApi;
  /** Lays each approved revised pricing over the seeds: its addendum, the final area and the new schedule. */
  applyTo: (list: ProjectSeed[]) => void;
} {
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const seedOf = (id: ProjectId) => seeds.find((p) => p.id === id);

  // ---- Master sheets ----
  const masters = mastersAt(events, events.length);
  const specs = SPEC_IDS.map((id) => masters[id]);

  // ---- Each project's sheet: as signed, with its client's changes ----
  const openedAt = (projectId: ProjectId) => events.findIndex((e) => e.kind === "workspace.opened" && e.projectId === projectId);
  /** The step 2 save that last set the line changes of a draft, for who and when. */
  const draftChangesSaved = (draft: DraftView) => {
    const save = events.findLast(
      (e) => e.kind === "draft.saved" && e.draftId === draft.id && e.step === 2 && "lineOverrides" in e.data,
    );
    return save ? { by: save.by, at: save.at } : { by: draft.by, at: draft.startedAt || TODAY };
  };
  const projectSpecs = new Map<ProjectId, SpecSheetView>();
  for (const p of seeds) {
    const seed = PROJECT_SPECS[p.id];
    const specId = p.specId ?? seed?.specId;
    if (!specId || p.phase === "draft") continue;
    const opened = openedAt(p.id);
    const draft = opened >= 0 ? drafts.find((d) => d.projectId === p.id) : undefined;
    // A project opened in this tab signs on the master as it stood then; a seeded one on the sheet as sent.
    const sheet = draft ? mastersAt(events, opened)[specId] : copySheet(SPEC_SHEETS[specId]);
    const changes = new Map<string, LineChange>();
    if (draft) {
      const who = draftChangesSaved(draft);
      for (const c of draft.step2?.lineOverrides ?? []) changes.set(c.lineId, { ...c, ...who });
    } else {
      for (const c of seed?.changes ?? []) changes.set(c.lineId, { ...c });
    }
    for (const e of events) {
      if (e.kind === "project-spec.line-changed" && e.projectId === p.id && findLine(sheet, e.lineId)) {
        // A change to the words alone keeps a status this client already had changed.
        const prev = changes.get(e.lineId);
        changes.set(e.lineId, {
          ...prev,
          lineId: e.lineId,
          spec: e.spec,
          status: e.status ?? prev?.status,
          reason: e.reason,
          by: e.by,
          at: e.at,
        });
      }
      else if (e.kind === "project-spec.line-reset" && e.projectId === p.id) changes.delete(e.lineId);
    }
    projectSpecs.set(p.id, specSheetView(sheet, p.ratePerSqFt, [...changes.values()]));
  }

  const draftSpec = (id: DraftId): SpecSheetView | null => {
    const draft = drafts.find((d) => d.id === id);
    const s2 = draft?.step2;
    if (!draft || !s2?.specId) return null;
    const who = draftChangesSaved(draft);
    return specSheetView(
      masters[s2.specId],
      s2.rate,
      (s2.lineOverrides ?? []).map((c) => ({ ...c, ...who })),
    );
  };

  // ---- Revised pricing: replay the seed and the tab, refusing anything out of order ----
  const recs = new Map<string, Rec>();
  const step = (r: Rec, s: RevisedPricingStep) => r.steps.push(s);
  const all: { e: FirmEvent; tab: number }[] = [
    ...seedPricingEvents.map((e) => ({ e: e as FirmEvent, tab: -1 })),
    ...events.map((e, tab) => ({ e, tab })),
  ];
  for (const { e, tab } of all) {
    if (e.kind === "revised-pricing.saved") {
      const r = recs.get(e.pricingId);
      if (r && r.state !== "draft" && r.state !== "returned") continue;
      if (!seedOf(e.projectId) || !(e.area > 0)) continue;
      const next: Rec = r ?? {
        id: e.pricingId,
        projectId: e.projectId,
        state: "draft",
        area: e.area,
        addOns: [],
        createdAt: e.at,
        createdBy: e.by,
        savedAt: e.at,
        savedBy: e.by,
        steps: [],
      };
      next.state = "draft";
      next.area = e.area;
      next.addOns = e.addOns.map((a) => ({ ...a }));
      next.note = e.note;
      next.savedAt = e.at;
      next.savedBy = e.by;
      next.declined = undefined;
      step(next, { kind: "saved", at: e.at, by: e.by });
      recs.set(e.pricingId, next);
    } else if (e.kind === "revised-pricing.submitted") {
      // A business executive sends it to the Business Head; his own needs no second approval.
      const r = recs.get(e.pricingId);
      if (!r || (r.state !== "draft" && r.state !== "returned") || isBusinessHead(e.by)) continue;
      r.state = "submitted";
      r.submittedAt = e.at;
      r.submittedBy = e.by;
      r.submitNote = e.note;
      r.declined = undefined;
      step(r, { kind: "submitted", at: e.at, by: e.by, note: e.note });
    } else if (e.kind === "revised-pricing.head-approved") {
      // The Business Head's approval sends it to the client, with the executive's line.
      const r = recs.get(e.pricingId);
      if (r?.state !== "submitted" || !isBusinessHead(e.by)) continue;
      r.state = "sent";
      r.headApproval = { at: e.at, by: e.by, note: e.note, own: false };
      r.sentAt = e.at;
      r.sentBy = r.submittedBy ?? e.by;
      r.sentNote = e.clientNote ?? r.submitNote;
      step(r, { kind: "head-approved", at: e.at, by: e.by, note: e.note });
    } else if (e.kind === "revised-pricing.head-declined") {
      const r = recs.get(e.pricingId);
      if (r?.state !== "submitted" || !isBusinessHead(e.by)) continue;
      r.state = "draft";
      r.declined = { at: e.at, by: e.by, note: e.note };
      step(r, { kind: "head-declined", at: e.at, by: e.by, note: e.note });
    } else if (e.kind === "revised-pricing.sent") {
      // Only the Business Head sends straight to the client: his own, recorded as approved by him.
      const r = recs.get(e.pricingId);
      if (!r || (r.state !== "draft" && r.state !== "returned") || !isBusinessHead(e.by)) continue;
      r.state = "sent";
      r.headApproval = { at: e.at, by: e.by, own: true };
      r.sentAt = e.at;
      r.sentBy = e.by;
      r.sentNote = e.note;
      r.declined = undefined;
      step(r, { kind: "sent", at: e.at, by: e.by, note: e.note });
    } else if (e.kind === "revised-pricing.withdrawn") {
      // Taken back from the Business Head or from the client, before either answers.
      const r = recs.get(e.pricingId);
      if (r?.state !== "sent" && r?.state !== "submitted") continue;
      r.state = "draft";
      step(r, { kind: "withdrawn", at: e.at, by: e.by, note: e.reason });
    } else if (e.kind === "revised-pricing.returned") {
      const r = recs.get(e.pricingId);
      if (r?.state !== "sent") continue;
      r.state = "returned";
      r.returned = { at: e.at, by: e.by, type: e.type, note: e.note };
      step(r, { kind: "returned", at: e.at, by: e.by, note: e.note, type: e.type });
    } else if (e.kind === "revised-pricing.approved" || e.kind === "estimate.approved") {
      // Older screens record the cottage's approval as estimate.approved.
      const r = recs.get(e.kind === "estimate.approved" ? pricingIdOf("iyer-cottage") : e.pricingId);
      if (r?.state !== "sent") continue;
      r.state = "approved";
      r.approvedAt = e.at;
      r.approvedBy = e.by;
      r.approvalNote = e.note;
      r.approvedTabIndex = tab;
      step(r, { kind: "approved", at: e.at, by: e.by, note: e.note });
      if (e.kind === "revised-pricing.approved" && e.schedule) {
        r.scheduleApprovedAt = e.at;
        step(r, { kind: "schedule-approved", at: e.at, by: e.by });
      }
    } else if (e.kind === "revised-pricing.schedule-approved" || e.kind === "cottage-schedule.approved") {
      const r = recs.get(e.kind === "cottage-schedule.approved" ? pricingIdOf("iyer-cottage") : e.pricingId);
      if (r?.state !== "approved" || r.scheduleApprovedAt) continue;
      r.scheduleApprovedAt = e.at;
      step(r, { kind: "schedule-approved", at: e.at, by: e.by });
    }
  }

  // ---- Which payment rows are billed or paid (as of an approval, or now) ----
  const billedRow = (p: ProjectSeed, n: number, upto: number): { fixed: boolean; paid: boolean } => {
    const seedRow = p.milestones.find((m) => m.n === n);
    const before = events.slice(0, Math.max(0, upto));
    const received =
      seedReceipts.some((r) => r.projectId === p.id && r.n === n) ||
      before.some(
        (e) =>
          (e.kind === "receipt.recorded" && e.receipt.projectId === p.id && e.receipt.n === n) ||
          (e.kind === "payment.client-paid" && e.projectId === p.id && e.n === n),
      );
    // The sign-up BD entered in onboarding counts once the workspace opened.
    const onboarded =
      n === 0 &&
      before.some((e, i) => {
        if (e.kind !== "workspace.opened" || e.projectId !== p.id) return false;
        const signUp = drafts.find((d) => d.id === e.draftId)?.step3?.signUp;
        return i < upto && !!signUp && signUp.amount > 0;
      });
    const raised = !!seedRow?.letterNo || before.some((e) => e.kind === "payment.raised" && e.projectId === p.id && e.n === n);
    const paid = seedRow?.state === "paid" || received || onboarded;
    return { fixed: paid || raised || (!!seedRow && BILLED.includes(seedRow.state)), paid };
  };

  const clientFirst = (p: ProjectSeed) =>
    p.id === "iyer" || p.id === "iyer-cottage" ? "Meera" : (p.clients[0] ?? "the client").split(" ")[0];

  // ---- Views, in the order they were started; an approval's effect lands on the next ----
  const views: RevisedPricingView[] = [];
  const effects: Effect[] = [];
  const ordered = [...recs.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  for (const r of ordered) {
    const p = seedOf(r.projectId);
    if (!p) continue;
    const perimeter = p.plotPerimeter;
    const addOns: RevisedAddOnView[] = r.addOns.map((a) => ({
      ...a,
      ...priced(addOnAmount(a, perimeter)),
      formula: addOnFormula(a, perimeter),
    }));
    // area × rate + add-ons (estimate.ts names it the contract value of a new estimate): here, the net cost.
    const value = contractValue(r.area, p.ratePerSqFt, addOns);
    const previousAmount = p.originalValue + p.revisions.reduce((sum, x) => sum + x.amount, 0);
    const previous = priced(previousAmount);
    const next = priced(value.amount);
    const upto = r.state === "approved" ? (r.approvedTabIndex ?? -1) : events.length;
    const rows: SpreadRow[] = p.milestones.map((m) => ({
      n: m.n,
      name: m.name,
      percent: m.percent,
      amount: m.amount,
      ...billedRow(p, m.n, upto),
    }));
    const spread = respread(rows, next.amount);
    const addendumNo = p.revisions.length + 1;
    const addendum = `Addendum ${addendumNo}`;
    const client = clientFirst(p);
    const scheduleState: RevisedPricingView["scheduleState"] =
      r.state === "approved" ? (r.scheduleApprovedAt ? "approved" : "waiting") : null;
    const head = personOf(BUSINESS_HEAD)?.first ?? "the Business Head";
    const stateWords =
      r.state === "draft"
        ? r.declined
          ? `${personOf(r.declined.by)?.first ?? head} declined`
          : "Draft"
        : r.state === "submitted"
          ? `With ${head}`
          : r.state === "sent"
            ? `With ${client}`
            : r.state === "returned"
              ? r.returned?.type === "question"
                ? `${client} asked a question`
                : `${client} sent it back`
              : `Approved, ${addendum}`;
    const issuedOn = r.sentAt ? datePart(r.sentAt) : undefined;
    views.push({
      id: r.id,
      projectId: p.id,
      projectName: p.name,
      state: r.state,
      stateWords,
      waitingOn:
        r.state === "draft" || r.state === "returned"
          ? "staff"
          : r.state === "submitted"
            ? "head"
            : r.state === "sent" || scheduleState === "waiting"
              ? "client"
              : null,
      forClient: r.state === "sent" || r.state === "returned" || r.state === "approved",
      rate: p.ratePerSqFt,
      specId: projectSpecs.get(p.id)?.specId ?? p.specId ?? null,
      area: { before: p.builtUpArea, after: r.area, change: r.area - p.builtUpArea },
      areaValue: priced(value.base),
      addOns,
      addOnsValue: priced(value.addOns),
      contract: priced(p.originalValue),
      previous,
      next,
      netCost: next,
      difference: { amount: next.amount - previous.amount, gst: next.gst - previous.gst, total: next.total - previous.total },
      schedule: spread.rows,
      gap: {
        amount: spread.gap,
        into: spread.into,
        note: gapNote(spread, next.amount - previous.amount),
        noteWithGst: gapNote(spread, next.amount - previous.amount, { gst: true }),
      },
      addendumNo,
      addendum,
      note: r.note,
      createdAt: r.createdAt,
      createdBy: r.createdBy,
      savedAt: r.savedAt,
      savedBy: r.savedBy,
      preparedBy: r.savedBy,
      submittedAt: r.submittedAt,
      submittedBy: r.submittedBy,
      submitNote: r.submitNote,
      headApproval: r.headApproval,
      declined: r.state === "draft" ? r.declined : undefined,
      sentAt: r.sentAt,
      sentBy: r.sentBy,
      sentNote: r.sentNote,
      issuedOn,
      validUntil: issuedOn ? addDays(issuedOn, 15) : undefined,
      approvedAt: r.approvedAt,
      approvedBy: r.approvedBy,
      approvalNote: r.approvalNote,
      scheduleState,
      scheduleApprovedAt: r.scheduleApprovedAt,
      returned: r.returned,
      steps: r.steps,
    });
    if (r.state === "approved" && r.approvedAt) {
      effects.push({
        projectId: p.id,
        revision: {
          id: r.id,
          label: `${addendum}, revised pricing`,
          amount: next.amount - previousAmount,
          days: 0,
          approvedAt: r.approvedAt,
        },
        area: r.area,
        amounts: new Map(spread.rows.map((row) => [row.n, row.amount])),
      });
    }
  }

  const applyTo = (list: ProjectSeed[]) => {
    for (const fx of effects) {
      const p = list.find((x) => x.id === fx.projectId);
      if (!p || p.revisions.some((x) => x.id === fx.revision.id)) continue;
      p.revisions.push({ ...fx.revision });
      p.builtUpArea = fx.area;
      p.milestones = p.milestones.map((m) => ({ ...m, amount: fx.amounts.get(m.n) ?? m.amount }));
    }
  };

  // ---- Rack rates: the seed, then the admin's changes ----
  const rackRates: RackRateView[] = SEED_RACK_RATES.map((seed) => {
    const rate: RackRateView = { ...seed, empty: false, words: "", history: [] };
    for (const e of events) {
      if (e.kind !== "rack-rate.set" || e.rateId !== seed.id || !rackRateFields(seed.id).includes(e.field)) continue;
      const to = e.to === null ? null : Math.max(0, Math.round(e.to));
      rate[e.field] = to;
      rate.history.push({ at: e.at, by: e.by, field: e.field, from: e.from, to, reason: e.reason });
      rate.changed = { at: e.at, by: e.by, reason: e.reason };
    }
    rate.empty = rackRateFields(seed.id).some((f) => !((rate[f] ?? 0) > 0));
    rate.words = rackRateWords(rate);
    return rate;
  });
  const rackRate = (id: RackRateId) => rackRates.find((r) => r.id === id) ?? rackRates[0];

  // ---- Who may do what ----
  const roleOf = (person: PersonId) => personOf(person)?.role;
  /** Business development prepares it (the executives and the Business Head), before construction. */
  const canPrice = (projectId: ProjectId, person: PersonId) => {
    const p = seedOf(projectId);
    const me = personOf(person);
    return !!p && PRICING_PHASES.has(p.phase) && me?.role === "bd" && me.active;
  };
  const viewFor = (projectId: ProjectId) => views.find((v) => v.projectId === projectId) ?? null;
  const pricingActions = (projectId: ProjectId, person: PersonId): PricingActions => {
    const v = viewFor(projectId);
    const may = canPrice(projectId, person);
    const head = may && isBusinessHead(person);
    const open = !v || v.state === "draft" || v.state === "returned";
    const forward = may && !!v && open ? (head ? "client" : "head") : null;
    return {
      save: may && open,
      submit: forward === "head",
      send: forward !== null,
      forward,
      withdraw: may && (v?.state === "sent" || v?.state === "submitted"),
      approve: head && v?.state === "submitted",
      decline: head && v?.state === "submitted",
    };
  };

  return {
    applyTo,
    api: {
      specs,
      spec: (id) => masters[id],
      specDefaults: (id) => ({ specId: id, category: masters[id].category, rate: masters[id].rate }),
      projectSpec: (id) => projectSpecs.get(id) ?? null,
      draftSpec,
      revisedPricing: views,
      revisedPricingOf: (id) => views.find((v) => v.id === id),
      revisedPricingFor: viewFor,
      showsRevisedPricing: (projectId) => {
        const p = seedOf(projectId);
        return !!p && (!!viewFor(projectId) || PRICING_PHASES.has(p.phase));
      },
      canPrice,
      pricingActions,
      pricingForHead: views
        .filter((v) => v.state === "submitted")
        .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "")),
      rackRates,
      rackRate,
      presetAddOn: (preset, id, projectId) => {
        const p = seedOf(projectId);
        return presetAddOn(preset, id, { plotPerimeter: p?.plotPerimeter ?? 0, specId: projectSpecs.get(projectId)?.specId ?? p?.specId }, rackRates);
      },
      canChangeSpec: (projectId, person) => {
        const p = seedOf(projectId);
        const role = roleOf(person);
        return !!p && p.phase !== "draft" && (role === "admin" || role === "bd" || p.team.head === person);
      },
    },
  };
}

// ---- Add-on presets and rack rates ----

/** The spec sheets whose main gate is priced at the eco figure. */
const ECO_SPECS = new Set<SpecId>(["eb6", "eb8"]);

/** "₹1,50,000", "₹35,000 · ₹60,000 eco", "₹2,000 per ft + ₹3,00,000", "₹1,200 per sq ft", or "Not set". */
export function rackRateWords(rate: Pick<RackRateSeed, "id" | "basis" | "unit" | "rate" | "eco" | "fixed">): string {
  const set = (n: number | null | undefined): n is number => typeof n === "number" && n > 0;
  if (!set(rate.rate)) return "Not set";
  if (rate.basis === "per-unit-plus")
    return `${inr(rate.rate)} per ${rate.unit ?? "unit"}${set(rate.fixed) ? ` + ${inr(rate.fixed)}` : ""}`;
  if (rate.basis === "per-unit") return `${inr(rate.rate)} per ${rate.unit ?? "unit"}`;
  return rate.id === "main-gate" && set(rate.eco) ? `${inr(rate.rate)} · ${inr(rate.eco)} eco` : inr(rate.rate);
}

/**
 * A preset as a new add-on line for a project, at the rack rate: the compound wall from its
 * perimeter × the rate per ft + the fixed sum, the main gate at its figure (the eco figure on the
 * eco sheets), the rest at their figure. A rack rate not set gives a line at ₹0, which cannot be
 * saved until a figure is typed in. Pass `firm.rackRates` (or use `firm.presetAddOn`); without
 * them the rack rates as the portal starts are used.
 */
export function presetAddOn(
  preset: RevisedPreset,
  id: string,
  project: { plotPerimeter: number; specId?: SpecId | null },
  rates: readonly RackRateSeed[] = SEED_RACK_RATES,
): RevisedAddOnInput {
  const info = REVISED_PRESETS.find((x) => x.id === preset) ?? REVISED_PRESETS[0];
  const rack = rates.find((r) => r.id === preset) ?? SEED_RACK_RATES.find((r) => r.id === preset);
  const figure = (n: number | null | undefined) => (typeof n === "number" && n > 0 ? n : 0);
  if (preset === "compound-wall")
    return { id, preset, name: info.name, qty: project.plotPerimeter, unit: "ft", rate: figure(rack?.rate), fixed: figure(rack?.fixed) };
  if (preset === "main-gate") {
    const eco = project.specId ? ECO_SPECS.has(project.specId) : false;
    // An eco sheet takes the eco figure only: one not entered leaves the line to be typed in.
    return { id, preset, name: info.name, amount: figure(eco ? rack?.eco : rack?.rate) };
  }
  if (rack?.basis === "per-unit") return { id, preset, name: info.name, qty: 0, unit: rack.unit, rate: figure(rack.rate) };
  return { id, preset, name: info.name, amount: figure(rack?.rate) };
}
