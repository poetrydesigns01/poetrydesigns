/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { SpecSheetView } from "./pricing";

// The house's project sheet (PID, Poetry 12 Dec): the facts a site person builds by (floor to
// floor height, plinth and lintel height, the walls' blocks, the concrete) and the house's
// specification, line by line, with the client's changes marked, and no money in it: no rate,
// no price, no chargeable extra. Pure: from the house's own spec (firm.projectSpec).

export type ProjectSheetFact = {
  /** The spec line it comes from: "s-floor-height". */
  id: string;
  /** "Floor to floor height". */
  label: string;
  /** "12 feet/Architect's Advise". */
  value: string;
  /** Changed for this client. */
  changed: boolean;
};

export type ProjectSheetLine = { id: string; particular: string; spec: string; changed: boolean };

export type ProjectSheet = {
  projectId: string;
  code: string;
  name: string;
  /** "Plot 18, JN4 · 4th Cross, Jayanagar 4th Block, Bengaluru 560011". */
  siteLine: string;
  /** Sq ft; null when not entered. */
  builtUpArea: number | null;
  plotArea: number | null;
  /** "CB8H12_2026"; "" with no spec. */
  specCode: string;
  /** "8-inch cement block". */
  specName: string;
  facts: ProjectSheetFact[];
  sections: { id: string; title: string; lines: ProjectSheetLine[] }[];
  /** Lines changed for this client. */
  changedCount: number;
};

/** The facts on top, in order, by spec line. */
const FACTS: { id: string; label: string }[] = [
  { id: "s-floor-height", label: "Floor to floor height" },
  { id: "s-plinth", label: "Plinth height" },
  { id: "s-lintel", label: "Lintel height" },
  { id: "s-outer-blocks", label: "Outer walls" },
  { id: "s-inner-blocks", label: "Inner walls" },
  { id: "s-rcc", label: "Slab and roof concrete" },
  { id: "s-steel", label: "Steel" },
  { id: "s-footing-depth", label: "Footing depth" },
];

/** Price words a spec line may carry ("upto Rs. 100/-", "(Extra: Chargeable)", "to be charged on actuals"), taken out for the site. */
const MONEY_BITS: RegExp[] = [
  /\s*\((?:rates?\s+in\s+rs[^)]*|extra[^)]*|optional with additional charges)\)/gi,
  /\s*-?\s*to be charged[^.;()]*(?:\([^)]*\))?/gi,
  /\s*(?:of|upto|up to)?\s*(?:a\s+)?(?:value of\s+)?(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d+)?\s*(?:\/-|-\/)?(?:\s*(?:\/|per)\s*(?:sq\.?\s*ft\.?|bathroom|running ft\.?))?\s*(?:additional)?/gi,
  /\s*extra:\s*chargeable[^.;]*/gi,
  /\s*\bchargeable\b[^.;]*/gi,
];

/** A spec's words with every price taken out; "" when nothing is left but money. */
export function moneyFree(text: string): string {
  let out = text;
  for (const bit of MONEY_BITS) out = out.replace(bit, "");
  out = out
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;])/g, "$1")
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, "")
    .trim();
  return /\b(?:rs\.?|inr)\s*\d|₹|charge/i.test(out) ? "" : out;
}

/** A house's sheet from its spec, with no money in it. Null with no spec (a draft, or a project with none). */
export function projectSheetOf(
  project: { id: string; code: string; name: string; layout: string; plotNo: string; address: string; builtUpArea: number; plotArea?: number },
  spec: SpecSheetView | null,
): ProjectSheet {
  const lines = spec ? spec.sections.flatMap((s) => s.lines) : [];
  const facts: ProjectSheetFact[] = FACTS.flatMap((f) => {
    const line = lines.find((l) => l.id === f.id);
    const value = line ? moneyFree(line.spec) : "";
    return line && value ? [{ id: f.id, label: f.label, value, changed: line.changed }] : [];
  });
  // Only what the rate includes: chargeable and non-tendered lines are the office's to price.
  const sections = (spec?.sections ?? [])
    .map((s) => ({
      id: s.id,
      title: moneyFree(s.title) || s.title.replace(/\s*\(.*\)\s*$/, ""),
      lines: s.lines
        .filter((l) => l.status === "included")
        // A line the signed sheet leaves without words (the design work) keeps no spec; one whose
        // words were all money reads "Ask the architect".
        .map((l) => ({
          id: l.id,
          particular: moneyFree(l.particular) || l.particular,
          spec: l.spec.trim() ? moneyFree(l.spec) || "Ask the architect" : "",
          changed: l.changed,
        })),
    }))
    .filter((s) => s.lines.length > 0);
  const plot = [project.plotNo ? `Plot ${project.plotNo}` : "", project.layout].filter(Boolean).join(", ");
  return {
    projectId: project.id,
    code: project.code,
    name: project.name,
    siteLine: [plot, project.address].filter(Boolean).join(" · "),
    builtUpArea: project.builtUpArea > 0 ? project.builtUpArea : null,
    plotArea: typeof project.plotArea === "number" && project.plotArea > 0 ? project.plotArea : null,
    specCode: spec?.code ?? "",
    specName: spec?.name ?? "",
    facts,
    sections,
    changedCount: lines.filter((l) => l.changed).length,
  };
}
