/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm } from "./firm";
import type { FirmEvent, Person, PersonId, ProjectId } from "./firm-data";
import { listWords } from "./format";
import { POST_MANY, POST_ROLE, POST_TITLES, postsOf, type Post } from "./posts";

// What a person holds when the admin deactivates them (People > Deactivate), and who can take
// each part. One line a kind: the houses they lead, are the client's contact on, manage, are an
// engineer, an architect or procurement on; each post; and the open work given to them by name
// (tasks and site instructions). Drawings to upload and the plan's tasks follow the house's
// team, so they go with the house. demo-store's deactivatePerson records the hand-over.

export type HoldKind = "head" | "contact" | "manager" | "engineer" | "architect" | "procurement" | "work" | `post:${Post}`;

export type Holding = {
  kind: HoldKind;
  /** "Project Head of 2 houses". */
  label: string;
  /** "Iyer Residence and Sharma Villa · 3 drawings to upload". */
  detail: string;
  /** Who can take it. */
  candidates: Pick<Person, "id" | "name" | "title">[];
  /** The sensible one (the post holder or the person's lead), or null. */
  suggested: PersonId | null;
  projects: ProjectId[];
  post?: Post;
  /** Open tasks they are doing, and tasks waiting on their review. */
  tasks: string[];
  reviews: string[];
  instructions: string[];
  leads: string[];
  planTasks: { projectId: ProjectId; taskId: string }[];
};

export type DeactivateProblem = "not-found" | "inactive" | "self" | "last-admin" | "not-allowed" | "reason" | "taker";

export const DEACTIVATE_PROBLEM_WORDS: Record<DeactivateProblem, string> = {
  "not-found": "This person is not on the list.",
  inactive: "Already deactivated.",
  self: "You cannot deactivate yourself. Ask another admin.",
  "last-admin": "Poetry needs one active admin. Add another admin first.",
  "not-allowed": "Only the admin can deactivate a person.",
  reason: "Write the reason. It is kept in the log.",
  taker: "Choose who takes each part first.",
};

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Why this person cannot be deactivated by `by` (yourself, the last active admin), or null. */
export function deactivateProblem(firm: Pick<Firm, "people" | "person">, personId: PersonId, by: PersonId): DeactivateProblem | null {
  const person = firm.person(personId);
  if (!person || person.role === "client") return "not-found";
  if (!person.active) return "inactive";
  if (personId === by) return "self";
  if (person.role === "admin" && !firm.people.some((p) => p.role === "admin" && p.active && p.id !== personId)) return "last-admin";
  return null;
}

/**
 * Everything a person holds, a line a kind, with who can take it. Empty when they hold nothing.
 * Houses already handed over keep the names they were built with.
 */
export function holdingsOf(firm: Firm, events: FirmEvent[], personId: PersonId): Holding[] {
  const person = firm.person(personId);
  if (!person) return [];
  const others = firm.people.filter((p) => p.active && p.id !== personId && p.role !== "client");
  const ofRole = (role: Person["role"]) => others.filter((p) => p.role === role);
  const holders = (post: Post) => (firm.postHolders[post] ?? []).filter((id) => others.some((p) => p.id === id));
  const houses = firm.projects.filter((p) => p.phase !== "handed-over");
  const names = (ids: ProjectId[]) => listWords(ids.map((id) => firm.project(id)?.name ?? id));
  // The sensible taker: the first of `prefer` who can take it, else the only one who can.
  const suggest = (candidates: Person[], ...prefer: (PersonId | undefined)[]): PersonId | null =>
    prefer.find((id): id is PersonId => !!id && candidates.some((c) => c.id === id)) ?? (candidates.length === 1 ? candidates[0].id : null);
  const out: Holding[] = [];
  const add = (kind: HoldKind, label: string, detail: string, candidates: Person[], suggested: PersonId | null, rest: Partial<Holding> = {}) =>
    out.push({
      kind,
      label,
      detail,
      candidates: candidates.map(({ id, name, title }) => ({ id, name, title })),
      suggested,
      projects: [],
      tasks: [],
      reviews: [],
      instructions: [],
      leads: [],
      planTasks: [],
      ...rest,
    });

  // Posts first: the house lines below default to whoever holds the post.
  // A leaving Project Manager's houses go with the post: the houses that name them take the new name.
  const posts = postsOf(firm, personId);
  const managing = houses.filter((p) => p.team.manager === personId).map((p) => p.id);
  for (const post of posts) {
    const candidates = ofRole(POST_ROLE[post]);
    const stays = POST_MANY[post] ? holders(post)[0] : undefined;
    const managed = post === "projectManager" ? houses.filter((p) => firm.projectManagerOf(p.id) === personId).length : 0;
    add(
      `post:${post}`,
      `${POST_TITLES[post]} post`,
      `${stays ? `${firm.person(stays)?.name ?? stays} also holds it` : "Nobody else holds it"}${managed > 0 ? ` · Project Manager of ${count(managed, "house")}` : ""}`,
      candidates,
      suggest(candidates, stays),
      { post, projects: post === "projectManager" ? managing : [] },
    );
  }

  const toUpload = firm.drawingTasksFor(personId).filter((d) => houses.some((p) => p.id === d.projectId));
  const drawingWords = (ids: ProjectId[]) => {
    const n = toUpload.filter((d) => ids.includes(d.projectId)).length;
    return n > 0 ? ` · ${count(n, "drawing")} to upload` : "";
  };
  const line = (kind: HoldKind, ids: ProjectId[], as: string, candidates: Person[], suggested: PersonId | null, extra = "") => {
    if (ids.length > 0) add(kind, `${as} of ${count(ids.length, "house")}`, `${names(ids)}${extra}`, candidates, suggested, { projects: ids });
  };

  const heads = houses.filter((p) => p.team.head === personId).map((p) => p.id);
  const seniors = ofRole("architect").filter((p) => p.senior);
  line("head", heads, "Project Head", seniors, suggest(seniors, holders("headArchitect")[0], person.lead), drawingWords(heads));

  const contactOn = houses.filter((p) => p.team.poc === personId).map((p) => p.id);
  const leads = firm.prospects.filter((p) => p.advisor === personId && p.status === "active").map((p) => p.id);
  if (contactOn.length > 0 || leads.length > 0) {
    const bd = ofRole("bd");
    const parts = [contactOn.length > 0 ? names(contactOn) : "", leads.length > 0 ? count(leads.length, "open lead") : ""].filter(Boolean);
    add(
      "contact",
      contactOn.length > 0 ? `Client contact of ${count(contactOn.length, "house")}` : count(leads.length, "open lead"),
      parts.join(" · "),
      bd,
      suggest(bd, holders("businessHead")[0], person.lead),
      { projects: contactOn, leads },
    );
  }

  // A house that names them Project Manager though they do not hold the post: a holder takes it.
  if (!posts.includes("projectManager")) {
    const managers = ofRole("site").filter((p) => holders("projectManager").includes(p.id));
    line("manager", managing, "Project Manager", managers, suggest(managers, holders("projectManager")[0]));
  }

  const engineerOn = houses.filter((p) => p.team.engineers.includes(personId)).map((p) => p.id);
  const site = ofRole("site");
  line("engineer", engineerOn, "Project engineer", site, suggest(site, person.lead, holders("projectManager")[0]));

  const architectOn = houses.filter((p) => p.team.architects.includes(personId)).map((p) => p.id);
  const architects = ofRole("architect");
  const theirHeads = [...new Set(architectOn.map((id) => firm.project(id)?.team.head))];
  line(
    "architect",
    architectOn,
    "Architect",
    architects,
    suggest(architects, theirHeads.length === 1 ? theirHeads[0] : undefined, person.lead, holders("headArchitect")[0]),
    drawingWords(architectOn),
  );

  const procurementOn = houses.filter((p) => p.team.procurement.includes(personId)).map((p) => p.id);
  const buyers = ofRole("finance").filter((p) => !holders("accountant").includes(p.id) || holders("procurementLead").includes(p.id));
  line("procurement", procurementOn, "Procurement", buyers, suggest(buyers, holders("procurementLead")[0], person.lead));

  // Open work given to them by name.
  const open = firm.tasks.filter((t) => t.status !== "accepted" && houses.some((p) => p.id === t.projectId));
  const tasks = open.filter((t) => t.person === personId).map((t) => t.id);
  // Every open task they gave, their own included: the taker then reviews it (a task they gave
  // themselves stays the taker's own). The words count only others' tasks as ones to review.
  const reviews = open.filter((t) => t.assignedBy === personId).map((t) => t.id);
  const othersToReview = open.filter((t) => t.assignedBy === personId && t.person !== personId).length;
  const instructions = firm
    .instructions()
    .filter((x) => !x.id.startsWith("hold:") && x.to.includes(personId) && x.state !== "done" && x.state !== "lifted")
    .map((x) => x.id);
  const theirPlan = firm.planTasksFor(personId).filter((t) => t.state !== "done");
  const planTasks = events
    .filter((e): e is Extract<FirmEvent, { kind: "plan.task-assigned" }> => e.kind === "plan.task-assigned" && e.to === personId)
    .filter((e, i, all) => all.findIndex((x) => x.projectId === e.projectId && x.taskId === e.taskId) === i)
    .filter((e) => theirPlan.some((t) => t.projectId === e.projectId && t.templateId === e.taskId))
    .map((e) => ({ projectId: e.projectId, taskId: e.taskId }));
  const parts = [
    tasks.length > 0 ? count(tasks.length, "open task") : "",
    othersToReview > 0 ? count(othersToReview, "task to review", "tasks to review") : "",
    instructions.length > 0 ? count(instructions.length, "site instruction") : "",
    planTasks.length > 0 ? count(planTasks.length, "plan task") : "",
  ].filter(Boolean);
  if (parts.length > 0) {
    const peers = ofRole(person.role);
    const lineHead = person.role === "bd" ? "businessHead" : person.role === "architect" ? "headArchitect" : person.role === "site" ? "projectManager" : person.role === "finance" ? "procurementLead" : "admin";
    add("work", "Open work", parts.join(" · "), peers, suggest(peers, person.lead, holders(lineHead)[0]), { tasks, reviews, instructions, planTasks });
  }
  return out;
}

/** Who takes each part: the admin's pick, else the suggested one. Missing kinds are not in the map. */
export function takersOf(holdings: Holding[], picked: Partial<Record<HoldKind, PersonId>>): Partial<Record<HoldKind, PersonId>> {
  const out: Partial<Record<HoldKind, PersonId>> = {};
  for (const h of holdings) {
    const id = picked[h.kind] ?? h.suggested ?? undefined;
    if (id && h.candidates.some((c) => c.id === id)) out[h.kind] = id;
  }
  return out;
}

/** "Hand over to Lakshmi Narayan and Ravi Kumar." or "" when nothing is held. */
export function handOverWords(firm: Pick<Firm, "person">, holdings: Holding[], takers: Partial<Record<HoldKind, PersonId>>): string {
  const ids = [...new Set(holdings.map((h) => takers[h.kind]).filter((id): id is PersonId => !!id))];
  return ids.length > 0 ? `Hand over to ${listWords(ids.map((id) => firm.person(id)?.name ?? id))}.` : "";
}
