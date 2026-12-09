/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { HEAD_ARCHITECT } from "./drawing-schedule";
import {
  BUSINESS_HEAD,
  PROCUREMENT_LEAD,
  PROJECT_MANAGER,
  isAccounts,
  type Person,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { roleWordsFor, type PeopleGroup } from "./words";

// The firm's posts and who holds each, read from the people as the firm has them (events
// applied), so a screen never writes a demo person's name itself. The heads are still named in
// one place each (firm-data.ts, drawing-schedule.ts); the accountant and the admin are whoever
// holds the access or the role. A post nobody active holds reads as null, and its words fall
// back to the role ("the Head Architect").

export type Post = "businessHead" | "headArchitect" | "projectManager" | "procurementLead" | "accountant" | "admin";

/** A post's title: "Business Head", "Accountant". */
export const POST_TITLES: Record<Post, string> = {
  businessHead: "Business Head",
  headArchitect: "Head Architect",
  projectManager: "Project Manager",
  procurementLead: "Procurement lead",
  accountant: "Accountant",
  admin: "Admin",
};

export type PostHolderView = {
  post: Post;
  personId: PersonId;
  name: string;
  first: string;
  phone: string;
  email: string;
};

type PeopleSource = { people: Person[] };

function view(post: Post, p: Person | undefined): PostHolderView | null {
  if (!p || !p.active) return null;
  return { post, personId: p.id, name: p.name, first: p.first, phone: p.phone ?? "", email: p.email ?? "" };
}

/** Who holds a post now, or null. */
export function postHolder(firm: PeopleSource, post: Post): PostHolderView | null {
  const byId = (id: PersonId) => firm.people.find((p) => p.id === id);
  switch (post) {
    case "businessHead":
      return view(post, byId(BUSINESS_HEAD));
    case "headArchitect":
      return view(post, byId(HEAD_ARCHITECT));
    case "projectManager":
      return view(post, byId(PROJECT_MANAGER));
    case "procurementLead":
      return view(post, byId(PROCUREMENT_LEAD));
    case "accountant":
      return view(post, firm.people.find((p) => p.active && isAccounts(p)));
    case "admin":
      return view(post, firm.people.find((p) => p.active && p.role === "admin"));
  }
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
 * phone to call; null before building starts, after handover, or when nobody holds the post.
 */
export function buildingContact(firm: PeopleSource & { project: (id: ProjectId) => { phase: string } | undefined }, projectId: ProjectId): PostHolderView | null {
  return firm.project(projectId)?.phase === "building" ? postHolder(firm, "projectManager") : null;
}
