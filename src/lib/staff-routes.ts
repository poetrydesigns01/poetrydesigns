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
