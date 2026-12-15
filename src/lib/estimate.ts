/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { GST_RATE, withGst } from "./demo-data";
import type { Firm } from "./firm";
import { templateOf, type CategoryId, type ProjectId, type TemplateMilestone } from "./firm-data";
import { addDays, inr, listWords } from "./format";
import type { RevisedAddOnInput } from "./pricing-data";
import type { RevisedPricingView } from "./pricing";
import { today } from "./clock";

// The estimate as pure arithmetic, so a server page, a client sheet and a check can all
// work it out. Part A is the house: built-up area at the spec's rate per sq ft (the contract
// value), plus add-ons, with GST. Part B is the work around it, each item with its formula
// written out. Every figure comes before GST and with it: payments, demand letters and the
// schedule are paid with GST. Revised pricing keeps the signed rate and re-spreads the
// instalments not yet billed (respread()).

/** A figure before GST, its GST at 18%, and the two together. */
export type Priced = { amount: number; gst: number; total: number };

/** An amount before GST with its GST and total. The same rounding as every payment. */
export function priced(amount: number): Priced {
  return withGst(amount);
}

export const GST_PERCENT = Math.round(GST_RATE * 100);

export type EstimateInput = {
  projectId: ProjectId;
  name: string;
  clients: string[];
  category: CategoryId;
  /** Built-up area in sq ft. */
  area: number;
  /** Before GST, per sq ft. */
  rate: number;
  addOns: { name: string; amount: number }[];
  /** Plot perimeter in ft, for the compound wall. */
  plotPerimeter: number;
  /**
   * Before GST. A compound wall's amount is worked out from the perimeter at its rate per ft
   * and fixed sum: as saved with it (₹2,000 and ₹3,00,000 when it has none), or `wall`.
   */
  partB: { id: string; name: string; amount: number; rate?: number; fixed?: number }[];
  /**
   * The compound wall's rack rate as Setup has it now (0 for a figure not entered): a draft not
   * yet signed is priced on it. A wall with either figure missing is left out until it is entered.
   */
  wall?: { rate: number; fixed: number };
  issuedOn: string;
  /** Payment amounts before GST, n 0 to 10, when they are not simply the percentages. */
  schedule?: number[];
  scheduleNote?: string;
  /** Milestones 1 to 10 from the category template as the admin left it. The seed template when absent. */
  milestones?: TemplateMilestone[];
};

export type EstimateRow = { name: string; formula: string; amount: number; gst: number; total: number };

export type EstimateResult = {
  partA: {
    /** Built-up area × rate, before GST: the contract value before add-ons. */
    base: number;
    baseGst: number;
    baseTotal: number;
    /** Add-ons before GST. */
    addOns: number;
    addOnsGst: number;
    addOnsTotal: number;
    /** Each add-on before and with GST. */
    addOnLines: ({ name: string } & Priced)[];
    /** Part A before GST: base plus add-ons. */
    amount: number;
    gst: number;
    total: number;
  };
  /** The contract value: Part A before GST, its GST and with GST. */
  contract: Priced;
  partB: { items: EstimateRow[]; amount: number; gst: number; total: number };
  /** Part A and Part B together, before GST and with it. `total` is `grandTotal`. */
  grand: Priced;
  grandTotal: number;
  validUntil: string;
  /** The sign-up and ten instalments on Part A, each before GST, its GST and with GST. */
  schedule: { n: number; name: string; percent: number; amount: number; gst: number; total: number }[];
};

// ---- The compound wall ----

/** The compound wall as the portal had it: the rack rate's starting figures (pricing-data.ts SEED_RACK_RATES). */
export const WALL_RATE = 2000;
export const WALL_FIXED = 300000;

/** Perimeter × rate + the fixed sum, before GST (₹2,000 a ft + ₹3,00,000 unless given). */
export function wallAmount(perimeter: number, rate: number = WALL_RATE, fixed: number = WALL_FIXED): number {
  return perimeter > 0 ? Math.round(perimeter * rate + fixed) : 0;
}

function wallFormula(perimeter: number, rate: number = WALL_RATE, fixed: number = WALL_FIXED): string {
  return `${perimeter.toLocaleString("en-IN")} ft × ${inr(rate)} + ${inr(fixed)}`;
}

/**
 * Part B's compound wall and sump at Poetry's rack rates as Setup has them (0 for a figure not
 * entered): what a draft not yet signed is priced on. Signed figures keep what was saved.
 */
export function partBRack(firm: Pick<Firm, "rackRate">): { wall: { rate: number; fixed: number }; sump: number } {
  const wall = firm.rackRate("compound-wall");
  return { wall: { rate: wall.rate ?? 0, fixed: wall.fixed ?? 0 }, sump: firm.rackRate("sump").rate ?? 0 };
}

/** A draft is signed once its agreement is saved, or its workspace opened: its Part B stays as saved from then. */
export function draftSigned(draft: { opened: boolean; step3?: { agreementFile?: string } }): boolean {
  return draft.opened || !!draft.step3?.agreementFile;
}

/**
 * A square plot's perimeter from its area in sq ft (4800 gives 277): for the compound wall
 * when step 1 has no perimeter. From written dimensions, use perimeterOf() in prospects.ts.
 */
export function perimeterFromArea(plotArea: number): number {
  return plotArea > 0 ? Math.round(4 * Math.sqrt(plotArea)) : 0;
}

// ---- The contract value ----

/**
 * Built-up area × rate per sq ft is the contract value of a new estimate; add-ons go on top.
 * Before GST and with GST. On revised pricing the same sum is the Net cost (`netCostOf`): the
 * signed contract stays as it is.
 */
export function contractValue(
  area: number,
  rate: number,
  addOns: { amount: number }[] = [],
): Priced & { base: number; addOns: number } {
  const base = Math.round(area * rate);
  const extra = addOns.reduce((sum, a) => sum + a.amount, 0);
  return { base, addOns: extra, ...priced(base + extra) };
}

/** Works out an estimate. Pure: the same input always gives the same figures. */
export function estimate(input: EstimateInput): EstimateResult {
  const value = contractValue(input.area, input.rate, input.addOns);
  const base = priced(value.base);
  const addOnLines = input.addOns.map((a) => ({ name: a.name, ...priced(a.amount) }));
  const addOns = priced(value.addOns);
  const a = priced(value.amount);
  const items: EstimateRow[] = input.partB
    .map((item) => {
      if (item.id !== "compound") return { name: item.name, formula: inr(item.amount), ...priced(item.amount) };
      const w = input.wall ?? { rate: item.rate ?? WALL_RATE, fixed: item.fixed ?? WALL_FIXED };
      const amount = w.rate > 0 && w.fixed > 0 ? wallAmount(input.plotPerimeter, w.rate, w.fixed) : 0;
      return { name: item.name, formula: wallFormula(input.plotPerimeter, w.rate, w.fixed), ...priced(amount) };
    })
    .filter((item) => item.amount > 0);
  const b = priced(items.reduce((sum, item) => sum + item.amount, 0));
  const rows = [{ n: 0, name: "Sign-up", percent: 5 }, ...(input.milestones ?? templateOf(input.category).milestones)];
  const schedule = rows.map((row, i) => {
    const amount = input.schedule?.[i] ?? Math.round((a.amount * row.percent) / 100);
    return { n: row.n, name: row.name, percent: row.percent, ...priced(amount) };
  });
  return {
    partA: {
      base: base.amount,
      baseGst: base.gst,
      baseTotal: base.total,
      addOns: addOns.amount,
      addOnsGst: addOns.gst,
      addOnsTotal: addOns.total,
      addOnLines,
      amount: a.amount,
      gst: a.gst,
      total: a.total,
    },
    contract: a,
    partB: { items, amount: b.amount, gst: b.gst, total: b.total },
    grand: { amount: a.amount + b.amount, gst: a.gst + b.gst, total: a.total + b.total },
    grandTotal: a.total + b.total,
    validUntil: addDays(input.issuedOn, 15),
    schedule,
  };
}

// ---- Revised pricing: add-ons and the new schedule ----

/**
 * An add-on's amount before GST: qty × rate (+ fixed), the wall from the perimeter × its rate
 * + its fixed sum (the portal's ₹2,000 and ₹3,00,000 when a line names none), or the lump sum.
 */
export function addOnAmount(line: RevisedAddOnInput, perimeter: number): number {
  if (line.preset === "compound-wall") return wallAmount(line.qty ?? perimeter, line.rate ?? WALL_RATE, line.fixed ?? WALL_FIXED);
  if (line.qty !== undefined && line.rate !== undefined) return Math.max(0, Math.round(line.qty * line.rate + (line.fixed ?? 0)));
  return Math.max(0, Math.round(line.amount ?? 0));
}

/** "64 sq ft × ₹1,250", "420 ft × ₹2,000 + ₹3,00,000", or undefined for a lump sum. */
export function addOnFormula(line: RevisedAddOnInput, perimeter: number): string | undefined {
  if (line.preset === "compound-wall") return wallFormula(line.qty ?? perimeter, line.rate ?? WALL_RATE, line.fixed ?? WALL_FIXED);
  if (line.qty !== undefined && line.rate !== undefined)
    return `${line.qty.toLocaleString("en-IN")}${line.unit ? ` ${line.unit}` : ""} × ${inr(line.rate)}${line.fixed ? ` + ${inr(line.fixed)}` : ""}`;
  return undefined;
}

/** A payment row as it stands: `fixed` once billed or paid on the old amount (it is not re-spread). */
export type SpreadRow = { n: number; name: string; percent: number; amount: number; fixed: boolean; paid: boolean };

export type RespreadRow = SpreadRow & {
  /** The amount before the revised pricing, before GST. */
  before: number;
  /** Its share of the new value at its percent. */
  target: number;
  /** The new amount, before GST, its GST and with GST. */
  amount: number;
  gst: number;
  total: number;
  /** Set on the row the gap went into. */
  gapIn: number;
};

type Respread = {
  rows: RespreadRow[];
  /** The new value's share the fixed rows did not take, which went into `into`. Negative when they took more. */
  gap: number;
  /** The first row not yet billed, which took the gap; null with no gap or nowhere to put it. */
  into: number | null;
};

/**
 * The schedule on a new value: every row not yet billed takes its percent of the new value;
 * a billed or paid row keeps its amount, and what it is short of its new share (or over it)
 * goes into the next row not yet billed. Iyer Farm Cottage: the sign-up was paid on
 * ₹43,20,000, so its ₹12,000 gap on ₹45,60,000 goes into instalment 1.
 */
export function respread(rows: SpreadRow[], value: number): Respread {
  let carry = 0;
  let gap = 0;
  let into: number | null = null;
  const out: RespreadRow[] = rows.map((row) => {
    const target = Math.round((value * row.percent) / 100);
    if (row.fixed) {
      carry += target - row.amount;
      gap += target - row.amount;
      return { ...row, before: row.amount, target, ...priced(row.amount), gapIn: 0 };
    }
    let amount = target + carry;
    let gapIn = carry;
    if (amount < 0) {
      // A large fall in value: this row goes to nil and the rest comes off the next one.
      gapIn = -target;
      amount = 0;
    }
    if (gapIn !== 0 && into === null) into = row.n;
    carry -= gapIn;
    return { ...row, before: row.amount, target, ...priced(amount), gapIn };
  });
  // Each share is rounded to the rupee; the rupees left over go on the last row not yet
  // billed, so the rows add up to the new value exactly (and the letters with them).
  const last = out.findLastIndex((r) => !r.fixed);
  const odd = value - out.reduce((sum, r) => sum + r.amount, 0);
  if (last >= 0 && odd !== 0 && Math.abs(odd) < out.length && out[last].amount + odd >= 0) {
    const r = out[last];
    out[last] = { ...r, ...priced(r.amount + odd) };
  }
  return { rows: out, gap, into: gap !== 0 ? into : null };
}

function rowWords(ns: number[]): string {
  const signUp = ns.includes(0);
  const rest = ns.filter((n) => n > 0);
  const parts: string[] = [];
  if (signUp) parts.push("sign-up");
  if (rest.length === 1) parts.push(`instalment ${rest[0]}`);
  else if (rest.length > 1) parts.push(`instalments ${listWords(rest.map(String))}`);
  return listWords(parts);
}

/**
 * One sentence on where the gap went, or null with none: "The sign-up was paid on the old
 * amount. The ₹12,000 gap (5% of ₹2,40,000) goes into instalment 1."
 */
export function gapNote(spread: Respread, difference: number, options: { gst?: boolean } = {}): string | null {
  if (spread.gap === 0 || spread.into === null) return null;
  const fixed = spread.rows.filter((r) => r.fixed);
  if (fixed.length === 0) return null;
  // With `gst`, the amounts as the instalments are paid (beside a with-GST schedule).
  const money = (n: number) => inr(options.gst ? priced(n).total : n);
  const percent = fixed.reduce((sum, r) => sum + r.percent, 0);
  const verb = fixed.every((r) => r.paid) ? "paid" : "billed";
  const was = fixed.length === 1 ? "was" : "were";
  const words = rowWords(fixed.map((r) => r.n));
  const share = `${percent}% of ${money(Math.abs(difference))}`;
  const head = `The ${words} ${was} ${verb} on the old amount.`;
  const base = options.gst ? " with GST" : "";
  return spread.gap > 0
    ? `${head} The ${money(spread.gap)} gap${base} (${share}) goes into instalment ${spread.into}.`
    : `${head} The ${money(-spread.gap)} over${base} (${share}) comes off instalment ${spread.into}.`;
}

// ---- The estimate for a project ----

/** Part B as signed when nothing else says: the compound wall from the perimeter, and the sump. */
const SIGNED_PART_B: EstimateInput["partB"] = [
  { id: "compound", name: "Compound wall, gate and setback works", amount: 0 },
  { id: "sump", name: "Underground sump", amount: 150000 },
];

/**
 * The estimate of a revised pricing: the final area at the signed rate, its add-ons, and the
 * new schedule. `signedPartB` is Part B as signed (Kulkarni's from onboarding), else the default.
 */
function revisedEstimateInput(
  pricing: RevisedPricingView,
  project: { name: string; clients: string[]; category: CategoryId; plotPerimeter: number },
  signedPartB: EstimateInput["partB"] = SIGNED_PART_B,
): EstimateInput {
  // An add-on now priced in the house leaves Part B, so it is not counted twice. The wall
  // line also carries the gate and the setback: once either is priced in the house, the
  // line is the compound wall alone (its formula is the wall's, as the add-on's is).
  const priced = new Set(pricing.addOns.map((a) => a.preset));
  const aroundPriced = priced.has("main-gate") || priced.has("landscaping");
  const partB = signedPartB
    .filter((item) => !(item.id === "compound" && priced.has("compound-wall")) && !(item.id === "sump" && priced.has("sump")))
    .map((item) => (item.id === "compound" && aroundPriced ? { ...item, name: "Compound wall" } : item));
  return {
    projectId: pricing.projectId,
    name: project.name,
    clients: project.clients,
    category: project.category,
    area: pricing.area.after,
    rate: pricing.rate,
    addOns: pricing.addOns.map((a) => ({ name: a.name, amount: a.amount })),
    plotPerimeter: project.plotPerimeter,
    partB,
    issuedOn: pricing.issuedOn ?? today(),
    schedule: pricing.schedule.map((row) => row.amount),
    scheduleNote: pricing.gap.note ?? undefined,
  };
}

/**
 * The estimate as it stands for a project: its revised pricing once with the client (or one
 * still with staff or the Business Head too, with `draft: true`), Kulkarni's onboarding draft,
 * or as signed.
 */
export function estimateInputFor(
  projectId: ProjectId,
  firm: Firm,
  options: { draft?: boolean; /** Only revised pricing the client has approved counts; else as signed. */ agreed?: boolean } = {},
): EstimateInput | null {
  const project = firm.project(projectId);
  const revised = firm.revisedPricingFor(projectId);
  // The onboarding draft the project opened from (Kulkarni's in the sample, or any opened here),
  // or a draft by its own id: BD prints the estimate before the workspace opens.
  const draft = firm.draftOfProject(projectId) ?? firm.drafts.find((d) => d.id === projectId);
  const counts = options.agreed ? revised?.state === "approved" : revised?.forClient || options.draft;
  if (project && revised && counts)
    return revisedEstimateInput(revised, project, draft?.step2?.partB ?? (project.portalFrom ? [] : SIGNED_PART_B));
  if (draft) {
    const s1 = draft?.step1;
    const s2 = draft?.step2;
    if (!s2) return null;
    return {
      projectId,
      // Before it opens, the draft by the name the house will take ("Kumar Residence").
      name: s1?.name ?? project?.name ?? (s1?.clients[0] ? `${s1.clients[0].split(" ").slice(-1)[0]} Residence` : undefined) ?? draft.prefill?.step1.clients[0] ?? "New client",
      clients: s1?.clients ?? project?.clients ?? draft.prefill?.step1.clients ?? [],
      category: s2.category,
      area: s2.area,
      rate: s2.rate,
      addOns: s2.addOns,
      // As step 2 works it out: step 1's perimeter, else from the plot area.
      plotPerimeter: s1?.plotPerimeter || perimeterFromArea(s2.plotArea ?? 0) || project?.plotPerimeter || 0,
      partB: s2.partB,
      // Not signed yet: the compound wall at the rack rate as it stands.
      wall: draft && !draftSigned(draft) ? partBRack(firm).wall : undefined,
      issuedOn: today(),
      // A new project starts from the template as it stands now, edits included.
      milestones: firm.templates.find((t) => t.id === s2.category)?.milestones,
    };
  }
  if (!project) return null;
  return {
    projectId,
    name: project.name,
    clients: project.clients,
    category: project.category,
    // As signed: the original value at the signed rate.
    // A running project entered without a rate keeps its built-up area (never a division by nothing).
    area: project.ratePerSqFt > 0 ? Math.round(project.originalValue / project.ratePerSqFt) : project.builtUpArea,
    rate: project.ratePerSqFt,
    addOns: [],
    plotPerimeter: project.plotPerimeter,
    // A running project brought in here entered no Part B: nothing around the house is billed.
    partB: project.portalFrom ? [] : SIGNED_PART_B,
    issuedOn: (project.signedOn ?? project.onboardedOn ?? today()).slice(0, 10),
  };
}
