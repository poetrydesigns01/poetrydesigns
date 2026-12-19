/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { StaffRole } from "./firm-data";

// Where each role starts and where its Today is. Since Poetry's 7 Dec changes the first page
// after sign-in is the role's Projects page (the projects a person holds, as pictures) and
// Today is the second page, opened from a project's card. Plain constants with no other
// imports, so the sign-in page and the pages outside the portal can read them cheaply.
// Change an address here and in the shell's places (components/register/staff-shell.tsx).

const STAFF_ROLES: StaffRole[] = ["bd", "architect", "site", "finance", "admin"];

/** A role's own area: every screen of the role lies under it. */
export const STAFF_ROOT: Record<StaffRole, string> = {
  bd: "/staff/bd",
  architect: "/staff/architect",
  site: "/staff/site",
  finance: "/staff/finance",
  admin: "/staff/admin",
};

/** A role's Today: what waits on the person, for the project chosen (or all of them). The area's own address. */
export const TODAY_HREF: Record<StaffRole, string> = STAFF_ROOT;

/** A role's first page: the projects the person holds. Signing in lands here. */
export const HOME_HREF: Record<StaffRole, string> = {
  bd: "/staff/bd/projects",
  architect: "/staff/architect/projects",
  site: "/staff/site/projects",
  finance: "/staff/finance/projects",
  admin: "/staff/admin/projects",
};

/** The client's one page to start from: her own house. */
export const CLIENT_HOME = "/client";

/** What the places are called, in the rail and wherever a page links back to them. */
export const HOME_LABEL = "Projects";
export const TODAY_LABEL = "Today";

function isStaffRole(role: unknown): role is StaffRole {
  return typeof role === "string" && (STAFF_ROLES as string[]).includes(role);
}

/** The first page of whoever signed in: Projects for the staff, her house for the client, the sign-in page for nobody. */
export function homeHref(role: unknown): string {
  if (role === "client") return CLIENT_HOME;
  return isStaffRole(role) ? HOME_HREF[role] : "/";
}

// ---- The site's and the architect's places (Poetry, 12 Dec) ----

/**
 * The site rail's list place (engineer and Project Manager): Tasks, with instructions, holds and
 * the material requests of their stage tasks. Poetry, 19 Dec: My requests and Drawings left the
 * rail; a request lives in its stage's Order material tab (stageRequestHref) and drawings in the
 * stage's and the project's Drawings tabs. next.config.ts sends the old addresses on.
 */
export const SITE_PLACE_HREF = {
  tasks: "/staff/site/tasks",
} as const;

/** The id of one material request on its stage screen's Order material tab: "request-MR-2026-0141". */
export function materialRequestAnchor(no: string): string {
  return `request-${no}`;
}

/** A material request where it lives now (Poetry, 19 Dec): its stage's Order material tab, at the request. */
export function stageRequestHref(r: { no: string; projectId: string; n: number }): string {
  return `/staff/projects/${r.projectId}/stage/${r.n}#${materialRequestAnchor(r.no)}`;
}

/**
 * The architect rail's list place (Poetry, 19 Dec: Projects, Today, Tasks and, for a lead, Team):
 * Tasks holds his tasks, the drawings to do ("#drawings") and the client requests ("#requests").
 * The Drawings, My requests and design shelf pages are gone; next.config.ts sends them to Tasks.
 */
export const ARCHITECT_PLACE_HREF = {
  tasks: "/staff/architect/tasks",
} as const;

/** The sections of the architect's Tasks page, as anchors. */
export const ARCHITECT_TASKS_ANCHOR = { drawings: "drawings", requests: "requests" } as const;

/** The id of one instruction or hold on a Tasks page: "instruction-in-e40", "instruction-hold:sc-e12" is written "instruction-hold-sc-e12". */
export function instructionAnchor(id: string): string {
  return `instruction-${id.replace(/:/g, "-")}`;
}

/**
 * Where one instalment's money is worked (Poetry, 19 Dec: money in and out moved into each
 * project, by stage): stage n's Money tab, or the project's Money tab for the sign-up (n 0).
 * Where an accountant's "Confirm", "Raise the letter" and "Overdue" rows and procurement's
 * green signal open.
 */
export function moneyRowHref(projectId: string, n: number): string {
  return n >= 1 ? `/staff/projects/${projectId}/stage/${n}#money` : `/staff/projects/${projectId}/money#sign-up`;
}

/** One request as procurement and accounts work it: on its stage's Requests tab (the same anchor as the site's). */
export function stageRequestsHref(r: { no: string; projectId: string; n: number }): string {
  return stageRequestHref(r);
}

/** The architect's Tasks page with the "Send instruction to site" form open for a house and stage. */
export function ARCHITECT_SEND_HREF(projectId: string, n: number): string {
  return `${ARCHITECT_PLACE_HREF.tasks}?send=1&project=${encodeURIComponent(projectId)}&stage=${n}`;
}

/** The site Tasks page (the Project Manager's) with the "Send to engineers" form open for a house and stage. */
export function SITE_SEND_HREF(projectId: string, n: number): string {
  return `${SITE_PLACE_HREF.tasks}?send=1&project=${encodeURIComponent(projectId)}&stage=${n}`;
}
