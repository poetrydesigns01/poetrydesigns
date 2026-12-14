/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { ACCOUNTS, ID_DOMAIN } from "./demo-accounts";
import type { DemoSession } from "./demo-core";
import type { Firm, InviteView, ProjectView } from "./firm";
import type { CategoryId, PersonId, ProjectId, StaffRole } from "./firm-data";
import { formatShortDate } from "./format";
import { postHolder, type Post } from "./posts";
import { seedRecords } from "./seed";
import { SPEC_FOR_CATEGORY } from "./spec-sheets";

// What the clean start needs beside the firm's registers: who a signed-in client's houses are,
// the invite card's words and links, the new-person roles, and the "Get Poetry ready" checklist.
// Pure: every answer comes from the firm (and the session) handed in.

// ---- A client's houses ----

/**
 * The houses a signed-in client may see, in the firm's order: every opened project she is a
 * client of, decided by who she is and not her name (firm.isClientOf, client-match.ts: her email
 * on it; the sample's own clients also by name on the sample's houses). Empty for staff and for
 * nobody signed in.
 */
export function clientProjects(firm: Firm, session: DemoSession | null, person?: PersonId | null): ProjectView[] {
  if (!session || session.role !== "client" || !person) return [];
  return firm.projects.filter((p) => p.phase !== "draft" && firm.isClientOf(p.id, person));
}

/** The house she is looking at: the chosen one when it is hers, else her first, else null. */
export function chosenHouse(houses: ProjectView[], chosen: ProjectId | null | undefined): ProjectView | null {
  return houses.find((p) => p.id === chosen) ?? houses[0] ?? null;
}

/**
 * A new client's place in her journey: "welcome" until she has signed in more than the first
 * time is not known, so it is "design" while nothing is paid and no construction stage is open,
 * else "building". The client home reads it to choose the design-phase home (S6).
 */
export function clientPhase(project: ProjectView | null): "none" | "design" | "building" | "handed-over" {
  if (!project) return "none";
  if (project.phase === "handed-over") return "handed-over";
  if (project.phase === "building") return "building";
  return "design";
}

/** Whether a project has a payment schedule worth showing: rows, and a figure above nothing. */
export function hasPaymentSchedule(project: ProjectView | null | undefined): boolean {
  return !!project && project.milestones.length > 0 && project.contractValue > 0;
}

/**
 * The days before a running project joined the portal: a stage done, or an instalment paid,
 * before `portalFrom` shows as "Before the portal" on the client's side.
 */
export function beforePortal(project: Pick<ProjectView, "portalFrom"> | null | undefined, day: string | null | undefined): boolean {
  return !!project?.portalFrom && !!day && day.slice(0, 10) < project.portalFrom;
}

export const BEFORE_PORTAL_WORDS = "Before the portal";

// ---- The invite card ----

/** "Signed in 4 Dec", or "Not signed in", for an invite or a person. */
export function inviteStatusWords(signedInAt: string | null | undefined): string {
  return signedInAt ? `Signed in ${formatShortDate(signedInAt)}` : "Not signed in";
}

/** The invite link as a full address, for sharing: the site's origin and /invite/<token>. */
export function inviteUrl(invite: Pick<InviteView, "link">, origin: string): string {
  return `${origin.replace(/\/$/, "")}${invite.link}`;
}

/** The message that goes with an invite link, in plain words. */
export function inviteMessage(invite: Pick<InviteView, "first" | "signInId" | "projectName" | "role">, url: string): string {
  const what = invite.role === "client" ? `your home${invite.projectName ? `, ${invite.projectName},` : ""} on Poetry Designs` : "Poetry Designs' portal";
  return `Hello ${invite.first}, ${what} is ready. Open ${url} to set your password. You sign in as ${invite.signInId}.`;
}

/** The short reminder "Remind on WhatsApp" sends a client who has not signed in, with her invite link. */
export function reminderMessage(invite: Pick<InviteView, "first" | "signInId" | "projectName">, url: string): string {
  const home = invite.projectName ? `${invite.projectName} is` : "your home is";
  return `Hello ${invite.first}, a reminder from Poetry Designs: ${home} waiting for you on our portal. Open ${url} to set your password. You sign in as ${invite.signInId}.`;
}

/**
 * A WhatsApp share link (wa.me) with the message. wa.me takes the number in international form
 * with no leading zeros, so a trunk 0 or an international 00 ("098450 11111", "0091 98450 11111")
 * is dropped, and India's 91 goes in front of a 10-digit number.
 */
export function whatsAppLink(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** A mailto: link with the subject and message. */
export function mailtoLink(email: string, subject: string, message: string): string {
  return `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}

/**
 * A sign-in ID for a new person: "firstname.lastname" in lower case, letters only, with a
 * number added when the sample's accounts or an invite already use it. "@poetrydesigns.in" may
 * be typed after it.
 */
export function signInIdFor(name: string, taken: Iterable<string>): string {
  const parts = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const base = (parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : (parts[0] ?? "client")).slice(0, 40);
  const used = new Set([...ACCOUNTS.map((a) => a.id), ...taken]);
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}${i}`;
  return id;
}

export { ID_DOMAIN };

// ---- New people ----

/** The roles "Add person" offers, in its order. */
export type NewPersonRole = "bd" | "architect" | "project-manager" | "site-engineer" | "procurement" | "accounts" | "admin";

export const NEW_PERSON_ROLES: { id: NewPersonRole; label: string }[] = [
  { id: "bd", label: "Business development" },
  { id: "architect", label: "Architect" },
  { id: "project-manager", label: "Project Manager" },
  { id: "site-engineer", label: "Project engineer" },
  { id: "procurement", label: "Procurement" },
  { id: "accounts", label: "Accounts" },
  { id: "admin", label: "Admin" },
];

/** A new person's staff role, team and title from the role picked. */
export function staffRoleOf(role: NewPersonRole, senior: boolean): { role: StaffRole; team: string; title: string; access: "finance"[] } {
  switch (role) {
    case "bd":
      return { role: "bd", team: "Business development", title: senior ? "Business development, senior" : "Business executive", access: [] };
    case "architect":
      return { role: "architect", team: "Studio", title: senior ? "Senior architect" : "Junior architect", access: [] };
    case "project-manager":
      return { role: "site", team: "Site", title: "Project Manager", access: [] };
    case "site-engineer":
      return { role: "site", team: "Site", title: "Project engineer", access: [] };
    case "procurement":
      return { role: "finance", team: "Procurement", title: senior ? "Procurement, senior" : "Procurement executive", access: [] };
    case "accounts":
      return { role: "finance", team: "Accounts", title: "Accountant", access: ["finance"] };
    case "admin":
      return { role: "admin", team: "Admin", title: "Admin", access: [] };
  }
}

/** The team a new project's onboarding starts with: the posts (S4). BD's contact is whoever fills the draft. */
export function defaultTeam(firm: Firm, contact?: PersonId | null): { poc: PersonId; head: PersonId; engineers: PersonId[]; procurement: PersonId[] } {
  const holder = (post: Post) => postHolder(firm, post)?.personId ?? "";
  return {
    poc: contact || holder("businessHead"),
    head: holder("headArchitect"),
    engineers: [],
    procurement: holder("procurementLead") ? [holder("procurementLead")] : [],
  };
}

// ---- "Get Poetry ready" ----

export type ReadinessKey =
  | "people"
  | "types"
  | "specs"
  | "rack"
  | "materials"
  | "vendors"
  | "fees"
  | "running"
  | "client";

export type ReadinessLine = {
  key: ReadinessKey;
  title: string;
  done: boolean;
  /** "9 people", "3 to enter", ... */
  count: string;
  /** The one button. */
  action: { label: string; href: string };
};

export type Readiness = {
  lines: ReadinessLine[];
  /** Lines done, of all. */
  done: number;
  total: number;
  /**
   * Show the checklist: until every line is done, while no project was already running before
   * setup (the sample's are). Bringing in the running projects and the first new client are
   * lines of it, so the projects they make do not hide it early.
   */
  show: boolean;
  /** Projects live in the portal (invited, in design or building), the ones brought in included. */
  live: number;
  /** Where Setup opens: the first unfinished line's place, else null. */
  firstOpen: ReadinessLine | null;
};

/** Setup's tab for each checklist line (Setup opens on the first unfinished one). */
export const SETUP_HREF = {
  people: "/staff/admin/people",
  types: "/staff/admin/setup?tab=types",
  specs: "/staff/admin/setup?tab=specs",
  rack: "/staff/admin/setup?tab=rack-rates",
  materials: "/staff/admin/setup?tab=stage-materials",
  vendors: "/staff/admin/setup?tab=vendors",
  fees: "/staff/admin/setup?tab=fees",
  running: "/staff/admin/projects?add=running",
  client: "/staff/bd/onboard",
} as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The "Get Poetry ready" checklist (S8), each line done or not with its count. A line is done
 * once the firm holds what it asks for, or the admin looked it over in this tab (marked it done
 * with markSetupChecked, or edited it: firm.setupChecked). The starting settings are values to
 * check, so the setting lines wait for that look.
 */
export function readiness(firm: Firm): Readiness {
  const checked = new Set(firm.setupChecked);
  const confirmed: Partial<Record<ReadinessKey, boolean>> = Object.fromEntries([...checked].map((k) => [k, true]));
  const staff = firm.people.filter((p) => p.role !== "client" && p.active);
  const postsHeld = (["businessHead", "headArchitect", "projectManager", "procurementLead", "accountant", "admin"] as Post[]).filter(
    (post) => !!postHolder(firm, post),
  ).length;
  const rackMissing = firm.rackRates.filter((r) => r.empty).length;
  const vendors = firm.vendors.filter((v) => !v.deleted).length;
  const running = firm.projects.filter((p) => p.phase === "building" || p.phase === "in-design" || p.phase === "invited").length;
  const opened = firm.drafts.filter((d) => d.opened).length;
  const fee = firm.feeRule;
  const lines: ReadinessLine[] = [
    {
      key: "people",
      title: "People and posts",
      done: confirmed.people ?? (postsHeld === 6 && staff.length > 0),
      count: `${plural(staff.length, "person", "people")} · ${postsHeld} of 6 posts`,
      action: { label: "Open People", href: SETUP_HREF.people },
    },
    {
      key: "types",
      title: "Project types",
      done: confirmed.types ?? false,
      count: plural(firm.templates.length, "type"),
      action: { label: "Check project types", href: SETUP_HREF.types },
    },
    {
      key: "specs",
      title: "Spec sheets and rates",
      done: confirmed.specs ?? false,
      count: plural(firm.specs.length, "spec sheet"),
      action: { label: "Check spec sheets", href: SETUP_HREF.specs },
    },
    {
      key: "rack",
      title: "Rack rates",
      done: confirmed.rack ?? rackMissing === 0,
      count: rackMissing === 0 ? "All entered" : `${rackMissing} to enter`,
      action: { label: "Enter rack rates", href: SETUP_HREF.rack },
    },
    {
      key: "materials",
      title: "Stage materials",
      done: confirmed.materials ?? false,
      count: "10 stages",
      action: { label: "Check stage materials", href: SETUP_HREF.materials },
    },
    {
      key: "vendors",
      title: "Vendors and catalogue",
      done: confirmed.vendors ?? vendors > 0,
      count: `${plural(vendors, "vendor")} · ${plural(firm.catalogue.length, "material")}`,
      action: { label: vendors > 0 ? "Open vendors" : "Add a vendor", href: SETUP_HREF.vendors },
    },
    {
      key: "fees",
      title: "Hourly fee",
      done: confirmed.fees ?? !!fee.setAt,
      count: fee.ratePerHour > 0 ? `₹${fee.ratePerHour.toLocaleString("en-IN")} an hour` : "Not set",
      action: { label: "Check the fee", href: SETUP_HREF.fees },
    },
    {
      key: "running",
      title: "Bring in running projects",
      done: confirmed.running ?? firm.projects.some((p) => !!p.portalFrom),
      count: plural(firm.projects.filter((p) => !!p.portalFrom).length, "project"),
      action: { label: "Add a running project", href: SETUP_HREF.running },
    },
    {
      key: "client",
      title: "First new client",
      done: confirmed.client ?? opened > 0,
      count: opened > 0 ? plural(opened, "workspace") : plural(firm.drafts.length, "draft"),
      action: { label: "New client", href: SETUP_HREF.client },
    },
  ];
  const done = lines.filter((l) => l.done).length;
  const firstOpen = lines.find((l) => !l.done) ?? null;
  // A project live before setup: neither brought in here (portalFrom) nor opened from a draft.
  const runningBefore = firm.projects.some((p) => p.phase !== "draft" && !p.portalFrom && !firm.draftOfProject(p.id)?.opened);
  return { lines, done, total: lines.length, show: done < lines.length && !runningBefore, live: running, firstOpen };
}

// ---- Setup by project type ----

/** The project types Setup shows, in its order (the templates). */
export function projectTypes(firm: Firm): { id: CategoryId; name: string }[] {
  return firm.templates.map((t) => ({ id: t.id, name: t.name }));
}

/** One project type as Setup shows it (S9): its stages and instalments, drawing list, stage materials and spec. */
export type ProjectTypeView = {
  id: CategoryId;
  name: string;
  /** The sign-up and instalments 1 to 10: name, what it covers, percent. */
  instalments: { n: number; name: string; covers: string; percent: number }[];
  /** The drawing list (Setup > Drawings edits it). */
  drawings: ReturnType<Firm["drawingTemplate"]>["items"];
  /** Stage 1 to 10's material lists as new projects get them. */
  materials: { n: number; lines: ReturnType<Firm["stageMaterialsFor"]> }[];
  /** The spec sheet a new project of this type starts on. */
  spec: ReturnType<Firm["spec"]>;
  /** Said once on the card: a change reaches projects opened afterwards. */
  note: string;
};

export function projectTypeView(firm: Firm, id: CategoryId): ProjectTypeView {
  const template = firm.templates.find((t) => t.id === id) ?? firm.templates[0];
  return {
    id: template.id,
    name: template.name,
    instalments: [
      { n: 0, name: "Sign-up", covers: "Advance on signing the agreement, so design work can begin.", percent: 5 },
      ...template.milestones.map((m) => ({ n: m.n, name: m.name, covers: m.covers, percent: m.percent })),
    ],
    drawings: firm.drawingTemplate(template.id).items,
    materials: Array.from({ length: 10 }, (_, i) => ({ n: i + 1, lines: firm.stageMaterialsFor(template.id, i + 1) })),
    spec: firm.spec(SPEC_FOR_CATEGORY[template.id]),
    note: "Changes apply to new projects only. Projects already open keep what they started with.",
  };
}

/** Whether a dataset is the sample: Setup's "Sample data" line reads it. */
export function isSample(firm: Pick<Firm, "dataset">): boolean {
  return firm.dataset === "sample";
}

/** The sample's request numbers, for prerendering the request pages only (never to gate a page). */
export function sampleRequestNumbers(): string[] {
  return seedRecords().requestNumbers;
}
