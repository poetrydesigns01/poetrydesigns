/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { SEED_DRAFT_IDS, type Firm } from "./firm";
import type { CategoryId, DraftId, Person, PersonId, SuggestedTeamRecord, TeamField, TeamPick } from "./firm-data";
import { postHolder } from "./posts";

// The team and advisory hours the portal suggests for a new client, each with a short reason, so
// BD may open the workspace once the agreement is in and leave the Team step (step 4) to the Head
// Architect. Pure: it reads the firm as it stands and records nothing. The Team step pre-selects
// these when nothing is saved; openWorkspace records them when step 4 was never saved.

/** The hours step 4 starts with when the project type gives none: before and during construction. */
export const DEFAULT_HOURS = { before: 12, during: 8 } as const;

/** One person picked, with why: "Fewest projects: 2". */
export type SuggestedPerson = { personId: PersonId; name: string; first: string; reason: string };

/** The suggested team and hours for a draft. `record` is what openWorkspace keeps. */
export type TeamSuggestion = {
  /** The draft's maker when in business development, else the Business Head. */
  poc: SuggestedPerson | null;
  /** The active senior architect with the fewest active projects as Project Head (a tie goes by name). */
  head: SuggestedPerson | null;
  /** The active site engineer (not a Project Manager) with the fewest active projects. */
  engineer: SuggestedPerson | null;
  /** The active Project Manager running the fewest active houses (Poetry, 19 Dec). */
  manager: SuggestedPerson | null;
  /** The procurement lead, else the procurement person with the fewest projects. */
  procurement: SuggestedPerson | null;
  /** None: the Project Head adds architects later. */
  architects: PersonId[];
  hours: { before: number; during: number; reason: string };
  /** The same as step 4's saved fields ({ poc, head, architects, engineers, procurement, credits }), ready to pre-select. */
  step4: TeamPick & { credits: { before: number; during: number } };
  /** What the workspace keeps when opened with it (the workspace.opened event's `suggested`). */
  record: SuggestedTeamRecord;
};

type FirmPart = Pick<Firm, "people" | "projects" | "postHolders" | "templates">;

/** A draft as the suggestion reads it: who made it and the category step 2 chose (else the enquiry's). */
export type SuggestDraft = { id?: DraftId; by: PersonId; step2?: { category?: CategoryId }; fromProspect?: { category: CategoryId } };

/** The sample's own drafts: step 4 starts from the firm's posts there, as it always has. */
export function isSeedDraft(id: DraftId | undefined): boolean {
  return !!id && SEED_DRAFT_IDS.has(id);
}

/** Projects that count as active: opened and not handed over. */
function activeProjects(firm: FirmPart) {
  return firm.projects.filter((p) => p.phase !== "draft" && p.phase !== "handed-over");
}

function pick(p: Person, reason: string): SuggestedPerson {
  return { personId: p.id, name: p.name, first: p.first, reason };
}

/** "Fewest projects: 2". */
export function fewestWords(n: number): string {
  return `Fewest projects: ${n}`;
}

/** The person with the fewest projects by `count`; a tie goes to the name first in the alphabet. */
function fewest(people: Person[], count: (p: Person) => number): { person: Person; n: number } | null {
  const ranked = people
    .map((person) => ({ person, n: count(person) }))
    .sort((a, b) => a.n - b.n || a.person.name.localeCompare(b.person.name));
  return ranked[0] ?? null;
}

/** Who buys for a site: the procurement team, less anyone given the accounts (as step 4 lists them). */
export function buyersOf(firm: Pick<Firm, "people">): Person[] {
  return firm.people.filter((p) => p.role === "finance" && p.active && p.teams.includes("Procurement") && !p.access.includes("finance"));
}

/**
 * The suggested team and hours for a draft (B). Point of contact: the draft's maker (BD), else
 * the Business Head. Project Head: the active senior architect with the fewest active projects as
 * head. Project Manager: the one running the fewest active houses. Site engineer: the active
 * site engineer, not a Project Manager, with the fewest active projects. Procurement: the procurement lead, else the buyer with the fewest projects.
 * Architects: none. Hours: the project type's, else DEFAULT_HOURS. A tie goes by name.
 */
export function suggestTeam(firm: FirmPart, draft: SuggestDraft): TeamSuggestion {
  const live = activeProjects(firm);
  const active = (role: Person["role"]) => firm.people.filter((p) => p.role === role && p.active);

  const maker = firm.people.find((p) => p.id === draft.by);
  const businessHead = postHolder(firm, "businessHead");
  const bossOf = businessHead ? firm.people.find((p) => p.id === businessHead.personId) : undefined;
  const poc = maker && maker.role === "bd" && maker.active ? pick(maker, "Made the draft") : bossOf ? pick(bossOf, "Business Head") : null;

  // The sample's own drafts keep the posts rule step 4 always used there: the Head Architect
  // heads, no site engineer yet, the procurement lead buys.
  const seeded = isSeedDraft(draft.id);
  const holderOf = (post: "headArchitect") => {
    const h = postHolder(firm, post);
    return h ? firm.people.find((p) => p.id === h.personId) : undefined;
  };
  const headArchitect = seeded ? holderOf("headArchitect") : undefined;
  const seniors = active("architect").filter((p) => p.senior);
  const headPick = seeded ? null : fewest(seniors, (p) => live.filter((x) => x.team.head === p.id).length);
  const head = headArchitect ? pick(headArchitect, "Head Architect") : headPick ? pick(headPick.person, fewestWords(headPick.n)) : null;

  const managers = new Set(firm.postHolders.projectManager ?? []);
  const engineers = active("site").filter((p) => !managers.has(p.id));
  const engineerPick = seeded ? null : fewest(engineers, (p) => live.filter((x) => x.team.engineers.includes(p.id)).length);
  const engineer = engineerPick ? pick(engineerPick.person, fewestWords(engineerPick.n)) : null;
  // The Project Manager running the fewest houses (named on them as their manager).
  const managerPick = seeded ? null : fewest(active("site").filter((p) => managers.has(p.id)), (p) => live.filter((x) => x.team.manager === p.id).length);
  const manager = managerPick ? pick(managerPick.person, fewestWords(managerPick.n)) : null;

  const lead = postHolder(firm, "procurementLead");
  const leadPerson = lead ? firm.people.find((p) => p.id === lead.personId) : undefined;
  const buyerPick = leadPerson ? null : fewest(buyersOf(firm), (p) => live.filter((x) => x.team.procurement.includes(p.id)).length);
  const procurement = leadPerson ? pick(leadPerson, "Procurement lead") : buyerPick ? pick(buyerPick.person, fewestWords(buyerPick.n)) : null;

  const category = draft.step2?.category ?? draft.fromProspect?.category;
  const template = category ? firm.templates.find((t) => t.id === category) : undefined;
  const hours = template?.hours
    ? { before: template.hours.before, during: template.hours.during, reason: `${template.name} hours` }
    : { before: DEFAULT_HOURS.before, during: DEFAULT_HOURS.during, reason: "Usual hours" };

  const team: TeamPick = {
    poc: poc?.personId ?? "",
    head: head?.personId ?? "",
    architects: [],
    engineers: engineer ? [engineer.personId] : [],
    procurement: procurement ? [procurement.personId] : [],
    ...(manager ? { manager: manager.personId } : {}),
  };
  const reasons: Partial<Record<TeamField, string>> = { hours: hours.reason };
  if (poc) reasons.poc = poc.reason;
  if (head) reasons.head = head.reason;
  if (engineer) reasons.engineers = engineer.reason;
  if (manager) reasons.manager = manager.reason;
  if (procurement) reasons.procurement = procurement.reason;
  const credits = { before: hours.before, during: hours.during };
  return {
    poc,
    head,
    engineer,
    manager,
    procurement,
    architects: [],
    hours,
    step4: { ...team, credits },
    record: { team, credits, reasons },
  };
}
