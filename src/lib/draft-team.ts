/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Person, PersonId } from "./firm-data";

// Whether the team a draft's step 4 names still stands. People leave and change posts between
// the day the step is saved and the day the workspace opens: such a team never opens a house, and
// the screen says who to choose again. The draft (firm.ts), its form and the writers all ask here.

/** A place on a draft's team, as step 4 saves it. */
export type DraftTeamField = "poc" | "head" | "manager" | "engineers" | "procurement" | "architects";

export type DraftTeamProblem = {
  field: DraftTeamField;
  personId: string;
  /** "Manjunath K has left", "Suresh Gowda is no longer a Project Manager". */
  words: string;
  /** What to do: "Choose the Project Manager again in step 4." */
  fix: string;
};

type Lookup = {
  person: (id: PersonId) => Person | undefined;
  isProjectManager: (id: PersonId) => boolean;
};

/** Each place: whose it is, and how it is said. In the order the form asks. */
const PLACES: { field: DraftTeamField; fits: (p: Person, f: Lookup) => boolean; was: string; choose: string }[] = [
  { field: "poc", fits: (p) => p.role === "bd", was: "in business development", choose: "the point of contact" },
  { field: "head", fits: (p) => p.role === "architect", was: "an architect", choose: "the Project Head" },
  { field: "manager", fits: (p, f) => p.role === "site" && f.isProjectManager(p.id), was: "a Project Manager", choose: "the Project Manager" },
  { field: "engineers", fits: (p, f) => p.role === "site" && !f.isProjectManager(p.id), was: "a site engineer", choose: "the site engineer" },
  { field: "procurement", fits: (p) => p.role === "finance", was: "in procurement", choose: "procurement" },
  { field: "architects", fits: (p) => p.role === "architect", was: "an architect", choose: "the architects" },
];

/**
 * The first person on the team who can no longer hold their place: they left, or their post
 * changed. Null when it stands. A place left empty ("" or missing) is fine; a value that is no
 * person at all is not.
 */
export function draftTeamProblem(f: Lookup, team: Partial<Record<DraftTeamField, unknown>> | null | undefined): DraftTeamProblem | null {
  if (!team) return null;
  for (const place of PLACES) {
    const value = team[place.field];
    if (value === undefined || value === null || value === "") continue;
    const list = place.field === "poc" || place.field === "head" || place.field === "manager" ? [value] : Array.isArray(value) ? (value as unknown[]) : [value];
    for (const id of list) {
      const person = typeof id === "string" ? f.person(id) : undefined;
      if (person?.active && place.fits(person, f)) continue;
      return {
        field: place.field,
        personId: typeof id === "string" ? id : "",
        words: !person ? "Someone on the team is not in the portal" : !person.active ? `${person.name} has left` : `${person.name} is no longer ${place.was}`,
        fix: `Choose ${place.choose} again in step 4.`,
      };
    }
  }
  return null;
}
