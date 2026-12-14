/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm, ProjectView } from "@/lib/firm";
import {
  type CatalogueItem,
  type CatalogueUnit,
  type PersonId,
} from "@/lib/firm-data";

// The words and small sums the Project Manager's screens share: which stage a site is at,
// how a material line is said in a sentence, and the quantities a thumb can pick.

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The sites a person can request for and report on: every site being built for the Project Manager, a project engineer's own (firm.sitesFor). */
export function sitesFor(firm: Firm, person: PersonId): ProjectView[] {
  return firm.sitesFor(person);
}

// ---- Material lines ----

/** "cement", "steel", "solid blocks", "PVC conduit": the material as it is said in a sentence. */
function nounOf(item: CatalogueItem): string {
  const bare = item.name.replace(/\s*\(.*\)$/, "");
  return /^[A-Z]{2}/.test(bare) ? bare : lowerFirst(bare);
}

/** "bags", or "solid blocks" when the unit is a count. */
export function howManyWords(item: CatalogueItem): string {
  return item.unit === "nos" ? nounOf(item) : item.unit;
}

/** The quantities a thumb can pick at once, by unit. Anything else goes in the field. */
export const PRESETS: Record<CatalogueUnit, number[]> = {
  bags: [10, 25, 50, 100],
  kg: [100, 250, 500, 1000],
  "cu ft": [100, 250, 500, 1000],
  nos: [500, 1000, 2000, 3000],
  "sq ft": [200, 500, 1000, 2000],
  lengths: [20, 50, 100, 200],
};

/** One press of the stepper, by unit. */
export const STEP: Record<CatalogueUnit, number> = {
  bags: 5,
  kg: 50,
  "cu ft": 50,
  nos: 100,
  "sq ft": 100,
  lengths: 10,
};
