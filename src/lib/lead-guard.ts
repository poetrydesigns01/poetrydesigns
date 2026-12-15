/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DuplicateView } from "./desk";
import type { PersonId } from "./firm-data";

// The duplicate rule for the onboarding forms (F31): "New client" step 1 and "Add a running
// project" run the same check the enquiry form runs, on every owner's phone and email. A client
// held by another BD person (a live lead, or a client they brought in, within 12 months) cannot
// be onboarded by someone else; the admin passes a lead on (Leads), and may go ahead herself.

type Finder = { findDuplicate: (phone: string, email: string, at?: string, except?: string | string[]) => DuplicateView | null };

/**
 * The first owner whose phone or email another person holds, or null. `skip` names the holders
 * that are this same client (the draft itself, its house, the enquiry it came from); `by` is the
 * person onboarding, whose own leads and clients never block them.
 */
export function heldByAnother(
  firm: Finder,
  owners: { phone?: string; email?: string }[],
  by: PersonId | null | undefined,
  skip: (string | undefined)[] = [],
): DuplicateView | null {
  const except = skip.filter((s): s is string => !!s);
  for (const o of owners) {
    const match = firm.findDuplicate(o.phone ?? "", o.email ?? "", undefined, except);
    if (match && match.holder !== by) return match;
  }
  return null;
}

/** The refusal in words: "Pooja Nair is Rohan Menon's lead (same phone). Ask the admin to pass it on." */
export function heldWords(match: DuplicateView): string {
  return `${match.name} is ${match.holderName}'s ${match.kind === "prospect" ? "lead" : "client"} (same ${match.on}). Ask the admin to pass it on.`;
}
