/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DraftId, PersonId, ProjectId } from "./firm-data";
import type { SpecId, SpecLine, SpecLineStatus } from "./spec-sheets";

// Specs and revised pricing: the event shapes, which spec each seeded project was signed on
// (with the lines changed for its client), the revised pricing seeded before the demo, the
// add-on rack rates and the approvals of a rate below the spec sheet.
// Revised pricing is the final estimate after design: the signed rate stays, the final
// built-up area and the add-ons are priced on top. A business executive prepares it, the
// Business Head approves it, and then the client approves it in the app.
// A rate below the spec sheet's needs the Business Head's approval before the agreement.
// The design charge on the eco sheets (₹400 per sq ft) is a separate item: nothing here prices it.
// Fictional: amounts are made up except the figures marked as Poetry's. Nothing here reads a clock.

// ---- A client's own version of a line ----

/** A line changed for one client: what they get instead of the sheet's words. */
export type SpecChange = {
  lineId: string;
  spec: string;
  /** Only when the item itself is renamed. */
  particular?: string;
  /** Only when it moves between included, extra and NT. */
  status?: SpecLineStatus;
  reason: string;
};

/** A changed line saved in onboarding step 2 (`DraftStep2.lineOverrides`); the save's own time and person stand for it. */
export type DraftSpecChange = Omit<SpecChange, "reason"> & { reason?: string };

// ---- Revised pricing ----

export type RevisedPreset = "elevation" | "sump" | "windows-doors" | "compound-wall" | "main-gate" | "landscaping";

/**
 * An add-on line on revised pricing, before GST. Its amount is `qty × rate` (plus `fixed`)
 * when both are set, else `amount`. The compound wall is worked out from the plot perimeter
 * (its `qty`, in ft, or the project's perimeter when absent) × its rate + its fixed sum.
 */
export type RevisedAddOnInput = {
  /** Stable within the pricing: "a1", "a2". */
  id: string;
  preset?: RevisedPreset;
  name: string;
  qty?: number;
  /** "sq ft", "ft". */
  unit?: string;
  rate?: number;
  /** A fixed sum on top of qty × rate: the compound wall's. Absent on a wall line, ₹3,00,000. */
  fixed?: number;
  amount?: number;
};

export type RevisedPresetInfo = {
  id: RevisedPreset;
  name: string;
  /** A few words under the name; the figure comes from the rack rate (rackRateWords). */
  hint: string;
  /** The sheet line it prices. */
  lineId: string;
};

/** The sheets' chargeable extras, as revised pricing add-ons. Their figures are the rack rates below. */
export const REVISED_PRESETS: RevisedPresetInfo[] = [
  { id: "elevation", name: "Front elevation", hint: "Client’s choice", lineId: "m-elevation" },
  { id: "sump", name: "Underground sump", hint: "6,000 litres", lineId: "m-sump" },
  { id: "windows-doors", name: "Windows and doors", hint: "Openings over 20% of built-up", lineId: "w-windows" },
  { id: "compound-wall", name: "Compound wall", hint: "Plot perimeter", lineId: "m-wall" },
  { id: "main-gate", name: "Main gate", hint: "60 sq ft, mild steel", lineId: "m-gate" },
  { id: "landscaping", name: "Setback landscaping", hint: "Grass and pavement blocks", lineId: "m-landscaping" },
];

// ---- Rack rates: Poetry's add-on rates, which the admin keeps in Setup ----

export type RackRateId = RevisedPreset;
/** `rate` is the lump sum or the rate per unit; `eco` the main gate on the eco sheets; `fixed` the compound wall's fixed sum. */
export type RackRateField = "rate" | "eco" | "fixed";

export type RackRateSeed = {
  id: RackRateId;
  name: string;
  /** A lump sum, a rate per unit, or a rate per ft plus a fixed sum (the compound wall). */
  basis: "sum" | "per-unit" | "per-unit-plus";
  unit?: "sq ft" | "ft";
  /** Before GST. Null until Poetry's figure is entered: a line then needs a figure typed in. */
  rate: number | null;
  /** The main gate on the eco sheets (EB6, EB8). */
  eco?: number | null;
  /** The compound wall's fixed sum. */
  fixed?: number | null;
};

/**
 * As the portal starts: only figures from Poetry's sheets or already used in the portal. The
 * main gate's ₹35,000 (₹60,000 on the eco sheets) is on the spec sheets; the sump and the
 * compound wall were in the portal's estimate. Front elevation, windows and doors and setback
 * landscaping wait for Poetry's rack rates.
 */
export const SEED_RACK_RATES: RackRateSeed[] = [
  { id: "elevation", name: "Front elevation", basis: "sum", rate: null },
  { id: "windows-doors", name: "Windows and doors", basis: "per-unit", unit: "sq ft", rate: null },
  { id: "landscaping", name: "Setback landscaping", basis: "per-unit", unit: "sq ft", rate: null },
  { id: "main-gate", name: "Main gate", basis: "sum", rate: 35000, eco: 60000 },
  { id: "sump", name: "Underground sump", basis: "sum", rate: 150000 },
  { id: "compound-wall", name: "Compound wall", basis: "per-unit-plus", unit: "ft", rate: 2000, fixed: 300000 },
];

/** The fields a rack rate has: every one has `rate`; the gate adds `eco`, the wall `fixed`. */
export function rackRateFields(id: RackRateId): RackRateField[] {
  return id === "main-gate" ? ["rate", "eco"] : id === "compound-wall" ? ["rate", "fixed"] : ["rate"];
}

/** What revised pricing a project has, by id: one per project, "rp-<project>". */
export function pricingIdOf(projectId: ProjectId): string {
  return `rp-${projectId}`;
}

// ---- Events ----

export type PricingEventBody =
  // The admin's master sheets (Setup). Projects keep the sheet they signed on.
  | { kind: "spec.rate-set"; specId: SpecId; from: number; to: number; reason?: string }
  | {
      kind: "spec.line-edited";
      specId: SpecId;
      lineId: string;
      /** The line's name before the change, for the record. */
      particular: string;
      patch: { particular?: string; spec?: string; status?: SpecLineStatus };
      reason?: string;
    }
  | { kind: "spec.line-added"; specId: SpecId; sectionId: string; line: SpecLine; reason?: string }
  | { kind: "spec.line-removed"; specId: SpecId; lineId: string; particular: string; reason: string }
  // One client's sheet: BD, the Project Head or the admin changes a line, with a reason.
  | {
      kind: "project-spec.line-changed";
      projectId: ProjectId;
      lineId: string;
      particular: string;
      spec: string;
      status?: SpecLineStatus;
      /** The line's words before the change. */
      was: string;
      reason: string;
    }
  | { kind: "project-spec.line-reset"; projectId: ProjectId; lineId: string; particular: string; reason: string }
  // A rate below the spec sheet: a business executive asks, the Business Head approves or
  // declines with a note. A rate the Business Head enters himself is recorded as approved (`own`).
  // A draft names `draftId` (Kulkarni's also `projectId`); a project signed before the demo, `projectId` alone.
  | RateApprovalEventBody
  // Rack rates: the admin enters or changes Poetry's add-on figures (null clears one).
  | { kind: "rack-rate.set"; rateId: RackRateId; field: RackRateField; from: number | null; to: number | null; reason?: string }
  // Revised pricing: draft -> submitted (to the Business Head) -> sent to the client (his
  // approval, or his own send) -> approved by the client. The Business Head may decline it
  // back to draft with a note; the client may ask a question or send it back to staff.
  | {
      kind: "revised-pricing.saved";
      projectId: ProjectId;
      pricingId: string;
      /** The final built-up area, sq ft. */
      area: number;
      addOns: RevisedAddOnInput[];
      /** A line for the client. */
      note?: string;
    }
  /** A business executive sends the saved draft to the Business Head. `note` goes to the client with it once approved. */
  | { kind: "revised-pricing.submitted"; projectId: ProjectId; pricingId: string; value: number; note?: string }
  /**
   * The Business Head approves a submitted one: it goes to the client now. `note` is his, for
   * staff; `clientNote` is the executive's line for the client, carried from the submission.
   */
  | { kind: "revised-pricing.head-approved"; projectId: ProjectId; pricingId: string; value: number; note?: string; clientNote?: string }
  /** The Business Head declines a submitted one, with a note: back to draft for the executive. */
  | { kind: "revised-pricing.head-declined"; projectId: ProjectId; pricingId: string; note: string }
  /**
   * The Business Head sends his own straight to the client (recorded as approved by him).
   * `value` is the net cost before GST (the contract stays as signed), for the record's words.
   */
  | { kind: "revised-pricing.sent"; projectId: ProjectId; pricingId: string; value: number; note?: string }
  | { kind: "revised-pricing.withdrawn"; projectId: ProjectId; pricingId: string; reason?: string }
  | { kind: "revised-pricing.returned"; projectId: ProjectId; pricingId: string; type: "question" | "change"; note: string }
  /** `schedule`: the new payment schedule approved in the same tap. */
  | { kind: "revised-pricing.approved"; projectId: ProjectId; pricingId: string; value: number; note?: string; schedule?: boolean }
  | { kind: "revised-pricing.schedule-approved"; projectId: ProjectId; pricingId: string };

export type RateApprovalEventBody =
  | {
      kind: "rate-approval.requested";
      draftId?: DraftId;
      projectId?: ProjectId;
      specId: SpecId;
      /** The rate asked for and the sheet's, per sq ft before GST. */
      rate: number;
      sheetRate: number;
      reason: string;
    }
  | {
      kind: "rate-approval.approved";
      draftId?: DraftId;
      projectId?: ProjectId;
      specId: SpecId;
      rate: number;
      sheetRate: number;
      note?: string;
      /** The Business Head entered the rate himself. */
      own?: boolean;
    }
  | {
      kind: "rate-approval.declined";
      draftId?: DraftId;
      projectId?: ProjectId;
      specId: SpecId;
      rate: number;
      sheetRate: number;
      note: string;
    };

export type PricingEventKind = PricingEventBody["kind"];

export const PRICING_KINDS = new Set<string>([
  "spec.rate-set",
  "spec.line-edited",
  "spec.line-added",
  "spec.line-removed",
  "project-spec.line-changed",
  "project-spec.line-reset",
  "rate-approval.requested",
  "rate-approval.approved",
  "rate-approval.declined",
  "rack-rate.set",
  "revised-pricing.saved",
  "revised-pricing.submitted",
  "revised-pricing.head-approved",
  "revised-pricing.head-declined",
  "revised-pricing.sent",
  "revised-pricing.withdrawn",
  "revised-pricing.returned",
  "revised-pricing.approved",
  "revised-pricing.schedule-approved",
] satisfies PricingEventKind[]);

/** A seed fact in event form: the same derivation reads it and the tab's events. */
export type SeedPricingEvent = PricingEventBody & { id: string; at: string; by: PersonId };

// ---- Which spec each seeded project was signed on ----

export type ProjectSpecSeed = {
  specId: SpecId;
  /** Lines changed for this client before the demo. */
  changes?: (SpecChange & { by: PersonId; at: string })[];
};

/**
 * By rate and category: the city villas at ₹2,600 are the 8-inch cement block, the farmhouses
 * the farmhouse sheet, Sharma Villa (₹2,200, cement blocks) the 6-inch cement block and
 * Kulkarni Eco Home the 6-inch eco block. Rates stay as signed.
 */
export const PROJECT_SPECS: Record<ProjectId, ProjectSpecSeed> = {
  iyer: {
    specId: "cb8",
    changes: [
      {
        lineId: "b-fittings",
        spec: "Kohler",
        reason: "Meera asked for Kohler, within the same bathroom value.",
        by: "rohan",
        at: "2026-05-25T11:10",
      },
      {
        lineId: "b-sanitary",
        spec: "Kohler",
        reason: "Meera asked for Kohler, within the same bathroom value.",
        by: "rohan",
        at: "2026-05-25T11:10",
      },
    ],
  },
  "iyer-cottage": { specId: "farmhouse" },
  nair: { specId: "farmhouse" },
  dsouza: { specId: "cb8" },
  bhat: { specId: "cb8" },
  fernandes: { specId: "cb8" },
  sharma: { specId: "cb6" },
  kulkarni: { specId: "eb6" },
};

// ---- Revised pricing before the demo ----

/**
 * Iyer Farm Cottage: revised pricing prepared by Kavya, approved by Rohan and with Meera since
 * 11 Nov (1,850 sq ft at the signed ₹2,400, and a rainwater harvesting tank). Its approval then
 * asks for the schedule. Sharma Villa: prepared by Kavya and waiting for Rohan's approval.
 */
export const seedPricingEvents: SeedPricingEvent[] = [
  {
    id: "s-rp-1",
    at: "2026-11-10T16:30",
    by: "kavya",
    kind: "revised-pricing.saved",
    projectId: "iyer-cottage",
    pricingId: pricingIdOf("iyer-cottage"),
    area: 1850,
    addOns: [{ id: "a1", name: "Rainwater harvesting tank", amount: 120000 }],
  },
  {
    id: "s-rp-4",
    at: "2026-11-10T16:45",
    by: "kavya",
    kind: "revised-pricing.submitted",
    projectId: "iyer-cottage",
    pricingId: pricingIdOf("iyer-cottage"),
    value: 4560000,
  },
  {
    id: "s-rp-3",
    at: "2026-11-10T18:15",
    by: "kavya",
    kind: "revised-pricing.saved",
    projectId: "sharma",
    pricingId: pricingIdOf("sharma"),
    area: 2680,
    addOns: [
      { id: "a1", preset: "elevation", name: "Front elevation", amount: 180000 },
      { id: "a2", preset: "sump", name: "Underground sump", amount: 150000 },
      { id: "a3", preset: "windows-doors", name: "Windows and doors", qty: 64, unit: "sq ft", rate: 1250 },
    ],
  },
  {
    id: "s-rp-5",
    at: "2026-11-10T18:40",
    by: "kavya",
    kind: "revised-pricing.submitted",
    projectId: "sharma",
    pricingId: pricingIdOf("sharma"),
    value: 6306000,
  },
  {
    id: "s-rp-2",
    at: "2026-11-11T10:00",
    by: "rohan",
    kind: "revised-pricing.head-approved",
    projectId: "iyer-cottage",
    pricingId: pricingIdOf("iyer-cottage"),
    value: 4560000,
  },
];

// ---- Rates below the spec sheet, approved before the demo (and one waiting) ----

/**
 * Sharma Villa signed at ₹2,200 on the ₹2,300 sheet (CB6): Rohan onboarded it, so the rate is
 * his own, recorded as approved by him the day before the agreement. Kulkarni Eco Home's ₹2,800
 * on the ₹3,500 eco sheet (EB6) is his own too. Ritu Bhandari's draft (Kavya's) asks ₹2,450 on
 * the ₹2,600 sheet (CB8) and waits for Rohan.
 */
export const seedRateEvents: SeedPricingEvent[] = [
  {
    id: "s-rate-2",
    at: "2026-11-05T10:10",
    by: "rohan",
    kind: "rate-approval.approved",
    projectId: "sharma",
    specId: "cb6",
    rate: 2200,
    sheetRate: 2300,
    note: "Fixed budget; plain elevation and fewer openings.",
    own: true,
  },
  {
    id: "s-rate-3",
    at: "2026-11-08T16:20",
    by: "rohan",
    kind: "rate-approval.approved",
    draftId: "kulkarni",
    projectId: "kulkarni",
    specId: "eb6",
    rate: 2800,
    sheetRate: 3500,
    note: "Launch rate for the first eco home at Hesaraghatta.",
    own: true,
  },
  {
    id: "s-rate-4",
    at: "2026-11-10T11:40",
    by: "kavya",
    kind: "rate-approval.requested",
    draftId: "new-3",
    specId: "cb8",
    rate: 2450,
    sheetRate: 2600,
    reason: "She has a ₹2,400 quote from another builder.",
  },
];
