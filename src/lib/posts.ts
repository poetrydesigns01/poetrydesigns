/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { DEFAULT_POSTS, isAccounts, postHolders, type Person, type PersonId, type PostId, type ProjectId } from "./firm-data";
import { roleWordsFor, type PeopleGroup } from "./words";

// The firm's posts and who holds each, as the tab's state has them (the admin sets them on
// People; firm.postHolders), so a screen never writes a person's name itself. A post nobody active
// holds reads as null, and its words fall back to the role ("the Head Architect").

export type Post = PostId;

/** A post's title: "Business Head", "Accountant". */
export const POST_TITLES: Record<Post, string> = {
  businessHead: "Business Head",
  headArchitect: "Head Architect",
  projectManager: "Project Manager",
  procurementLead: "Procurement lead",
  accountant: "Accountant",
  admin: "Admin",
};

/** Whether a post may have more than one holder (only the Project Manager's). */
export const POST_MANY: Record<Post, boolean> = {
  businessHead: false,
  headArchitect: false,
  projectManager: true,
  procurementLead: false,
  accountant: false,
  admin: false,
};

/** The staff role each post's holder must have. */
export const POST_ROLE: Record<Post, Person["role"]> = {
  businessHead: "bd",
  headArchitect: "architect",
  projectManager: "site",
  procurementLead: "finance",
  accountant: "finance",
  admin: "admin",
};

export type PostHolderView = {
  post: Post;
  personId: PersonId;
  name: string;
  first: string;
  phone: string;
  email: string;
};

type PeopleSource = { people: Person[]; postHolders?: Record<Post, PersonId[]> };

function view(post: Post, p: Person | undefined): PostHolderView | null {
  if (!p || !p.active) return null;
  return { post, personId: p.id, name: p.name, first: p.first, phone: p.phone ?? "", email: p.email ?? "" };
}

/** The ids holding a post, as the firm has them (firm.postHolders), else as last derived. */
function holderIds(firm: PeopleSource, post: Post): PersonId[] {
  return firm.postHolders?.[post] ?? postHolders(post) ?? DEFAULT_POSTS[post];
}

/** Every active holder of a post (the Project Manager's may have several). */
export function postHoldersOf(firm: PeopleSource, post: Post): PostHolderView[] {
  return holderIds(firm, post)
    .map((id) => view(post, firm.people.find((p) => p.id === id)))
    .filter((v): v is PostHolderView => v !== null);
}

/** Who holds a post now (the first holder), or null. */
export function postHolder(firm: PeopleSource, post: Post): PostHolderView | null {
  const held = postHoldersOf(firm, post)[0];
  if (held) return held;
  // Older states named no accountant or admin: whoever holds the access or the role.
  if (post === "accountant") return view(post, firm.people.find((p) => p.active && isAccounts(p)));
  if (post === "admin") return view(post, firm.people.find((p) => p.active && p.role === "admin"));
  return null;
}

/** The posts a person holds, in the panel's order. */
export function postsOf(firm: PeopleSource, person: PersonId): Post[] {
  return (Object.keys(POST_TITLES) as Post[]).filter((post) => holderIds(firm, post).includes(person));
}

/** The holder's first name, or the role in words when nobody holds the post: "Vikram", "the Head Architect". */
export function postFirst(firm: PeopleSource, post: Post): string {
  return postHolder(firm, post)?.first ?? roleWordsFor(post);
}

// ---- Sides of finance, People groups and titles ----

/**
 * Which side of finance a person works (step 1, D6 and D7): "accounts" for the accountant (the
 * finance access), "procurement" for the procurement lead and procurement staff. Finance Today
 * splits on it, and the phone tab bar's third place is Money in for accounts and Requests for
 * procurement. Null for anyone outside finance.
 */
export function financeSide(person: Pick<Person, "role" | "access"> | null | undefined): "accounts" | "procurement" | null {
  if (!person || person.role !== "finance") return null;
  return isAccounts(person) ? "accounts" : "procurement";
}

/** The phone tab bar's third place for a finance person (D7): Money in for accounts, Requests for procurement. */
export function financeThirdPlace(person: Pick<Person, "role" | "access"> | null | undefined): "/staff/finance/money" | "/staff/finance/requests" {
  return financeSide(person) === "accounts" ? "/staff/finance/money" : "/staff/finance/requests";
}

/** The group People lists a person under: the accountant under "Accounts", not Procurement. */
export function peopleGroupOf(person: Pick<Person, "role" | "access">): PeopleGroup {
  switch (person.role) {
    case "bd":
      return "Business development";
    case "architect":
      return "Architects";
    case "site":
      return "Site";
    case "finance":
      return isAccounts(person) ? "Accounts" : "Procurement";
    default:
      return "Admin";
  }
}

/** A person's title as People shows it: their own title, with "Accountant" for accounts when none is set. */
export function titleOf(person: Pick<Person, "role" | "access" | "title">): string {
  if (person.title) return person.title;
  if (person.role === "finance" && isAccounts(person)) return POST_TITLES.accountant;
  return "";
}

/**
 * The Project Manager as the client's contact while her house is being built (D10), with the
 * phone to call: the one named on the project (a running project's picker), else the post's
 * first holder. Null before building starts, after handover, or when nobody is there to call.
 */
export function buildingContact(
  firm: PeopleSource & { project: (id: ProjectId) => { phase: string; team: { manager?: PersonId } } | undefined },
  projectId: ProjectId,
): PostHolderView | null {
  const project = firm.project(projectId);
  if (project?.phase !== "building") return null;
  return projectManagerOf(firm, project) ?? postHolder(firm, "projectManager");
}

/** The Project Manager named on a project (team.manager, when that person is active), or null. */
export function projectManagerOf(firm: PeopleSource, project: { team: { manager?: PersonId } } | null | undefined): PostHolderView | null {
  const id = project?.team.manager;
  return id ? view("projectManager", firm.people.find((p) => p.id === id)) : null;
}
