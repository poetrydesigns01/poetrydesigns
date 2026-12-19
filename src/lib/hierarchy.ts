/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DelegationLine } from "./bd-data";
import {
  isAccounts,
  postHolderId,
  postHolders,
  type PostId,
  isProcurementStaff,
  isSiteEngineer,
  managesSite,
  type Person,
  type PersonId,
  type ProjectId,
  type ProjectSeed,
  type StaffRole,
} from "./firm-data";
import { isClientOfHouse } from "./client-match";
import { listWords } from "./format";

// Who sees which projects, and who may hand a project down (Poetry, 7 Dec). The firm works in
// four lines, each with a head and the people under him:
//   business development  the Business Head        > business executives
//   architects            the Head Architect       > senior architects (Project Heads) > junior architects
//   site                  the Project Manager      > site engineers
//   finance               the procurement lead     > procurement staff (accounts stand beside them)
// The head of a line sees every project that has been opened and says who of his line is on
// each, except the site's: since Poetry's 19 Dec changes each Project Manager runs his own
// houses (managesSite) and sees and assigns on those only. A member sees only the projects given to them: an executive those whose client contact
// she is, a senior architect those he or she heads, a junior architect and a site engineer
// those whose team has them, procurement staff those they buy for. Accounts and the admin see
// every project. A draft is nobody's project yet (it stays under Onboarding).
// Pure: the people and projects are handed in as the firm has them (events applied).

export type Line = DelegationLine;

const LINES: Line[] = ["bd", "architect", "site", "finance"];

/** The post that heads each line; who holds it is in the tab's state (firm-data.ts postHolders). */
const LINE_POSTS: Record<Line, PostId> = {
  bd: "businessHead",
  architect: "headArchitect",
  site: "projectManager",
  finance: "procurementLead",
};

/** The first holder of each line's post, "" when nobody holds it. */
function lineHeadsNow(): Record<Line, PersonId> {
  return {
    bd: postHolderId("businessHead") ?? "",
    architect: postHolderId("headArchitect") ?? "",
    site: postHolderId("projectManager") ?? "",
    finance: postHolderId("procurementLead") ?? "",
  };
}

/** Whether a person heads a line (a line may have more than one head: the Project Managers). */
function headsLine(line: Line, id: PersonId): boolean {
  return postHolders(LINE_POSTS[line]).includes(id);
}

/** A line in words: its name, its head's title, what its members are called, and what "nobody yet" reads as. */
export const LINE_WORDS: Record<Line, { line: string; head: string; member: string; members: string; none: string }> = {
  bd: { line: "Business development", head: "Business Head", member: "Client contact", members: "Business executives", none: "No contact" },
  architect: { line: "Architects", head: "Head Architect", member: "Architect", members: "Architects", none: "No architect yet" },
  site: { line: "Site", head: "Project Manager", member: "Site engineer", members: "Site engineers", none: "No site engineer yet" },
  finance: { line: "Procurement", head: "Procurement lead", member: "Procurement", members: "Procurement", none: "No procurement yet" },
};

/**
 * What a person is on a project: the client's one contact (business development), the Project
 * Head (a senior architect), or a member of the line's team on it.
 */
type LineSlot = "contact" | "head" | "member";

/** A slot in words, for a label beside a name: "Client contact", "Project Head", "Site engineer". */
function slotWords(line: Line, slot: LineSlot): string {
  if (slot === "contact") return "Client contact";
  if (slot === "head") return "Project Head";
  return LINE_WORDS[line].member;
}

/** The fields of a project the hierarchy reads. A ProjectView has them all. */
type HierProject = Pick<ProjectSeed, "id" | "name" | "code" | "phase" | "team" | "clients" | "clientEmail" | "owners">;

type Who = Pick<Person, "id" | "role" | "senior" | "access" | "active" | "name" | "first" | "title" | "email">;

/** Someone of a line on a project. */
export type LinePerson = {
  personId: PersonId;
  name: string;
  first: string;
  title: string;
  slot: LineSlot;
  /** "Client contact", "Project Head", "Site engineer". */
  slotWords: string;
  /** The head of the line himself (the Project Manager on a site's team, the procurement lead on a project's). */
  lineHead: boolean;
};

/** Someone a head may put on a project, and whether they are on it now. */
export type DelegateOption = LinePerson & {
  on: boolean;
  /** How many opened projects they are on in this line now. */
  projects: number;
  /** "3 projects", "1 project", "No project yet". */
  projectsWords: string;
};

/** One line's choice for a project: the people to pick from and how many may be picked. */
export type DelegateChoice = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  line: Line;
  /** "Site engineers", "Client contact", "Architects", "Procurement". */
  title: string;
  /**
   * one: exactly one person (business development's client contact).
   * many: any number, none included (site engineers, procurement staff).
   * head-and-many: exactly one Project Head (slot "head") and any number of architects (slot "member").
   */
  mode: "one" | "many" | "head-and-many";
  options: DelegateOption[];
  /** The options on the project now: what the control starts with. */
  current: PersonId[];
  /** Who is on it now, in words: "Manjunath", "Lakshmi, with Karan", or the line's "nobody yet". */
  words: string;
};

export type DelegateProblem = "not-allowed" | "no-project" | "not-in-line" | "one-contact" | "one-head" | "same";

export const DELEGATE_PROBLEM_WORDS: Record<DelegateProblem, string> = {
  "not-allowed": "Only the head of the line or the admin assigns a project",
  "no-project": "This project is not open yet",
  "not-in-line": "Pick from your own team",
  "one-contact": "Pick one contact",
  "one-head": "Pick one Project Head",
  same: "Nothing to change",
};

/** What a delegation records: the line's whole list on the project afterwards, and before. */
type Delegation = {
  projectId: ProjectId;
  line: Line;
  people: PersonId[];
  was: PersonId[];
  /** Architects: the Project Head, when it changes. */
  head?: PersonId;
  headWas?: PersonId;
};

type DelegationPlan = { ok: true; delegation: Delegation } | { ok: false; reason: DelegateProblem };

// ---- The rules, person by person ----

/** The line a role works in; the admin and a client are in none. */
export function lineOfRole(role: Person["role"] | StaffRole | null | undefined): Line | null {
  return role === "bd" || role === "architect" || role === "site" || role === "finance" ? role : null;
}

/** The head of a line: the Business Head, the Head Architect, the Project Manager, the procurement lead. */
function isLineHead(person: Pick<Person, "id" | "role"> | null | undefined): boolean {
  const line = lineOfRole(person?.role);
  return !!person && !!line && headsLine(line, person.id);
}

/** Who sees every opened project: the head of a line (the site's aside: his own houses), accounts (they cover every project) and the admin. */
function seesEveryProject(person: Pick<Person, "id" | "role" | "access"> | null | undefined): boolean {
  return !!person && (person.role === "admin" || (isLineHead(person) && person.role !== "site") || isAccounts(person));
}

/** Whether a person is on a project in their own line (whatever they may see beyond it). */
function onProject(project: Pick<HierProject, "team">, person: Pick<Person, "id" | "role">): boolean {
  switch (person.role) {
    case "bd":
      return project.team.poc === person.id;
    case "architect":
      return project.team.head === person.id || project.team.architects.includes(person.id);
    case "site":
      return project.team.engineers.includes(person.id);
    case "finance":
      return project.team.procurement.includes(person.id);
    default:
      return false;
  }
}

/** Whether a project is a client's own, decided by who she is, not her name (client-match.ts). */
function isClientOf(project: Pick<HierProject, "id" | "clients" | "clientEmail" | "owners">, person: Pick<Person, "id" | "role" | "name" | "email">): boolean {
  return isClientOfHouse(project, person);
}

/**
 * The projects a person holds, in the order the firm lists them. Staff: every opened project
 * for the head of a line, accounts and the admin; for anyone else the opened projects they are
 * on. A client: her own one house (the first she is a client of; each house is separate).
 * `role` is the area the list is for; a person's projects follow their own place in the firm,
 * so it only matters for a client.
 */
function assignedProjects<P extends HierProject>(role: StaffRole | "client", person: Who | null | undefined, projects: P[]): P[] {
  if (!person) return [];
  const open = projects.filter((p) => p.phase !== "draft");
  if (role === "client" || person.role === "client") return open.filter((p) => isClientOf(p, person)).slice(0, 1);
  if (seesEveryProject(person)) return open;
  // A Project Manager: the houses he runs (Poetry, 19 Dec).
  if (person.role === "site" && isLineHead(person)) return open.filter((p) => managesSite(person.id, p));
  return open.filter((p) => onProject(p, person));
}

/** Who of a line is on a project: the contact; the Project Head and the architects; the engineers; procurement. */
function lineOn(project: Pick<HierProject, "team">, line: Line, people: Who[]): LinePerson[] {
  const ids: [PersonId, LineSlot][] =
    line === "bd"
      ? [[project.team.poc, "contact"]]
      : line === "architect"
        ? [[project.team.head, "head"], ...project.team.architects.filter((id) => id !== project.team.head).map((id): [PersonId, LineSlot] => [id, "member"])]
        : (line === "site" ? project.team.engineers : project.team.procurement).map((id): [PersonId, LineSlot] => [id, "member"]);
  return ids.map(([id, slot]) => linePerson(id, line, slot, people));
}

function linePerson(id: PersonId, line: Line, slot: LineSlot, people: Who[]): LinePerson {
  const p = people.find((x) => x.id === id);
  return {
    personId: id,
    name: p?.name ?? id,
    first: p?.first ?? id,
    title: p?.title ?? "",
    slot,
    // The head of a line on the team reads as what they are ("Project Manager"), not as a member
    // ("Site engineer") (F68).
    slotWords: slot === "member" && headsLine(line, id) && p?.title ? p.title : slotWords(line, slot),
    lineHead: headsLine(line, id),
  };
}

/**
 * The people the head of a line picks from, each with the slot they would take: business
 * development anyone in it (as the client's contact, the Business Head himself included);
 * architects the seniors as Project Head and the juniors as architects; the site its engineers;
 * finance its procurement staff. Only people still with the firm.
 */
function lineOptions(line: Line, people: Who[]): { person: Who; slot: LineSlot }[] {
  const active = people.filter((p) => p.active && p.role === line);
  if (line === "bd") return active.map((person) => ({ person, slot: "contact" as const }));
  if (line === "architect") return active.map((person) => ({ person, slot: person.senior ? ("head" as const) : ("member" as const) }));
  if (line === "site") return active.filter((p) => isSiteEngineer(p)).map((person) => ({ person, slot: "member" as const }));
  return active.filter((p) => isProcurementStaff(p)).map((person) => ({ person, slot: "member" as const }));
}

/** The line a person may assign on a project: their own as its head; any (the one named) as the admin; else none. */
function delegatingLine(person: Who | null | undefined, line: Line | undefined): Line | null {
  if (!person || !person.active) return null;
  if (person.role === "admin") return line ?? null;
  const own = lineOfRole(person.role);
  if (!own || !isLineHead(person)) return null;
  return line === undefined || line === own ? own : null;
}

/** Whether a person may hand a project down a line: the head of that line, or the admin; never a draft. */
function canDelegate(person: Who | null | undefined, project: Pick<HierProject, "phase" | "team"> | null | undefined, line?: Line): boolean {
  if (!person || !person.active || !project || project.phase === "draft") return false;
  if (person.role === "admin") return true;
  // A Project Manager hands down only the houses he runs.
  if (person.role === "site" && !managesSite(person.id, project)) return false;
  return delegatingLine(person, line) !== null;
}

const sameList = (a: PersonId[], b: PersonId[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Works out a delegation: `picked` is everyone of the line the head wants on the project (the
 * control's ticked people). Refused for anyone but the head of the line or the admin, for a
 * draft, for a person outside the line's options, for business development without exactly one
 * contact, for architects with more than one Project Head, and when nothing would change.
 * People on the team who are not options (the head of the line himself, someone who has left)
 * stay as they are; the order of the team is kept and new people join at the end.
 */
function planDelegation(
  project: HierProject | null | undefined,
  picked: PersonId[],
  by: Who | null | undefined,
  people: Who[],
  line?: Line,
): DelegationPlan {
  if (!project || project.phase === "draft") return { ok: false, reason: "no-project" };
  const on = delegatingLine(by, line);
  if (!on) return { ok: false, reason: "not-allowed" };
  if (by?.role === "site" && !managesSite(by.id, project)) return { ok: false, reason: "not-allowed" };
  const options = lineOptions(on, people);
  const chosen = [...new Set(picked)];
  if (chosen.some((id) => !options.some((o) => o.person.id === id))) return { ok: false, reason: "not-in-line" };
  // The people who can be picked as members of the team (a Project Head is picked apart).
  const memberIds = new Set(options.filter((o) => o.slot === "member").map((o) => o.person.id));
  const keep = (list: PersonId[], members: PersonId[]) => [
    // The team's own order: people who are not options stay, options stay while still picked.
    ...list.filter((id) => !memberIds.has(id) || members.includes(id)),
    ...members.filter((id) => !list.includes(id)),
  ];
  const base = { projectId: project.id, line: on };

  if (on === "bd") {
    if (chosen.length !== 1) return { ok: false, reason: "one-contact" };
    const was = [project.team.poc];
    if (sameList(chosen, was)) return { ok: false, reason: "same" };
    return { ok: true, delegation: { ...base, people: chosen, was } };
  }
  if (on === "architect") {
    const heads = chosen.filter((id) => options.find((o) => o.person.id === id)?.slot === "head");
    if (heads.length > 1) return { ok: false, reason: "one-head" };
    const head = heads[0] ?? project.team.head;
    const members = chosen.filter((id) => options.find((o) => o.person.id === id)?.slot === "member");
    const was = [...project.team.architects];
    const next = keep(was, members).filter((id) => id !== head);
    const headChanged = head !== project.team.head;
    if (!headChanged && sameList(next, was)) return { ok: false, reason: "same" };
    return { ok: true, delegation: { ...base, people: next, was, ...(headChanged ? { head, headWas: project.team.head } : {}) } };
  }
  const was = on === "site" ? [...project.team.engineers] : [...project.team.procurement];
  const next = keep(was, chosen);
  if (sameList(next, was)) return { ok: false, reason: "same" };
  return { ok: true, delegation: { ...base, people: next, was } };
}

/** Lays a recorded delegation over a project's team (firm.ts applies the events in order). */
export function applyDelegation(team: ProjectSeed["team"], d: Pick<Delegation, "line" | "people" | "head">): void {
  if (d.line === "bd") {
    if (d.people[0]) team.poc = d.people[0];
  } else if (d.line === "architect") {
    if (d.head) team.head = d.head;
    team.architects = d.people.filter((id) => id !== team.head);
  } else if (d.line === "site") team.engineers = [...d.people];
  else team.procurement = [...d.people];
}

/**
 * A delegation as the record says it: "Assigned Sharma Villa to Ravi Kumar as site engineer.",
 * "Made Kavya Reddy the client contact on Bhat Residence, in place of Rohan Menon.",
 * "Made Lakshmi Narayan Project Head of Sharma Villa, with Karan Joshi."
 */
export function delegationWords(d: Omit<Delegation, "projectId">, project: string, name: (id: PersonId) => string): string {
  const added = d.people.filter((id) => !d.was.includes(id));
  const removed = d.was.filter((id) => !d.people.includes(id));
  const names = (ids: PersonId[]) => listWords(ids.map(name));
  if (d.line === "bd") {
    const to = d.people[0];
    const from = d.was[0];
    return `Made ${to ? name(to) : "nobody"} the client contact on ${project}${from ? `, in place of ${name(from)}` : ""}.`;
  }
  const as =
    d.line === "architect"
      ? added.length === 1
        ? " as architect"
        : " as architects"
      : d.line === "site"
        ? added.length === 1
          ? " as site engineer"
          : " as site engineers"
        : " for procurement";
  if (d.line === "architect" && d.head) {
    const team = d.people.length > 0 ? `, with ${names(d.people)}` : "";
    return `Made ${name(d.head)} Project Head of ${project}${d.headWas ? ` in place of ${name(d.headWas)}` : ""}${team}.`;
  }
  if (added.length > 0 && removed.length > 0) return `Assigned ${project} to ${names(added)}${as}, in place of ${names(removed)}.`;
  if (added.length > 0) return `Assigned ${project} to ${names(added)}${as}.`;
  if (removed.length > 0) return `Took ${names(removed)} off ${project}.`;
  return `Kept the team on ${project}.`;
}

// ---- The firm's view ----

/** The hierarchy over the firm's live people and projects: merged into `useFirm()`. */
export type HierarchyApi<P extends HierProject = HierProject> = {
  /** The head of each line: { bd, architect, site, finance }. */
  lineHeads: Record<Line, PersonId>;
  procurementLead: PersonId;
  /** The head of a line: the Business Head, the Head Architect, the Project Manager, the procurement lead. */
  isLineHead: (person: PersonId) => boolean;
  /** The head of a line, accounts and the admin: every opened project. */
  seesEveryProject: (person: PersonId) => boolean;
  /**
   * The projects a person holds, as the firm lists them: the one list every screen, the project
   * switch, the cards and the scope read. Drafts are never in it. See assignedProjects().
   */
  assignedProjects: (role: StaffRole | "client", person: PersonId) => P[];
  /** Whether one project is in a person's list. */
  holdsProject: (projectId: ProjectId, person: PersonId) => boolean;
  /** Who of a line is on a project. */
  lineOn: (projectId: ProjectId, line: Line) => LinePerson[];
  /** May this person hand the project down (their own line as its head; any line as the admin)? Never a draft. */
  canDelegate: (person: PersonId, projectId: ProjectId, line?: Line) => boolean;
  /** The choices an Assign control offers: one for the head of a line (his line), four for the admin, none for anyone else. */
  delegateChoices: (person: PersonId, projectId: ProjectId) => DelegateChoice[];
  /** What stops a delegation, or null: words in DELEGATE_PROBLEM_WORDS. */
  checkDelegation: (projectId: ProjectId, people: PersonId[], by: PersonId, line?: Line) => DelegateProblem | null;
  /** The delegation a writer would record (the line's whole list afterwards), or why not. */
  planDelegation: (projectId: ProjectId, people: PersonId[], by: PersonId, line?: Line) => DelegationPlan;
};

const CHOICE_TITLE: Record<Line, string> = { bd: "Client contact", architect: "Architects", site: "Site engineers", finance: "Procurement" };

export function deriveHierarchy<P extends HierProject>(people: Person[], projects: P[]): HierarchyApi<P> {
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);
  const open = projects.filter((p) => p.phase !== "draft");
  // A fresh list each time (it is a short filter), so a screen may sort its own copy.
  const assignedTo = (role: StaffRole | "client", person: PersonId): P[] => assignedProjects(role, personOf(person), projects);
  /** How many opened projects someone is on in a line, in the slot they would take. */
  const load = (id: PersonId, line: Line, slot: LineSlot): number =>
    open.filter((p) =>
      line === "bd"
        ? p.team.poc === id
        : line === "architect"
          ? slot === "head"
            ? p.team.head === id
            : p.team.architects.includes(id)
          : line === "site"
            ? p.team.engineers.includes(id)
            : p.team.procurement.includes(id),
    ).length;
  const choice = (project: P, line: Line): DelegateChoice => {
    const now = lineOn(project, line, people);
    const options: DelegateOption[] = lineOptions(line, people).map(({ person, slot }) => {
      const n = load(person.id, line, slot);
      return {
        ...linePerson(person.id, line, slot, people),
        on: now.some((x) => x.personId === person.id && x.slot === slot),
        projects: n,
        projectsWords: n === 0 ? "No project yet" : n === 1 ? "1 project" : `${n} projects`,
      };
    });
    const firsts = (slot: LineSlot) => now.filter((x) => x.slot === slot).map((x) => x.first);
    const words =
      line === "architect"
        ? `${firsts("head")[0] ?? LINE_WORDS.architect.none}${firsts("member").length > 0 ? `, with ${listWords(firsts("member"))}` : ""}`
        : now.length > 0
          ? listWords(now.map((x) => x.first))
          : LINE_WORDS[line].none;
    return {
      projectId: project.id,
      projectName: project.name,
      projectCode: project.code,
      line,
      title: CHOICE_TITLE[line],
      mode: line === "bd" ? "one" : line === "architect" ? "head-and-many" : "many",
      options,
      current: options.filter((o) => o.on).map((o) => o.personId),
      words,
    };
  };
  const choices = (person: PersonId, projectId: ProjectId): DelegateChoice[] => {
    const me = personOf(person);
    const project = projectOf(projectId);
    if (!me || !project || !canDelegate(me, project)) return [];
    if (me.role === "admin") return LINES.map((line) => choice(project, line));
    const own = lineOfRole(me.role);
    return own ? [choice(project, own)] : [];
  };
  const plan = (projectId: ProjectId, picked: PersonId[], by: PersonId, line?: Line): DelegationPlan =>
    planDelegation(projectOf(projectId), picked, personOf(by), people, line);

  return {
    lineHeads: lineHeadsNow(),
    procurementLead: postHolderId("procurementLead") ?? "",
    isLineHead: (person) => isLineHead(personOf(person)),
    seesEveryProject: (person) => seesEveryProject(personOf(person)),
    assignedProjects: assignedTo,
    holdsProject: (projectId, person) => {
      const me = personOf(person);
      return assignedTo(me?.role === "client" ? "client" : "admin", person).some((p) => p.id === projectId);
    },
    lineOn: (projectId, line) => {
      const project = projectOf(projectId);
      return project ? lineOn(project, line, people) : [];
    },
    canDelegate: (person, projectId, line) => canDelegate(personOf(person), projectOf(projectId), line),
    delegateChoices: choices,
    checkDelegation: (projectId, picked, by, line) => {
      const result = plan(projectId, picked, by, line);
      return result.ok ? null : result.reason;
    },
    planDelegation: plan,
  };
}
