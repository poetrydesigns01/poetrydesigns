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

/** The site rail's list places (engineer and Project Manager): instructions and holds, urgent drawings, material requests. */
export const SITE_PLACE_HREF = {
  tasks: "/staff/site/tasks",
  drawings: "/staff/site/drawings",
  requests: "/staff/site/requests",
} as const;

/** The architect rail's list places: the task sheet and "Sent to site", urgent drawings, requests he handles, the design drawing shelf. */
export const ARCHITECT_PLACE_HREF = {
  tasks: "/staff/architect/tasks",
  drawings: "/staff/architect/drawings",
  requests: "/staff/architect/requests",
  designs: "/staff/architect/designs",
} as const;

/** The id of one instruction or hold on a Tasks page: "instruction-in-e40", "instruction-hold:sc-e12" is written "instruction-hold-sc-e12". */
export function instructionAnchor(id: string): string {
  return `instruction-${id.replace(/:/g, "-")}`;
}

/** Money in, the accountant's page. */
export const MONEY_IN_HREF = "/staff/finance/money";

/** The id of one instalment's row on Money in: "pay-iyer-5" (the sign-up is 0). */
export function moneyRowAnchor(projectId: string, n: number): string {
  return `pay-${projectId}-${n}`;
}

/** Money in, at one instalment's row: where an accountant's "Raise the letter" and "Overdue" rows open. */
export function moneyRowHref(projectId: string, n: number): string {
  return `${MONEY_IN_HREF}#${moneyRowAnchor(projectId, n)}`;
}

/** The architect's Tasks page with the "Send instruction to site" form open for a house and stage. */
export function ARCHITECT_SEND_HREF(projectId: string, n: number): string {
  return `${ARCHITECT_PLACE_HREF.tasks}?send=1&project=${encodeURIComponent(projectId)}&stage=${n}`;
}

/** The site Tasks page (the Project Manager's) with the "Send to engineers" form open for a house and stage. */
export function SITE_SEND_HREF(projectId: string, n: number): string {
  return `${SITE_PLACE_HREF.tasks}?send=1&project=${encodeURIComponent(projectId)}&stage=${n}`;
}
