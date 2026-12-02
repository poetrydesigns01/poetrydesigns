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
import { addDays, datePart } from "./format";
import {
  PRICING_KINDS,
  PROJECT_SPECS,
  REVISED_PRESETS,
  pricingIdOf,
  seedPricingEvents,
  type DraftSpecChange,
  type PricingEventBody,
  type RevisedAddOnInput,
  type RevisedPreset,
} from "./pricing-data";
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
// lines, the sheet a draft is pricing on, and each project's revised pricing (its figures,
// its new schedule and where it stands). Pure: TODAY, never the clock.

// ---- Where rows link (screens may move; change them here) ----

export const PRICING_HREF = {
  /** Staff prepare, send and answer revised pricing here (the project's Revised pricing tab). */
  staff: (id: ProjectId) => `/staff/projects/${id}/pricing`,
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

export type RevisedPricingState = "draft" | "sent" | "returned" | "approved";

export type RevisedAddOnView = RevisedAddOnInput &
  Priced & {
    /** "64 sq ft × ₹1,250"; none for a lump sum. */
    formula?: string;
  };

export type RevisedPricingStep = {
  kind: "saved" | "sent" | "withdrawn" | "returned" | "approved" | "schedule-approved";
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
  /** "Draft", "With Meera", "Meera asked a question", "Sent back", "Approved, Addendum 1". */
  stateWords: string;
  /** Who moves next; null once approved with its schedule. */
  waitingOn: "staff" | "client" | null;
  /** Per sq ft before GST: the signed rate, which revised pricing never changes. */
  rate: number;
  specId: SpecId | null;
  /** Built-up area, sq ft: as signed (or as last approved) and as designed. */
  area: { before: number; after: number; change: number };
  /** The final area at the signed rate. */
  areaValue: Priced;
  addOns: RevisedAddOnView[];
  addOnsValue: Priced;
  /** The contract value before this pricing. */
  previous: Priced;
  /** The new contract value: final area × rate + add-ons. */
  next: Priced;
  /** next − previous, each figure signed. */
  difference: Priced;
  /** The sign-up and ten instalments on the new value; billed and paid rows keep their amounts. */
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
  sentAt?: string;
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
  /** May this person prepare and send revised pricing on the project (Project Head, BD, finance, admin; before construction)? */
  canPrice: (projectId: ProjectId, person: PersonId) => boolean;
  /** What this person can do to the project's revised pricing now. */
  pricingActions: (projectId: ProjectId, person: PersonId) => { save: boolean; send: boolean; withdraw: boolean };
  /** May this person change a line of the project's sheet for its client (BD, Project Head, admin)? */
  canChangeSpec: (projectId: ProjectId, person: PersonId) => boolean;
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
      step(next, { kind: "saved", at: e.at, by: e.by });
      recs.set(e.pricingId, next);
    } else if (e.kind === "revised-pricing.sent") {
      const r = recs.get(e.pricingId);
      if (!r || (r.state !== "draft" && r.state !== "returned")) continue;
      r.state = "sent";
      r.sentAt = e.at;
      r.sentBy = e.by;
      r.sentNote = e.note;
      step(r, { kind: "sent", at: e.at, by: e.by, note: e.note });
    } else if (e.kind === "revised-pricing.withdrawn") {
      const r = recs.get(e.pricingId);
      if (r?.state !== "sent") continue;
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
    const stateWords =
      r.state === "draft"
        ? "Draft"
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
        r.state === "draft" || r.state === "returned" ? "staff" : r.state === "sent" || scheduleState === "waiting" ? "client" : null,
      rate: p.ratePerSqFt,
      specId: projectSpecs.get(p.id)?.specId ?? p.specId ?? null,
      area: { before: p.builtUpArea, after: r.area, change: r.area - p.builtUpArea },
      areaValue: priced(value.base),
      addOns,
      addOnsValue: priced(value.addOns),
      previous,
      next,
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

  // ---- Who may do what ----
  const roleOf = (person: PersonId) => personOf(person)?.role;
  const canPrice = (projectId: ProjectId, person: PersonId) => {
    const p = seedOf(projectId);
    const role = roleOf(person);
    // Finance owns the final estimation in Poetry's workbook, with BD; the Project Head prepares it too.
    return (
      !!p &&
      PRICING_PHASES.has(p.phase) &&
      (role === "admin" || role === "bd" || role === "finance" || p.team.head === person)
    );
  };
  const viewFor = (projectId: ProjectId) => views.find((v) => v.projectId === projectId) ?? null;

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
      canPrice,
      pricingActions: (projectId, person) => {
        const v = viewFor(projectId);
        const may = canPrice(projectId, person);
        const open = !v || v.state === "draft" || v.state === "returned";
        return { save: may && open, send: may && !!v && open, withdraw: may && v?.state === "sent" };
      },
      canChangeSpec: (projectId, person) => {
        const p = seedOf(projectId);
        const role = roleOf(person);
        return !!p && p.phase !== "draft" && (role === "admin" || role === "bd" || p.team.head === person);
      },
    },
  };
}

// ---- Add-on presets ----

/**
 * A preset as a new add-on line for a project: the compound wall from its perimeter, the
 * main gate at its sheet's value (₹60,000 on the eco sheets), the rest at the preset's figure.
 */
export function presetAddOn(
  preset: RevisedPreset,
  id: string,
  project: { plotPerimeter: number; specId?: SpecId | null },
): RevisedAddOnInput {
  const info = REVISED_PRESETS.find((x) => x.id === preset) ?? REVISED_PRESETS[0];
  if (preset === "compound-wall") return { id, preset, name: info.name, qty: project.plotPerimeter, unit: "ft", rate: info.rate };
  if (preset === "main-gate")
    return { id, preset, name: info.name, amount: project.specId === "eb6" || project.specId === "eb8" ? 60000 : (info.amount ?? 0) };
  if (info.rate !== undefined) return { id, preset, name: info.name, qty: 0, unit: info.unit, rate: info.rate };
  return { id, preset, name: info.name, amount: info.amount ?? 0 };
}
