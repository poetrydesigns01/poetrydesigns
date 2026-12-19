/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Person, PersonId, ProjectId, StaffRole } from "./firm-data";
import { isHeadArchitect } from "./firm-data";
import { seedRecords } from "./seed";

// Who sees what (Poetry, 12 Dec): money is for business development, finance and the admin (and
// for now the architects); the Net cost only for business development, finance and the admin;
// the client chat only for the admin, business development, the architects and the house's
// client; the site updates feed (photos and videos) for the site, the architects and the admin.
// The site (the Project Manager and the site engineers) never sees a rupee figure, an
// instalment, a payment, the contract value, a rate or the Net cost. Pure: screens ask through
// the hooks in demo-store.tsx (useSeesMoney, useSeesNetCost, useSeesClientChat).

/**
 * Whether architects still see money (prices, contract value, instalments). Poetry will take it
 * away later (open question 6): set this to false and every architect screen loses it at once.
 * The Net cost is never theirs (canSeeNetCost).
 */
export const ARCHITECTS_SEE_MONEY = true;

/** Who is looking: a role, a person, or a person's id (looked up in `people`, else the tab's records). */
export type Viewer = StaffRole | "client" | Person | PersonId | null | undefined;

/** Something that can find a person by id: the firm (useFirm()), or a list of people. */
type PeopleLookup = { person: (id: PersonId) => Person | undefined } | Person[];

const ROLES = new Set<string>(["bd", "architect", "site", "finance", "admin", "client"]);

function personOf(id: PersonId, people?: PeopleLookup): Person | undefined {
  if (Array.isArray(people)) return people.find((p) => p.id === id);
  if (people) return people.person(id);
  return seedRecords().people.find((p) => p.id === id);
}

/** The viewer's role and, when a person was named, the person. */
function resolve(viewer: Viewer, people?: PeopleLookup): { role: StaffRole | "client" | null; person: Person | null } {
  if (!viewer) return { role: null, person: null };
  if (typeof viewer !== "string") return { role: viewer.role, person: viewer };
  if (ROLES.has(viewer)) return { role: viewer as StaffRole | "client", person: null };
  const person = personOf(viewer, people) ?? null;
  return { role: person?.role ?? null, person };
}

/** Money on a staff screen: business development, finance, the admin, and the architects while ARCHITECTS_SEE_MONEY. Never the site, never a client (her own screens show hers). */
export function canSeeMoney(viewer: Viewer, people?: PeopleLookup): boolean {
  const { role } = resolve(viewer, people);
  return role === "bd" || role === "finance" || role === "admin" || (role === "architect" && ARCHITECTS_SEE_MONEY);
}

/** The Net cost (the contract plus approved changes): business development, finance and the admin only. */
export function canSeeNetCost(viewer: Viewer, people?: PeopleLookup): boolean {
  const { role } = resolve(viewer, people);
  return role === "bd" || role === "finance" || role === "admin";
}

/** A house as the chat rules read it: its team and whether a person is its client. */
type ChatHouse = { team: { head: PersonId; architects: PersonId[] } };

/**
 * The client chat (D9): the admin, business development, the architects (the house's Project
 * Head and team architects, and the Head Architect) and the house's client. Never the site,
 * never finance. Without a house, by role alone. Pass `house` and `isClient` to check one house.
 */
export function seesClientChat(
  viewer: Viewer,
  projectId?: ProjectId,
  firm?: { person: (id: PersonId) => Person | undefined; project: (id: ProjectId) => ChatHouse | undefined; isClientOf: (projectId: ProjectId, person: PersonId) => boolean },
): boolean {
  const { role, person } = resolve(viewer, firm);
  if (role === "admin" || role === "bd") return true;
  if (role === "site" || role === "finance" || !role) return false;
  if (!projectId || !person || !firm) return true;
  if (role === "client") return firm.isClientOf(projectId, person.id);
  const house = firm.project(projectId);
  return !!house && (house.team.head === person.id || house.team.architects.includes(person.id) || isHeadArchitect(person.id));
}

/** The site updates feed (photos and videos with captions, D10): the site people, the architects and the admin. */
export function seesSiteFeed(viewer: Viewer, people?: PeopleLookup): boolean {
  const { role } = resolve(viewer, people);
  return role === "site" || role === "architect" || role === "admin";
}

/**
 * Who may post in the client chat (Poetry, 19 Dec): only the architects and business development
 * talk to the client, and the client herself. The admin reads it; the site and finance never see it.
 */
export function postsInClientChat(role: StaffRole | "client" | null | undefined): boolean {
  return role === "bd" || role === "architect" || role === "client";
}
