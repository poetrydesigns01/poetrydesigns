/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { PersonId, ProjectId } from "./firm-data";
import type { SpecId, SpecLine, SpecLineStatus } from "./spec-sheets";

// Specs and revised pricing: the event shapes, which spec each seeded project was signed on
// (with the lines changed for its client), and the revised pricing seeded before the demo.
// Revised pricing is the final estimate after design: the signed rate stays, the final
// built-up area and the add-ons are priced on top, and the client approves it in the app.
// Fictional: every amount is made up. Nothing here reads a clock.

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
 * An add-on line on revised pricing, before GST. Its amount is `qty × rate` when both are
 * set, else `amount`. The compound wall is worked out from the plot perimeter (its `qty`,
 * in ft, or the project's perimeter when absent).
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
  amount?: number;
};

export type RevisedPresetInfo = {
  id: RevisedPreset;
  name: string;
  /** A few words under the name. */
  hint: string;
  unit?: string;
  /** Per unit, before GST. */
  rate?: number;
  /** A lump sum before GST; 0 means the amount is entered for each project. */
  amount?: number;
  /** The sheet line it prices. */
  lineId: string;
};

/**
 * The sheets' chargeable extras, as revised pricing add-ons. Sample figures where the sheets
 * give none (windows and doors, landscaping, elevation): the Project Head enters the amount.
 */
export const REVISED_PRESETS: RevisedPresetInfo[] = [
  { id: "elevation", name: "Front elevation", hint: "Client’s choice", amount: 0, lineId: "m-elevation" },
  { id: "sump", name: "Underground sump", hint: "6,000 litres", amount: 150000, lineId: "m-sump" },
  { id: "windows-doors", name: "Windows and doors", hint: "Openings over 20% of built-up", unit: "sq ft", rate: 1200, lineId: "w-windows" },
  { id: "compound-wall", name: "Compound wall", hint: "Plot perimeter × ₹2,000 + ₹3,00,000", unit: "ft", rate: 2000, lineId: "m-wall" },
  { id: "main-gate", name: "Main gate", hint: "60 sq ft, mild steel", amount: 35000, lineId: "m-gate" },
  { id: "landscaping", name: "Setback landscaping", hint: "Grass and pavement blocks", unit: "sq ft", rate: 150, lineId: "m-landscaping" },
];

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
  // Revised pricing: draft -> sent -> approved (or returned to staff, then sent again).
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
  /** `value` is the new contract value before GST, for the record's words. */
  | { kind: "revised-pricing.sent"; projectId: ProjectId; pricingId: string; value: number; note?: string }
  | { kind: "revised-pricing.withdrawn"; projectId: ProjectId; pricingId: string; reason?: string }
  | { kind: "revised-pricing.returned"; projectId: ProjectId; pricingId: string; type: "question" | "change"; note: string }
  /** `schedule`: the new payment schedule approved in the same tap. */
  | { kind: "revised-pricing.approved"; projectId: ProjectId; pricingId: string; value: number; note?: string; schedule?: boolean }
  | { kind: "revised-pricing.schedule-approved"; projectId: ProjectId; pricingId: string };

export type PricingEventKind = PricingEventBody["kind"];

export const PRICING_KINDS = new Set<string>([
  "spec.rate-set",
  "spec.line-edited",
  "spec.line-added",
  "spec.line-removed",
  "project-spec.line-changed",
  "project-spec.line-reset",
  "revised-pricing.saved",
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
 * Iyer Farm Cottage: revised pricing, with Meera since 11 Nov (1,850 sq ft at the signed
 * ₹2,400, and a rainwater harvesting tank). Its approval then asks for the schedule.
 * Sharma Villa: a draft the Project Head has not sent yet.
 */
export const seedPricingEvents: SeedPricingEvent[] = [
  {
    id: "s-rp-1",
    at: "2026-11-10T16:30",
    by: "lakshmi",
    kind: "revised-pricing.saved",
    projectId: "iyer-cottage",
    pricingId: pricingIdOf("iyer-cottage"),
    area: 1850,
    addOns: [{ id: "a1", name: "Rainwater harvesting tank", amount: 120000 }],
  },
  {
    id: "s-rp-3",
    at: "2026-11-10T18:15",
    by: "vikram",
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
    id: "s-rp-2",
    at: "2026-11-11T10:00",
    by: "lakshmi",
    kind: "revised-pricing.sent",
    projectId: "iyer-cottage",
    pricingId: pricingIdOf("iyer-cottage"),
    value: 4560000,
  },
];
