/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  credits as iyerCredits,
  milestones as iyerMilestones,
  project as iyerProject,
  tasks as ananyaTasks,
  type ChangeStatus,
  type DesignStatus,
  type Milestone,
  type Task,
} from "./demo-data";
import type { StoreyGroup } from "./projection";
import type { DeskEventBody } from "./bd-data";
import type { DraftSpecChange, PricingEventBody } from "./pricing-data";
import type { DrawingEventBody } from "./drawing-data";
import type { SiteEventBody } from "./site-data";
import type { InstructionEventBody, SiteChangeEventBody } from "./change-data";
import type { CloseOutEventBody } from "./close-out";
import type { SpecId } from "./spec-sheets";
import { projectCode, type PlanSeed } from "./workflow-plan";
import { milestoneStage, WORKFLOW_TEMPLATE } from "./workflow-template";

// Fictional data for the whole firm: six projects, fifteen people, their requests,
// orders, bills, tasks and records. Every person, address, GSTIN, phone and amount is
// made up. Iyer Residence is built from demo-data.ts so Meera's figures are the same
// on every screen. Nothing here reads a clock.

// ---- People ----

/**
 * A person's id: the sample's names ("meera", "rohan") or a generated one for anyone added in
 * the tab ("new-…", nextId). Any string; look it up with firm.person(id).
 */
export type PersonId = string;

export type StaffRole = "bd" | "architect" | "site" | "finance" | "admin";

export type Person = {
  id: PersonId;
  name: string;
  first: string;
  role: "client" | StaffRole;
  /** Shown under the name. */
  title: string;
  /** The admin sets it. */
  senior: boolean;
  /** The senior they work under. */
  lead?: PersonId;
  phone: string;
  email: string;
  /** "Procurement", "Studio", ... */
  teams: string[];
  /** Delegated access. */
  access: "finance"[];
  active: boolean;
};

export const people: Person[] = [
  {
    id: "meera",
    name: "Meera Iyer",
    first: "Meera",
    role: "client",
    title: "Homeowner",
    senior: false,
    phone: "+91 98450 02211",
    email: "meera.iyer@example.com",
    teams: [],
    access: [],
    active: true,
  },
  {
    id: "arjun",
    name: "Arjun Iyer",
    first: "Arjun",
    role: "client",
    title: "Co-owner",
    senior: false,
    phone: "+91 98450 02212",
    email: "arjun.iyer@example.com",
    teams: [],
    access: [],
    active: true,
  },
  {
    id: "rohan",
    name: "Rohan Menon",
    first: "Rohan",
    role: "bd",
    title: "Business Head",
    senior: true,
    phone: "+91 98450 01100",
    email: "rohan@poetry.example.com",
    teams: ["Business development"],
    access: [],
    active: true,
  },
  {
    id: "kavya",
    name: "Kavya Reddy",
    first: "Kavya",
    role: "bd",
    title: "Business executive",
    senior: false,
    lead: "rohan",
    phone: "+91 98450 01122",
    email: "kavya@poetry.example.com",
    teams: ["Business development"],
    access: [],
    active: true,
  },
  {
    id: "vikram",
    name: "Vikram Desai",
    first: "Vikram",
    role: "architect",
    title: "Senior architect",
    senior: true,
    phone: "+91 98450 03344",
    email: "vikram@poetry.example.com",
    teams: ["Studio"],
    access: [],
    active: true,
  },
  {
    id: "lakshmi",
    name: "Lakshmi Narayan",
    first: "Lakshmi",
    role: "architect",
    title: "Senior architect",
    senior: true,
    phone: "+91 98450 03355",
    email: "lakshmi@poetry.example.com",
    teams: ["Studio"],
    access: [],
    active: true,
  },
  {
    id: "ananya",
    name: "Ananya Rao",
    first: "Ananya",
    role: "architect",
    title: "Junior architect",
    senior: false,
    lead: "vikram",
    phone: "+91 98450 03366",
    email: "ananya@poetry.example.com",
    teams: ["Studio"],
    access: [],
    active: true,
  },
  {
    id: "karan",
    name: "Karan Joshi",
    first: "Karan",
    role: "architect",
    title: "Junior architect",
    senior: false,
    lead: "vikram",
    phone: "+91 98450 03377",
    email: "karan@poetry.example.com",
    teams: ["Studio"],
    access: [],
    active: true,
  },
  {
    id: "suresh",
    name: "Suresh Gowda",
    first: "Suresh",
    role: "site",
    title: "Project Manager",
    senior: true,
    phone: "+91 98450 04411",
    email: "suresh@poetry.example.com",
    teams: ["Site"],
    access: [],
    active: true,
  },
  {
    id: "manjunath",
    name: "Manjunath K",
    first: "Manjunath",
    role: "site",
    title: "Project Manager",
    senior: true,
    phone: "+91 98450 04422",
    email: "manjunath@poetry.example.com",
    teams: ["Site"],
    access: [],
    active: true,
  },
  {
    id: "ravi",
    name: "Ravi Kumar",
    first: "Ravi",
    role: "site",
    title: "Site engineer",
    senior: false,
    lead: "manjunath",
    phone: "+91 98450 04433",
    email: "ravi@poetry.example.com",
    teams: ["Site"],
    access: [],
    active: true,
  },
  {
    id: "harish",
    name: "Harish Naik",
    first: "Harish",
    role: "site",
    title: "Site engineer",
    senior: false,
    lead: "suresh",
    phone: "+91 98450 04444",
    email: "harish@poetry.example.com",
    teams: ["Site"],
    access: [],
    active: true,
  },
  {
    id: "prakash",
    name: "Prakash Hegde",
    first: "Prakash",
    role: "finance",
    title: "Procurement lead",
    senior: true,
    phone: "+91 98450 05511",
    email: "prakash@poetry.example.com",
    teams: ["Procurement"],
    access: [],
    active: true,
  },
  {
    id: "imran",
    name: "Imran Pasha",
    first: "Imran",
    role: "finance",
    title: "Procurement executive",
    senior: false,
    lead: "prakash",
    phone: "+91 98450 05522",
    email: "imran@poetry.example.com",
    teams: ["Procurement"],
    access: [],
    active: true,
  },
  {
    id: "divya",
    name: "Divya Shenoy",
    first: "Divya",
    role: "finance",
    title: "Accountant",
    senior: false,
    lead: "prakash",
    phone: "+91 98450 05533",
    email: "divya@poetry.example.com",
    teams: ["Accounts", "Procurement"],
    access: ["finance"],
    active: true,
  },
  {
    id: "shalini",
    name: "Shalini Murthy",
    first: "Shalini",
    role: "admin",
    title: "Operations head",
    senior: true,
    phone: "+91 98450 06611",
    email: "shalini@poetry.example.com",
    teams: ["Admin"],
    access: [],
    active: true,
  },
];

// ---- Posts: who holds the firm's six posts ----

/**
 * The firm's posts. The admin sets who holds each on People (the "posts.set" event); the firm
 * reads them from the tab's state as it derives (lib/firm.ts), and these helpers answer from
 * what it read. The Business Head approves a rate below the spec sheet and revised pricing; the
 * Head Architect answers engineers' flags on drawings; a Project Manager (there may be more than
 * one) runs his own sites (each house names one: projectManagerOf in drawings.ts); the
 * procurement lead heads the buying. Never name a holder in code.
 */
export type PostId = "businessHead" | "headArchitect" | "projectManager" | "procurementLead" | "accountant" | "admin";

export const POST_IDS: PostId[] = ["businessHead", "headArchitect", "projectManager", "procurementLead", "accountant", "admin"];

/** Who holds each post when the tab starts: today's holders in the sample and on empty data alike. */
export const DEFAULT_POSTS: Record<PostId, PersonId[]> = {
  businessHead: ["rohan"],
  headArchitect: ["vikram"],
  projectManager: ["suresh", "manjunath"],
  procurementLead: ["prakash"],
  accountant: ["divya"],
  admin: ["shalini"],
};

let livePosts: Record<PostId, PersonId[]> = DEFAULT_POSTS;

/** For lib/firm.ts only: the posts as the state it derives has them. */
export function setLivePosts(posts: Record<PostId, PersonId[]>): void {
  livePosts = posts;
}

/** The holders of a post as the firm last derived them (the first is the one named in words). */
export function postHolders(post: PostId): PersonId[] {
  return livePosts[post] ?? [];
}

/** The first holder of a post, or null when nobody holds it. */
export function postHolderId(post: PostId): PersonId | null {
  return postHolders(post)[0] ?? null;
}

const holds = (post: PostId, person: PersonId | Pick<Person, "id"> | null | undefined): boolean => {
  const id = typeof person === "string" ? person : person?.id;
  return !!id && postHolders(post).includes(id);
};

/** True for the Business Head (by id or person). */
export function isBusinessHead(person: PersonId | Pick<Person, "id"> | null | undefined): boolean {
  return holds("businessHead", person);
}

/** A senior architect (Vikram Desai, Lakshmi Narayan): an architect the admin marked senior. */
function isSeniorArchitect(person: Pick<Person, "role" | "senior"> | null | undefined): boolean {
  return !!person && person.role === "architect" && person.senior;
}

/** Who sees architect scores: senior architects and the admin, nobody else. */
export function seesArchitectScores(person: Pick<Person, "role" | "senior"> | null | undefined): boolean {
  return isSeniorArchitect(person) || person?.role === "admin";
}

/**
 * A Project Manager: runs his own sites, with the site engineers under him (managesSite). A site
 * engineer acts on the sites he is on (the project's team). The post may have more than one holder.
 */
export function isProjectManager(person: PersonId | Pick<Person, "id"> | null | undefined): boolean {
  return holds("projectManager", person);
}

/** A site engineer: on the site team, and not the Project Manager. */
export function isSiteEngineer(person: Pick<Person, "id" | "role"> | null | undefined): boolean {
  return !!person && person.role === "site" && !isProjectManager(person.id);
}

/** A site person's level (Poetry, 19 Dec): "manager" for a Project Manager, "engineer" for a site engineer, null off the site. */
export function siteRank(person: Pick<Person, "id" | "role"> | null | undefined): "manager" | "engineer" | null {
  if (!person || person.role !== "site") return null;
  return isProjectManager(person.id) ? "manager" : "engineer";
}

/**
 * Whether a Project Manager runs this house (Poetry, 19 Dec: each Project Manager runs his own
 * houses): he is its named manager, or on its engineers; or the house names no Project Manager
 * (no manager, none on its engineers) and he holds the post, the older rule. `active` says
 * whether a person still works here (a deactivated manager names nobody).
 */
export function managesSite(
  personId: PersonId,
  project: { team: { engineers: PersonId[]; manager?: PersonId } } | null | undefined,
  active: (id: PersonId) => boolean = () => true,
): boolean {
  if (!project || !personId || !isProjectManager(personId)) return false;
  const { manager, engineers } = project.team;
  if (manager === personId || engineers.includes(personId)) return true;
  const named = (!!manager && active(manager) && isProjectManager(manager)) || engineers.some((id) => active(id) && isProjectManager(id));
  return !named;
}

/** Who sees site delay scores: the Project Manager and the admin, nobody else. A site engineer sees due dates and days late only. */
export function seesSiteScores(person: Pick<Person, "id" | "role"> | null | undefined): boolean {
  return !!person && (person.role === "admin" || (person.role === "site" && isProjectManager(person.id)));
}

/**
 * Whether a person may act on a site (complete a stage, order material, post the week's photos):
 * a Project Manager on the houses he runs (managesSite), a site engineer on the sites whose team he is on.
 */
export function mayActOnSite(
  project: { team: { engineers: PersonId[]; manager?: PersonId } } | null | undefined,
  person: Pick<Person, "id" | "role" | "active"> | null | undefined,
  active?: (id: PersonId) => boolean,
): boolean {
  if (!project || !person || !person.active || person.role !== "site") return false;
  if (isProjectManager(person.id)) return managesSite(person.id, project, active);
  return project.team.engineers.includes(person.id);
}

/** True for the procurement lead (by id or person): heads the buying, sees every project and hands projects down to the procurement staff. */
export function isProcurementLead(person: PersonId | Pick<Person, "id"> | null | undefined): boolean {
  return holds("procurementLead", person);
}

/** True for the Head Architect (by id or person): answers engineers' flags and sees every project's drawings. */
export function isHeadArchitect(person: PersonId | Pick<Person, "id"> | null | undefined): boolean {
  return holds("headArchitect", person);
}

/** Accounts: someone in finance with the finance access (the accountant). Accounts cover every project. */
export function isAccounts(person: Pick<Person, "role" | "access"> | null | undefined): boolean {
  return !!person && person.role === "finance" && person.access.includes("finance");
}

/** Procurement staff: in finance, under the procurement lead, and not accounts. They see the projects given to them. */
export function isProcurementStaff(person: Pick<Person, "id" | "role" | "access"> | null | undefined): boolean {
  return !!person && person.role === "finance" && !isProcurementLead(person.id) && !isAccounts(person);
}

/**
 * The site role in words: the role is the Project Manager's; the people under him are site
 * engineers. Poetry, 12 Dec, had called them "Project engineers"; on 19 Dec they became "Site
 * engineers" again, with the Project Manager the one level above them (EARLIER_ROLE_WORDS in
 * firm.ts still reads both older words).
 */
export const SITE_ROLE_WORDS = {
  /** The role, as a screen names it: "Project Manager". */
  role: "Project Manager",
  /** The team in a list of teams. */
  team: "Site team",
  /** One of the people under the Project Manager. */
  engineer: "Site engineer",
  engineers: "Site engineers",
} as const;

/** A staff role in words, for a heading or a list of teams. */
export const STAFF_ROLE_WORDS: Record<StaffRole, string> = {
  bd: "Business development",
  architect: "Architects",
  site: SITE_ROLE_WORDS.role,
  finance: "Procurement and accounts",
  admin: "Admin",
};

// ---- Category templates (sample, to be confirmed by Poetry) ----

export type CategoryId = "city-villa" | "farmhouse" | "eco" | "cement-blocks";

export type TemplateMilestone = { n: number; name: string; covers: string; percent: number };

export type Template = {
  id: CategoryId;
  name: string;
  ratePerSqFt: number;
  signUpPercent: 5;
  /** n 1 to 10; the percents total 95. */
  milestones: TemplateMilestone[];
  partB: { id: string; name: string; formula: string; perimeterRate?: number; fixed?: number }[];
  /** Set when the template borrows another's split. */
  note?: string;
  /**
   * Advisory hours a new project of this type starts with, before and during construction, when
   * Setup gives them. The suggested team (onboard-suggest.ts) reads them; none set today.
   */
  hours?: { before: number; during: number };
};

// The compound wall's and the sump's figures are Poetry's rack rates (Setup > Rack rates):
// firm.templates reads them from there. These are the figures the portal starts with.
const PART_B: Template["partB"] = [
  {
    id: "compound",
    name: "Compound wall, gate and setback works",
    formula: "perimeter × ₹2,000 + ₹3,00,000",
    perimeterRate: 2000,
    fixed: 300000,
  },
  { id: "sump", name: "Underground sump", formula: "₹1,50,000", fixed: 150000 },
  { id: "pool", name: "Swimming pool", formula: "Priced for each project" },
  { id: "landscape", name: "Landscape", formula: "Priced for each project" },
];

// Every category follows Poetry's one workflow (workflow-template.ts): ten construction
// milestones, each opened by its instalment, at the agreed split.
const workflowMilestones: TemplateMilestone[] = WORKFLOW_TEMPLATE.instalments
  .filter((i) => i.n > 0)
  .map((i) => {
    const stage = milestoneStage(i.n);
    return {
      n: i.n,
      name: stage?.short ?? `Stage ${i.n}`,
      covers: (stage?.tasks ?? [])
        .filter((t) => t.track === "engineering")
        .map((t) => t.name)
        .join(", "),
      percent: i.percent,
    };
  });
const cityVillaMilestones = workflowMilestones;
const farmhouseMilestones = workflowMilestones;

export const templates: Template[] = [
  { id: "city-villa", name: "City villa", ratePerSqFt: 2600, signUpPercent: 5, milestones: cityVillaMilestones, partB: PART_B },
  { id: "farmhouse", name: "Farmhouse", ratePerSqFt: 2400, signUpPercent: 5, milestones: farmhouseMilestones, partB: PART_B },
  {
    id: "eco",
    name: "Eco-friendly home",
    ratePerSqFt: 2800,
    signUpPercent: 5,
    milestones: cityVillaMilestones,
    partB: PART_B,
  },
  {
    id: "cement-blocks",
    name: "Cement block home",
    ratePerSqFt: 2200,
    signUpPercent: 5,
    milestones: cityVillaMilestones,
    partB: PART_B,
  },
];

export function templateOf(id: CategoryId): Template {
  return templates.find((template) => template.id === id) ?? templates[0];
}

// ---- Material catalogue ----

export type CatalogueUnit = "bags" | "kg" | "cu ft" | "nos" | "sq ft" | "lengths";
export type CatalogueItem = { id: string; name: string; unit: CatalogueUnit; subs: string[]; usual?: string };

export const firmCatalogue: CatalogueItem[] = [
  { id: "cement", name: "Cement", unit: "bags", subs: ["OPC 43 grade", "OPC 53 grade", "PPC"], usual: "OPC 53 grade" },
  {
    id: "steel",
    name: "Steel (TMT bars)",
    unit: "kg",
    subs: ["8 mm", "10 mm", "12 mm", "16 mm", "20 mm"],
    usual: "12 mm",
  },
  {
    id: "sand",
    name: "Sand",
    unit: "cu ft",
    subs: ["M-sand for concrete", "P-sand for plastering"],
    usual: "M-sand for concrete",
  },
  { id: "aggregate", name: "Aggregate", unit: "cu ft", subs: ["12 mm", "20 mm", "40 mm"], usual: "20 mm" },
  { id: "blocks", name: "Solid blocks", unit: "nos", subs: ["4 inch", "6 inch", "8 inch"], usual: "6 inch" },
  { id: "wire", name: "Binding wire", unit: "kg", subs: ["18 gauge"], usual: "18 gauge" },
  {
    id: "tiles",
    name: "Tiles",
    unit: "sq ft",
    subs: ["Vitrified 600 × 600 mm", "Vitrified 800 × 800 mm", "Anti-skid 300 × 300 mm"],
    usual: "Vitrified 600 × 600 mm",
  },
  { id: "conduit", name: "PVC conduit", unit: "lengths", subs: ["20 mm", "25 mm"], usual: "25 mm" },
  // Tools and sundries (Poetry, 19 Dec): the Add-ons every stage offers by default.
  { id: "chisel", name: "Chisel", unit: "nos", subs: ["Standard"], usual: "Standard" },
  { id: "mug", name: "Mug", unit: "nos", subs: ["Standard"], usual: "Standard" },
  { id: "tub", name: "Tub", unit: "nos", subs: ["Standard"], usual: "Standard" },
  { id: "micro-cement", name: "Micro cement", unit: "kg", subs: ["Standard"], usual: "Standard" },
];

/** The catalogue's groups as Setup and the order picker show them: Tools and sundries apart from the building materials. */
export const TOOLS_AND_SUNDRIES = ["chisel", "mug", "tub", "micro-cement"] as const;

/** A catalogue item's group: "Tools and sundries", or "Building materials". */
export function catalogueGroupOf(itemId: string): "Tools and sundries" | "Building materials" {
  return (TOOLS_AND_SUNDRIES as readonly string[]).includes(itemId) ? "Tools and sundries" : "Building materials";
}

/** How much one glyph in a material stack stands for, by unit. */
export const GLYPH_SCALE: Record<CatalogueUnit, { per: number; glyph: string }> = {
  bags: { per: 10, glyph: "bags" },
  kg: { per: 100, glyph: "bar bundle" },
  "cu ft": { per: 100, glyph: "heap" },
  nos: { per: 500, glyph: "pallet" },
  "sq ft": { per: 200, glyph: "tile crate" },
  lengths: { per: 20, glyph: "bundle" },
};

// ---- Vendors (GSTIN, phone and area are sample) ----

export type Vendor = {
  id: string;
  name: string;
  gstin: string;
  phone: string;
  area: string;
  /**
   * The areas the vendor delivers to (Poetry, 19 Dec: procurement picks the vendor for the site's
   * area). A vendor whose `areas` include a project's place is "Near this site" on the PO form.
   * Older records without it read as `[area]` (firm.ts).
   */
  areas: string[];
  /** Last rates, before GST. A linked PO moves the rate for its material and size. */
  rates: { material: string; sub: string; rate: number; unit: string; on: string }[];
  /** Set once the admin deletes the vendor: kept as a struck line, never offered again. */
  deleted?: { at: string; by: PersonId; reason: string };
};

/**
 * Stages paid in full in the sample whose green signal is not yet given (Poetry, 19 Dec): the one
 * example of a stage waiting on procurement. Every other stage paid by the sample's receipts
 * counts as signalled the day it was paid (firm.clearedOn), so every stage open before stays open.
 */
export const SEED_AWAITING_SIGNAL: { projectId: ProjectId; n: number }[] = [{ projectId: "bhat", n: 5 }];

export const vendors: Vendor[] = [
  {
    id: "v01",
    name: "Sri Lakshmi Steels",
    gstin: "29AAKFS1234L1Z5",
    phone: "+91 98860 11001",
    area: "Yelahanka",
    areas: ["Yelahanka", "Jayanagar", "Chikkaballapur"],
    rates: [
      { material: "steel", sub: "12 mm", rate: 68, unit: "kg", on: "2026-11-05" },
      { material: "wire", sub: "18 gauge", rate: 85, unit: "kg", on: "2026-11-05" },
    ],
  },
  {
    id: "v02",
    name: "Karnataka Steel Traders",
    gstin: "29AACFK5678M1Z2",
    phone: "+91 98860 11002",
    area: "Peenya",
    areas: ["Peenya"],
    rates: [{ material: "steel", sub: "12 mm", rate: 69.5, unit: "kg", on: "2026-10-14" }],
  },
  {
    id: "v03",
    name: "Bharat Cement Traders",
    gstin: "29ABDFB2468C1Z9",
    phone: "+91 98860 11003",
    area: "Kanakapura Road",
    areas: ["Kanakapura Road"],
    rates: [
      { material: "cement", sub: "OPC 53 grade", rate: 390, unit: "bag", on: "2026-11-05" },
      { material: "cement", sub: "OPC 43 grade", rate: 370, unit: "bag", on: "2026-11-05" },
    ],
  },
  {
    id: "v05",
    name: "Kaveri Sand Suppliers",
    gstin: "29AAHFK9753K1Z1",
    phone: "+91 98860 11005",
    area: "Hosur Road",
    areas: ["Hosur Road", "Electronic City"],
    rates: [
      { material: "sand", sub: "M-sand for concrete", rate: 60, unit: "cu ft", on: "2026-10-28" },
      { material: "sand", sub: "P-sand for plastering", rate: 68, unit: "cu ft", on: "2026-10-28" },
    ],
  },
];

// ---- Projects ----

/** A project's id: the sample's names ("iyer", "bhat") or a generated one (nextId). Any string; look it up with firm.project(id), which is undefined for an unknown one. */
export type ProjectId = string;

/**
 * A payment row's money state. Row 0 is the sign-up advance; row n (1 to 10) is instalment n,
 * which falls due inside milestone n-1 and must be received before milestone n starts.
 * done: its due week is reached, the letter is not raised yet. under-way: the milestone it
 * falls inside is being built. to-come: neither.
 */
export type MilestoneState = "paid" | "part-paid" | "approved" | "raised" | "done" | "under-way" | "to-come";

export type PhotoKind = "slab-pour" | "shuttering" | "curing" | "columns" | "blocks" | "tiles" | "steel" | "sand";

export type MilestoneSeed = {
  n: number;
  /** The construction milestone the row opens ("First floor block work"); "Sign-up" for n 0. */
  name: string;
  covers: string;
  percent: number;
  /** Before GST. */
  amount: number;
  state: MilestoneState;
  /** When the instalment's due point was reached. A plain date, or "YYYY-MM-DDTHH:mm". */
  doneOn?: string;
  doneBy?: PersonId;
  acceptedAt?: string;
  raisedAt?: string;
  raisedBy?: PersonId;
  approvedAt?: string;
  letterNo?: string;
  paidOn?: string;
  /** A month, "January 2027". Older screens only; the plan gives the dates now. */
  expected?: string;
  startedOn?: string;
  /** What the site says about the work, when it bears on the next step: "the tiling finished on 10 Nov". */
  siteNote?: string;
  siteNoteOn?: string;
  photos?: PhotoKind[];
};

export type ProjectSeed = {
  id: ProjectId;
  /**
   * Poetry's project code: layout, plot number and the first client's initials, joined by
   * "_" ("CFS_501_NK" is layout CFS, plot 501, Neeraj Kumar). See projectCode() in
   * workflow-plan.ts. Empty until a workspace is opened.
   */
  code: string;
  /** The residential layout the plot is in, as a short upper-case code ("CFS"). */
  layout: string;
  /** The plot number in that layout: "501", "12A". */
  plotNo: string;
  name: string;
  category: CategoryId;
  place: string;
  /** Road, area and PIN only: the layout and plot no. are kept above, never repeated here. */
  address: string;
  maps: string;
  lat: number;
  lng: number;
  clients: string[];
  clientEmail: string;
  clientSignedInOn?: string;
  invitedAt?: string;
  builtUpArea: number;
  ratePerSqFt: number;
  plotPerimeter: number;
  /** Plot area in sq ft, as BD entered it (onboarding step 2): it sets the band of the drawing timelines. */
  plotArea?: number;
  signedOn?: string;
  onboardedOn?: string;
  onboardedBy: PersonId;
  /** Before GST, as signed. */
  originalValue: number;
  /** Approved before the demo. */
  revisions: { id: string; label: string; amount: number; days: number; approvedAt: string }[];
  /**
   * `poc` is the BD person who holds the client, from the enquiry on: the contact the client
   * sees, the one their feedback (NPS) counts for, and the one escalations go to (advisorOf).
   */
  team: {
    poc: PersonId;
    head: PersonId;
    architects: PersonId[];
    engineers: PersonId[];
    procurement: PersonId[];
    /** The Project Manager named for this site: he runs it (managesSite), checks its orders and accepts its drawings. */
    manager?: PersonId;
  };
  /** BD's note to the Project Head. */
  handoff: string;
  phase: "draft" | "invited" | "in-design" | "building" | "handed-over";
  /** 11 rows, n 0 to 10 (sign-up and instalments 1 to 10); empty for a draft. */
  milestones: MilestoneSeed[];
  /** Bills entered before the demo, by milestone, before GST. */
  billsBefore: Record<number, number>;
  /** The day of the final inspection, once it is done (set as the firm is derived, from the plan). */
  inspectedOn?: string;
  handedOverOn?: string;
  /** Why the figures look the way they do, in one sentence, when that matters. */
  costNote?: string;
  /** The project plan generated from the workflow template, and how far it has got. */
  plan?: PlanSeed;
  /** The spec sheet it was signed on (pricing-data.ts PROJECT_SPECS); set as the firm is derived. */
  specId?: SpecId;
  /**
   * The day a running project was brought into the portal (addRunningProject). Work, payments and
   * drawings before it are "Before the portal": no drawing gate, tasks or weekly photos are owed for them.
   */
  portalFrom?: string;
  /** The date the earlier bills (billsBefore) are entered on; the sample's are 31 Oct 2026. */
  billsBeforeOn?: string;
  /** Each owner as onboarding or the running-project form entered them. */
  owners?: ProjectOwner[];
  /** The bank lending the client the money, when there is one. */
  loanBank?: string;
  /** Advisory hours a project opened or brought in here starts with, and those used before the portal. */
  credits?: { before: number; during: number; usedBefore?: number };
};

/** An owner of a house: name, phone and email (the email is her sign-in). */
export type ProjectOwner = { name: string; phone: string; email: string };

function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

/** Payment rows for a category at a contract value (the sign-up and instalments 1 to 10), with the given facts laid over them. */
function schedule(
  category: CategoryId,
  value: number,
  facts: Record<number, Partial<MilestoneSeed> & { state: MilestoneState }>,
): MilestoneSeed[] {
  const rows: TemplateMilestone[] = [
    { n: 0, name: "Sign-up", covers: "Advance on signing the agreement, so design work can begin.", percent: 5 },
    ...templateOf(category).milestones,
  ];
  return rows.map((row) => ({
    ...row,
    amount: Math.round((value * row.percent) / 100),
    ...(facts[row.n] ?? { state: "to-come" }),
  }));
}

/** Instalments received in full, each a few days after its due week began. */
function paidRows(dates: Record<number, [due: string, paid: string]>): Record<number, Partial<MilestoneSeed> & { state: MilestoneState }> {
  const facts: Record<number, Partial<MilestoneSeed> & { state: MilestoneState }> = {};
  for (const [n, [due, paid]] of Object.entries(dates)) facts[Number(n)] = { state: "paid", doneOn: due, paidOn: paid };
  return facts;
}

const IYER_STATE: Record<Milestone["status"], MilestoneState> = {
  paid: "paid",
  "awaiting-approval": "raised",
  "in-progress": "under-way",
  upcoming: "to-come",
};

// Iyer Residence is the detail in demo-data.ts, so its rows are copied, not recomputed.
const iyerRows: MilestoneSeed[] = iyerMilestones.map((m) => ({
  n: m.id,
  name: m.name,
  covers: m.covers,
  percent: m.percent,
  amount: m.amount,
  state: IYER_STATE[m.status],
  // The due point: the instalment's week came. Nobody marked a stage done for it.
  doneOn: m.dueReachedOn,
  acceptedAt: m.acceptedAt,
  raisedAt: m.raisedAt,
  raisedBy: m.raisedBy ? "vikram" : undefined,
  approvedAt: m.approvedAt,
  letterNo: m.letterNo,
  paidOn: m.paidOn,
}));

/**
 * Where each plot is: its layout code and plot number. Sample layout codes, made up for the
 * demo (only CFS comes from Poetry's workflow sheet); Iyer Residence and Fernandes Villa
 * are plots in the same layout.
 */
const SITES: Record<ProjectId, { layout: string; plotNo: string }> = {
  iyer: { layout: iyerProject.layout, plotNo: iyerProject.plotNo },
  fernandes: { layout: "CFS", plotNo: "501" },
  bhat: { layout: "JN4", plotNo: "18" },
  "iyer-cottage": { layout: "NHF", plotNo: "112" },
  sharma: { layout: "NDN", plotNo: "31A" },
  kulkarni: { layout: "HGF", plotNo: "23" },
};

/** A seeded project's layout, plot number and code, the code from the first client's name. */
function siteOf(id: ProjectId, client: string): { code: string; layout: string; plotNo: string } {
  const site = SITES[id];
  return { ...site, code: projectCode(site.layout, site.plotNo, client) };
}

export const projects: ProjectSeed[] = [
  {
    id: "iyer",
    ...siteOf("iyer", "Meera Iyer"),
    name: iyerProject.name,
    category: "city-villa",
    place: "Kanakapura Road",
    address: iyerProject.address,
    maps: mapsLink(12.8452, 77.54),
    lat: 12.8452,
    lng: 77.54,
    clients: ["Meera Iyer", "Arjun Iyer"],
    clientEmail: "meera.iyer@example.com",
    clientSignedInOn: "2026-05-26",
    invitedAt: "2026-05-25T11:30",
    builtUpArea: iyerProject.builtUpArea,
    ratePerSqFt: iyerProject.ratePerSqFt,
    plotPerimeter: 228,
    plotArea: iyerProject.plotArea,
    signedOn: iyerProject.agreementSignedOn,
    onboardedOn: "2026-05-25",
    onboardedBy: "rohan",
    originalValue: iyerProject.initialEstimate,
    revisions: [
      {
        id: "CR-2026-005",
        label: "Addendum 1, study next to the master bedroom",
        amount: 390000,
        days: 9,
        approvedAt: "2026-06-12T20:05",
      },
    ],
    team: { poc: "rohan", head: "vikram", architects: ["ananya"], engineers: ["harish"], procurement: ["prakash"], manager: "suresh" },
    handoff: "Meera and Arjun live in Dubai until {{2027-03-15|month-year}}. Calls after 7 pm. They want the prayer room facing east.",
    phase: "building",
    milestones: iyerRows,
    billsBefore: { 0: 310000, 1: 1090000, 2: 1085000, 3: 488200, 4: 0 },
    // Construction milestone 4 (first floor block work) under way; instalment 5 raised.
    plan: {
      preStart: "2026-05-25",
      constructionStart: "2026-07-13",
      generatedAt: "2026-05-25T12:10",
      generatedBy: "shalini",
      progress: {
        doneThrough: "m3",
        // The slab came out of its shuttering on 28 Oct, four days after the 24 Oct photos showed
        // it curing, so the Saturday photos (moved by whole weeks) never cross the stage change.
        tasks: { "m3-gf-slab": { doneOn: "2026-10-28" }, "m4-ff-blocks": { percent: 60, startedOn: "2026-10-28" } },
      },
    },
  },
  {
    id: "iyer-cottage",
    ...siteOf("iyer-cottage", "Meera Iyer"),
    name: "Iyer Farm Cottage",
    category: "farmhouse",
    place: "Chikkaballapur",
    address: "Nandi Hills Road, Chikkaballapur 562101",
    maps: mapsLink(13.428, 77.727),
    lat: 13.428,
    lng: 77.727,
    clients: ["Meera Iyer", "Arjun Iyer"],
    clientEmail: "meera.iyer@example.com",
    clientSignedInOn: "2026-10-03",
    invitedAt: "2026-10-02T12:00",
    builtUpArea: 1800,
    ratePerSqFt: 2400,
    plotPerimeter: 420,
    plotArea: 10890,
    signedOn: "2026-10-02",
    onboardedOn: "2026-10-02",
    onboardedBy: "rohan",
    originalValue: 4320000,
    revisions: [],
    team: { poc: "rohan", head: "lakshmi", architects: ["karan"], engineers: [], procurement: ["prakash"], manager: "suresh" },
    handoff: "Same family as Iyer Residence. They want a deep verandah and a rainwater tank.",
    phase: "in-design",
    milestones: schedule("farmhouse", 4320000, { 0: { state: "paid", paidOn: "2026-10-06" } }),
    // Itemised in `cottageBills`.
    billsBefore: {},
    // Final approval: the estimate is with the client.
    plan: {
      preStart: "2026-09-28",
      generatedAt: "2026-10-02T12:30",
      generatedBy: "shalini",
      progress: { doneThrough: "planning-design", tasks: { "fa-bom": { percent: 100, doneOn: "2026-11-06" } } },
    },
  },
  {
    id: "bhat",
    ...siteOf("bhat", "Sunil Bhat"),
    name: "Bhat Residence",
    category: "city-villa",
    place: "Jayanagar",
    address: "4th Cross, Jayanagar 4th Block, Bengaluru 560011",
    maps: mapsLink(12.925, 77.584),
    lat: 12.925,
    lng: 77.584,
    clients: ["Sunil Bhat", "Kavitha Bhat"],
    clientEmail: "sunil.bhat@example.com",
    clientSignedInOn: "2026-05-12",
    invitedAt: "2026-05-11T12:00",
    builtUpArea: 2700,
    ratePerSqFt: 2600,
    plotPerimeter: 210,
    plotArea: 1800,
    signedOn: "2026-05-11",
    onboardedOn: "2026-05-11",
    onboardedBy: "rohan",
    originalValue: 7020000,
    revisions: [],
    team: { poc: "kavya", head: "lakshmi", architects: ["karan"], engineers: ["ravi"], procurement: ["imran", "prakash"], manager: "manjunath" },
    handoff: "Loaded at launch.",
    phase: "building",
    // The late site. Stage 4 (first floor block work) is still open past its 28 days: it opened on
    // 11 Oct when stage 3 was complete (instalment 4 had come in on 6 Oct), so it was due on 8 Nov.
    // The payments ran on by the calendar: instalment 5 is in, so stage 5 waits only on stage 4;
    // instalment 6 is part paid by the bank.
    milestones: schedule("city-villa", 7020000, {
      0: { state: "paid", paidOn: "2026-05-13" },
      ...paidRows({
        1: ["2026-06-29", "2026-07-02"],
        2: ["2026-08-17", "2026-08-25"],
        3: ["2026-09-14", "2026-09-18"],
        4: ["2026-09-28", "2026-10-06"],
        5: ["2026-10-26", "2026-10-30"],
      }),
      6: {
        state: "part-paid",
        doneOn: "2026-11-09",
        raisedAt: "2026-11-09T09:30",
        raisedBy: "lakshmi",
        // Part came in on 10 Nov (r-bhat-6a); that evening the client says she paid the balance.
        // A claim after the receipt stands, waiting for finance (a claim before it is answered by it, F9).
        approvedAt: "2026-11-10T19:30",
        letterNo: "PD/DL/2026-27/0033",
      },
    }),
    billsBefore: { 0: 320000, 1: 1060000, 2: 1040000, 3: 760000, 4: 740000, 5: 720000 },
    costNote: "Granite and extra steel were bought outside the estimate without a cost revision.",
    plan: {
      preStart: "2026-05-11",
      generatedAt: "2026-05-11T12:30",
      generatedBy: "shalini",
      progress: {
        doneThrough: "m3",
        tasks: {
          "m4-ff-blocks": { percent: 65, startedOn: "2026-10-12" },
          "m4-door-frames": { percent: 50, startedOn: "2026-10-19" },
        },
      },
    },
  },
  {
    id: "fernandes",
    ...siteOf("fernandes", "Neil Fernandes"),
    name: "Fernandes Villa",
    category: "city-villa",
    place: "Kanakapura Road",
    address: "Kanakapura Road, Bengaluru 560062",
    maps: mapsLink(12.8471, 77.5418),
    lat: 12.8471,
    lng: 77.5418,
    clients: ["Neil Fernandes"],
    clientEmail: "neil.fernandes@example.com",
    clientSignedInOn: "2025-07-15",
    invitedAt: "2025-07-14T12:00",
    builtUpArea: 3050,
    ratePerSqFt: 2600,
    plotPerimeter: 232,
    plotArea: 3600,
    signedOn: "2025-07-14",
    onboardedOn: "2025-07-14",
    onboardedBy: "rohan",
    originalValue: 7930000,
    revisions: [],
    team: { poc: "kavya", head: "vikram", architects: ["ananya"], engineers: [], procurement: ["prakash"], manager: "suresh" },
    handoff: "Loaded at launch.",
    phase: "handed-over",
    milestones: schedule("city-villa", 7930000, {
      0: { state: "paid", paidOn: "2025-07-16" },
      ...paidRows({
        1: ["2025-09-01", "2025-09-05"],
        2: ["2025-10-20", "2025-10-24"],
        3: ["2025-11-17", "2025-11-21"],
        4: ["2025-12-01", "2025-12-05"],
        5: ["2025-12-29", "2026-01-02"],
        6: ["2026-01-12", "2026-01-16"],
        7: ["2026-02-16", "2026-02-20"],
        8: ["2026-03-02", "2026-03-06"],
        9: ["2026-05-04", "2026-05-08"],
        10: ["2026-06-08", "2026-06-12"],
      }),
    }),
    billsBefore: {
      0: 320000,
      1: 930000,
      2: 910000,
      3: 620000,
      4: 610000,
      5: 605000,
      6: 510000,
      7: 520000,
      8: 530000,
      9: 515000,
      10: 115400,
    },
    handedOverOn: "2026-08-14",
    plan: {
      preStart: "2025-07-14",
      generatedAt: "2025-07-14T12:30",
      generatedBy: "shalini",
      progress: { doneThrough: "handover", tasks: { "ho-noc": { percent: 100, doneOn: "2026-08-14" } } },
    },
  },
  {
    id: "sharma",
    ...siteOf("sharma", "Rakesh Sharma"),
    name: "Sharma Villa",
    category: "cement-blocks",
    place: "Electronic City",
    address: "Neeladri Nagar, Electronic City, Bengaluru 560100",
    maps: mapsLink(12.845, 77.66),
    lat: 12.845,
    lng: 77.66,
    clients: ["Rakesh Sharma"],
    clientEmail: "rakesh.sharma@example.com",
    invitedAt: "2026-11-07T11:20",
    builtUpArea: 2600,
    ratePerSqFt: 2200,
    plotPerimeter: 214,
    plotArea: 4000,
    signedOn: "2026-11-06",
    onboardedOn: "2026-11-07T11:20",
    onboardedBy: "rohan",
    originalValue: 5720000,
    revisions: [],
    team: { poc: "rohan", head: "vikram", architects: ["karan"], engineers: [], procurement: ["prakash"], manager: "suresh" },
    handoff: "Rakesh wants the design fast; he has a plan approval appointment in {{2026-12-15|month}}.",
    phase: "invited",
    milestones: schedule("cement-blocks", 5720000, { 0: { state: "paid", paidOn: "2026-11-06" } }),
    billsBefore: {},
    plan: {
      preStart: "2026-11-02",
      generatedAt: "2026-11-07T11:30",
      generatedBy: "shalini",
      progress: { doneThrough: "sign-up", tasks: { "pd-soil-test": { percent: 30, startedOn: "2026-11-09" } } },
    },
  },
  {
    id: "kulkarni",
    // No code until the workspace is opened; then it comes from the layout and plot BD entered.
    code: "",
    ...SITES.kulkarni,
    name: "Kulkarni Eco Home",
    category: "eco",
    place: "Hesaraghatta",
    address: "Hesaraghatta Main Road, Bengaluru 560088",
    maps: mapsLink(13.139, 77.487),
    lat: 13.139,
    lng: 77.487,
    clients: ["Aditi Kulkarni", "Mohan Kulkarni"],
    clientEmail: "aditi.kulkarni@example.com",
    builtUpArea: 2400,
    ratePerSqFt: 2800,
    plotPerimeter: 260,
    onboardedBy: "rohan",
    originalValue: 6720000,
    revisions: [],
    team: { poc: "rohan", head: "lakshmi", architects: [], engineers: [], procurement: ["prakash"] },
    handoff: "",
    phase: "draft",
    milestones: [],
    billsBefore: {},
  },
];

// ---- Money ----

export type Receipt = {
  id: string;
  projectId: ProjectId;
  n: number;
  /** With GST. */
  amount: number;
  source: "bank" | "client";
  reference: string;
  on: string;
  by: PersonId;
};

/** Receipts written down item by item. Every other paid milestone gets one "Earlier payment". */
export const seedReceipts: Receipt[] = [
  { id: "r-iyer-0", projectId: "iyer", n: 0, amount: 490880, source: "client", reference: "UTR ...2214", on: "2026-05-27", by: "divya" },
  { id: "r-iyer-1a", projectId: "iyer", n: 1, amount: 1300000, source: "bank", reference: "UTR ...8812", on: "2026-07-16", by: "divya" },
  { id: "r-iyer-1b", projectId: "iyer", n: 1, amount: 264680, source: "client", reference: "UTR ...8830", on: "2026-07-16", by: "divya" },
  { id: "r-bhat-6a", projectId: "bhat", n: 6, amount: 590000, source: "bank", reference: "UTR ...6120", on: "2026-11-10", by: "divya" },
];

/** Bills entered before the demo, one row per milestone. */
export const EARLIER_BILLS = "Earlier bills, entered before {{2026-11-01|date}}";

type BillSeed = {
  id: string;
  projectId: ProjectId;
  n: number;
  vendorId?: string;
  /** For bills that name a supplier outside the vendor list. */
  vendorName?: string;
  poNo?: string;
  billNo: string;
  /** Before GST. */
  amount: number;
  gst: number;
  on: string;
  enteredBy?: PersonId;
  enteredAt?: string;
  label: string;
};

export const seedBills: BillSeed[] = [
  {
    id: "b-cottage-soil",
    projectId: "iyer-cottage",
    n: 0,
    vendorName: "Geo Soil Labs",
    billNo: "GSL/0921",
    amount: 45000,
    gst: 8100,
    on: "2026-10-12",
    label: "Soil test, Geo Soil Labs",
  },
  {
    id: "b-bct-1126",
    projectId: "iyer",
    n: 4,
    vendorId: "v03",
    poNo: "PO-2026-0421",
    billNo: "BCT/1126",
    amount: 46800,
    gst: 8424,
    on: "2026-11-08",
    enteredBy: "divya",
    enteredAt: "2026-11-08T12:10",
    label: "Cement, Bharat Cement Traders",
  },
];

// ---- Material requests and POs ----

export type RequestLine = {
  id: string;
  /** Catalogue id: "cement". */
  material: string;
  sub: string;
  qty: number;
  unit: string;
  /**
   * @deprecated Only the architect recommends changes now, so a site line is never flagged
   * as outside the estimate. Kept so older saved requests still read; it has no effect.
   */
  outsideEstimate?: boolean;
  /** A short note on the line: "for the pool deck". */
  note?: string;
};

export type RequestSeed = {
  no: string;
  projectId: ProjectId;
  n: number;
  by: PersonId;
  at: string;
  neededBy: string;
  lines: RequestLine[];
  seenAt?: string;
  seenBy?: PersonId;
  deliveredAt?: string;
  deliveredBy?: PersonId;
  /** The site task the material is for (see portal-data.ts). */
  taskId?: string;
  /** Ordered from the open stage's own material list (site-data.ts), not the full request form. */
  fromStage?: boolean;
  /** The site's note with the order. */
  note?: string;
  /** When the house's Project Manager checked it (a request he raised himself counts as checked when raised). */
  approvedAt?: string;
  approvedBy?: PersonId;
  /** When the house's Project Manager sent it back, and why. */
  returnedAt?: string;
  returnedBy?: PersonId;
  returnNote?: string;
};

type PoLine = { lineId: string; qty: number; rate: number; gstPercent: number };

export type PoSeed = {
  no: string;
  requestNo: string;
  projectId: ProjectId;
  n: number;
  vendorId: string;
  at: string;
  by: PersonId;
  lines: PoLine[];
  file: string;
  billNo?: string;
  /** The day the vendor's bill reached the office, so it can be entered. */
  billIn?: string;
};

export const seedRequests: RequestSeed[] = [
  {
    no: "MR-2026-0127",
    projectId: "iyer",
    n: 4,
    by: "suresh",
    // Raised the evening stage 3 was marked complete (28 Oct, 17:30), once stage 4 was open.
    at: "2026-10-28T17:50",
    neededBy: "2026-10-30",
    // Raised by the house's Project Manager, so checked as it was raised (Poetry, 19 Dec).
    approvedAt: "2026-10-28T17:50",
    approvedBy: "suresh",
    lines: [{ id: "0127-1", material: "sand", sub: "M-sand for concrete", qty: 1960, unit: "cu ft", outsideEstimate: false }],
    seenAt: "2026-10-28T18:20",
    seenBy: "prakash",
    deliveredAt: "2026-10-30T16:00",
    deliveredBy: "suresh",
  },
  {
    no: "MR-2026-0136",
    projectId: "iyer",
    n: 4,
    by: "suresh",
    at: "2026-11-02T08:10",
    neededBy: "2026-11-09",
    approvedAt: "2026-11-02T08:10",
    approvedBy: "suresh",
    lines: [
      { id: "0136-1", material: "steel", sub: "12 mm", qty: 850, unit: "kg", outsideEstimate: false },
      { id: "0136-2", material: "wire", sub: "18 gauge", qty: 40, unit: "kg", outsideEstimate: false },
    ],
    seenAt: "2026-11-02T09:12",
    seenBy: "prakash",
  },
  {
    no: "MR-2026-0138",
    projectId: "iyer",
    n: 4,
    by: "suresh",
    at: "2026-11-04T07:50",
    neededBy: "2026-11-07",
    approvedAt: "2026-11-04T07:50",
    approvedBy: "suresh",
    lines: [{ id: "0138-1", material: "cement", sub: "OPC 53 grade", qty: 120, unit: "bags", outsideEstimate: false }],
    seenAt: "2026-11-04T10:20",
    seenBy: "prakash",
    deliveredAt: "2026-11-07T15:40",
    deliveredBy: "suresh",
  },
  {
    // Ravi's blocks for stage 4, waiting on Manjunath's check before procurement sees it.
    no: "MR-2026-0141",
    projectId: "bhat",
    n: 4,
    by: "ravi",
    at: "2026-11-08T16:15",
    neededBy: "2026-11-17",
    lines: [{ id: "0141-1", material: "blocks", sub: "6 inch", qty: 1500, unit: "nos", outsideEstimate: false }],
    taskId: "bhat-m4-ff-blocks",
  },
];

export const seedPos: PoSeed[] = [
  {
    no: "PO-2026-0409",
    requestNo: "MR-2026-0127",
    projectId: "iyer",
    n: 4,
    vendorId: "v05",
    at: "2026-10-29T10:30",
    by: "prakash",
    lines: [{ lineId: "0127-1", qty: 1960, rate: 60, gstPercent: 18 }],
    file: "PO-2026-0409.pdf (sample)",
    billIn: "2026-11-02",
  },
  {
    no: "PO-2026-0418",
    requestNo: "MR-2026-0136",
    projectId: "iyer",
    n: 4,
    vendorId: "v01",
    at: "2026-11-05T10:05",
    by: "prakash",
    lines: [
      { lineId: "0136-1", qty: 500, rate: 68, gstPercent: 18 },
      { lineId: "0136-2", qty: 40, rate: 85, gstPercent: 18 },
    ],
    file: "PO-2026-0418.pdf (sample)",
  },
  {
    no: "PO-2026-0421",
    requestNo: "MR-2026-0138",
    projectId: "iyer",
    n: 4,
    vendorId: "v03",
    at: "2026-11-05T11:30",
    by: "prakash",
    lines: [{ lineId: "0138-1", qty: 120, rate: 390, gstPercent: 18 }],
    file: "PO-2026-0421.pdf (sample)",
    billNo: "BCT/1126",
    billIn: "2026-11-08",
  },
];

/** Request numbers whose pages are built ahead, so requests raised in the demo can open. */
export const REQUEST_NUMBERS: string[] = [
  ...seedRequests.map((request) => request.no),
  ...Array.from({ length: 8 }, (_, i) => `MR-2026-${String(142 + i).padStart(4, "0")}`),
];

// ---- Cost revisions, the cottage estimate and register notes ----

type RevisionSeed = {
  id: string;
  projectId: ProjectId;
  item: string;
  /** Before GST. */
  amount: number;
  days: number;
  specSheet: string;
  raisedAt: string;
  raisedBy: PersonId;
  /** The client change it is the same decision as. */
  changeId?: string;
  heldUntil?: string;
  lands: { n: number; amount: number }[];
};

/** Raised before the demo. CR-2026-007 on Iyer is the client's pending change. */
export const seedRevisions: RevisionSeed[] = [
  {
    id: "CR-2026-005",
    projectId: "iyer",
    item: "Study next to the master bedroom",
    amount: 390000,
    days: 9,
    specSheet: "Draft 3 - Floor plan",
    raisedAt: "2026-06-10T16:00",
    raisedBy: "vikram",
    changeId: "study-room",
    lands: [],
  },
  {
    id: "CR-2026-007",
    projectId: "iyer",
    item: "Jacuzzi on the terrace",
    amount: 240000,
    days: 12,
    specSheet: "S-311, terrace jacuzzi specification",
    raisedAt: "2026-11-07T16:10",
    raisedBy: "vikram",
    changeId: "terrace-jacuzzi",
    heldUntil: "2026-11-22",
    lands: [
      { n: 6, amount: 45000 },
      { n: 7, amount: 195000 },
    ],
  },
];

type RegisterNote = {
  id: string;
  projectId: ProjectId;
  /** Whose register it sits in. */
  for: PersonId;
  by: PersonId;
  on: string;
  n: number;
  text: string;
};

// None in the sample: a split of an instalment has no screen to propose it yet, so a row asking
// for one could never be done.
export const registerNotes: RegisterNote[] = [];

// ---- Tasks and the time log ----

export type TaskSeed = Omit<Task, "due" | "dueLabel" | "assignedBy"> & {
  person: PersonId;
  projectId: ProjectId;
  assignedBy: PersonId;
  kind: "work" | "consultation";
  /** "YYYY-MM-DDTHH:mm". Standing consultation tasks have none. */
  dueAt?: string;
  submittedAt?: string;
  acceptedAt?: string;
  /** How a reviewer names it: "tiling measurement". */
  short?: string;
};

export type TimeEntry = {
  id: string;
  person: PersonId;
  taskId: string;
  projectId: ProjectId;
  date: string;
  hours: number;
  consultation: boolean;
  /** For consultation: who it was with. */
  with?: string;
  topic?: string;
};

const ANANYA: Record<string, Pick<TaskSeed, "projectId" | "dueAt" | "submittedAt" | "acceptedAt" | "short">> = {
  t1: { projectId: "iyer", dueAt: "2026-11-11T18:00" },
  t2: { projectId: "iyer", dueAt: "2026-11-13T12:00" },
  t3: { projectId: "iyer", dueAt: "2026-11-10T18:00", short: "staircase railing detail" },
  t4: {
    projectId: "iyer",
    dueAt: "2026-11-10T18:00",
    submittedAt: "2026-11-10T17:40",
    short: "compound wall elevation",
  },
  t5: { projectId: "iyer", dueAt: "2026-11-09T18:00", acceptedAt: "2026-11-09T17:00" },
};

function consultation(id: string, projectId: ProjectId, project: string, head: PersonId): TaskSeed {
  return {
    id,
    title: `Client consultations, ${project}`,
    project,
    deliverable: "Time with the client, drawn from their advisory hours",
    assignedBy: head,
    assignedOn: "2026-01-12",
    status: "in-progress",
    loggedHours: 0,
    person: head,
    projectId,
    kind: "consultation",
  };
}

export const seedTasks: TaskSeed[] = [
  // Ananya's five keep their words from demo-data.ts.
  ...ananyaTasks.map(
    (task): TaskSeed => ({
      id: task.id,
      title: task.title,
      project: task.project,
      deliverable: task.deliverable,
      assignedOn: task.assignedOn,
      status: task.status,
      loggedHours: task.loggedHours,
      note: task.note,
      ...ANANYA[task.id],
      person: "ananya",
      assignedBy: "vikram",
      kind: "work",
    }),
  ),
  {
    id: "m2",
    title: "Measure the door frame openings, first floor",
    project: "Iyer Residence",
    deliverable: "Measurement sheet (PDF)",
    assignedBy: "suresh",
    assignedOn: "2026-11-06",
    status: "submitted",
    loggedHours: 3,
    person: "harish",
    projectId: "iyer",
    kind: "work",
    dueAt: "2026-11-10T18:00",
    submittedAt: "2026-11-10T16:20",
    short: "door frame measurement",
  },
  consultation("c-iyer", "iyer", "Iyer Residence", "vikram"),
];

const NAME_TO_ID: Record<string, PersonId> = { "Ananya Rao": "ananya", "Vikram Desai": "vikram" };

export const seedTime: TimeEntry[] = [
  ...(
    [
      ["ananya", "t5", "iyer", "2026-11-02", 2],
      ["ananya", "t5", "iyer", "2026-11-03", 2.5],
      ["ananya", "t5", "iyer", "2026-11-04", 1.5],
      ["ananya", "t3", "iyer", "2026-11-04", 1.5],
      ["ananya", "t3", "iyer", "2026-11-05", 2],
      ["ananya", "t4", "iyer", "2026-11-06", 2],
      ["ananya", "t4", "iyer", "2026-11-09", 2],
      ["ananya", "t1", "iyer", "2026-11-10", 1],
      ["ananya", "t1", "iyer", "2026-11-11", 1],
      ["harish", "m2", "iyer", "2026-11-06", 1.5],
      ["harish", "m2", "iyer", "2026-11-10", 1.5],
    ] as [PersonId, string, ProjectId, string, number][]
  ).map(([person, taskId, projectId, date, hours], i) => ({
    id: `te${i + 1}`,
    person,
    taskId,
    projectId,
    date,
    hours,
    consultation: false,
  })),
  // Meera's consultations, from her hours page.
  ...iyerCredits.entries.map((entry, i) => ({
    id: `te-cr${i + 1}`,
    person: NAME_TO_ID[entry.with] ?? "vikram",
    taskId: "c-iyer",
    projectId: "iyer" as ProjectId,
    date: entry.date,
    hours: entry.hours,
    consultation: true,
    with: "Meera Iyer",
    topic: entry.topic,
  })),
];

// ---- Sign-ins (Poetry, 19 Dec: logins tracked) ----

/** A sign-in or sign-out before the record began, read like the tab's own "signed-in" and "signed-out" events. */
export type SignInSeed = { kind: "signed-in" | "signed-out"; account: string; at: string; by: PersonId };

/**
 * The site engineers' last working days: Ravi in on each of the last five (Wed 11 Nov, the
 * sample's day, a sign-in only), Harish on the four before today and not yet today, so his
 * Project Manager's Today asks after him once the morning is gone.
 */
export const seedSignIns: SignInSeed[] = [
  ...(
    [
      ["ravi", "ravi.kumar", "2026-11-06T08:21", "2026-11-06T18:04"],
      ["ravi", "ravi.kumar", "2026-11-07T08:12", "2026-11-07T17:52"],
      ["ravi", "ravi.kumar", "2026-11-09T08:34", "2026-11-09T18:10"],
      ["ravi", "ravi.kumar", "2026-11-10T08:18", "2026-11-10T18:02"],
      ["ravi", "ravi.kumar", "2026-11-11T08:12", ""],
      ["harish", "harish.naik", "2026-11-06T08:40", "2026-11-06T17:58"],
      ["harish", "harish.naik", "2026-11-07T08:25", "2026-11-07T18:05"],
      ["harish", "harish.naik", "2026-11-09T08:16", "2026-11-09T18:01"],
      ["harish", "harish.naik", "2026-11-10T08:31", "2026-11-10T17:47"],
    ] as [PersonId, string, string, string][]
  ).flatMap(([by, account, at, out]): SignInSeed[] => [
    { kind: "signed-in", account, at, by },
    ...(out ? [{ kind: "signed-out" as const, account, at: out, by }] : []),
  ]),
];

// ---- Performance (seniors and admin only) ----

export type PerformanceRow = {
  person: PersonId;
  tasks: number;
  onTime: number;
  late: number;
  onTimePercent: number;
  avgRevisions: number;
  avgDays: number;
  byCategory: { category: CategoryId; words: string }[];
};

export const performance: PerformanceRow[] = [
  {
    person: "ananya",
    tasks: 14,
    onTime: 11,
    late: 3,
    onTimePercent: 79,
    avgRevisions: 1.2,
    avgDays: 3.1,
    byCategory: [
      { category: "city-villa", words: "9 tasks, 2.6 days, 89% on time" },
      { category: "farmhouse", words: "5 tasks, 4.0 days, 60% on time" },
    ],
  },
  {
    person: "manjunath",
    tasks: 9,
    onTime: 8,
    late: 1,
    onTimePercent: 89,
    avgRevisions: 0.3,
    avgDays: 1.6,
    byCategory: [
      { category: "city-villa", words: "5 tasks, 1.5 days" },
      { category: "farmhouse", words: "4 tasks, 1.8 days" },
    ],
  },
];

type CourseBlock = {
  title: string;
  projectId: ProjectId;
  assigned: string;
  due: string;
  accepted: string;
  revisions: number;
  /** 0 when on time. */
  lateDays: number;
};

/** The last 30 days as task blocks, oldest first, for the task course drawing. */
export const courses: Partial<Record<PersonId, CourseBlock[]>> = {
  ananya: [
    { title: "Terrace plan, first version", projectId: "iyer", assigned: "2026-10-16", due: "2026-10-23", accepted: "2026-10-23", revisions: 1, lateDays: 0 },
    { title: "Ground floor door schedule", projectId: "iyer", assigned: "2026-10-20", due: "2026-10-28", accepted: "2026-10-27", revisions: 0, lateDays: 0 },
    { title: "Portico column detail", projectId: "iyer", assigned: "2026-10-14", due: "2026-10-20", accepted: "2026-10-24", revisions: 2, lateDays: 4 },
    { title: "Kitchen specification, first version", projectId: "iyer", assigned: "2026-10-28", due: "2026-11-04", accepted: "2026-11-05", revisions: 1, lateDays: 1 },
    { title: "Second floor and terrace plan, second version", projectId: "iyer", assigned: "2026-11-02", due: "2026-11-09", accepted: "2026-11-09", revisions: 0, lateDays: 0 },
  ],
};

// ---- Advisory hours ----

export type Pool = { granted: number; used: number };

type Credits = { projectId: ProjectId; before: Pool; during: Pool; constructionStarted: boolean };

export type CreditAddition = {
  id: string;
  projectId: ProjectId;
  hours: number;
  pool: "before" | "during";
  by: PersonId;
  at: string;
  /** Before GST. */
  amount: number;
  receivedOn: string;
  reference: string;
  reason: string;
};

/** Base pools before any hours were bought. Iyer comes from demo-data.ts. */
export const seedCredits: Credits[] = [
  {
    projectId: "iyer",
    before: { ...iyerCredits.preConstruction },
    during: { ...iyerCredits.construction },
    constructionStarted: true,
  },
  { projectId: "iyer-cottage", before: { granted: 12, used: 4.5 }, during: { granted: 8, used: 0 }, constructionStarted: false },
  { projectId: "bhat", before: { granted: 12, used: 12 }, during: { granted: 8, used: 12.5 }, constructionStarted: true },
  { projectId: "fernandes", before: { granted: 12, used: 12 }, during: { granted: 8, used: 8 }, constructionStarted: true },
  { projectId: "sharma", before: { granted: 12, used: 0 }, during: { granted: 8, used: 0 }, constructionStarted: false },
];

export const seedAdditions: CreditAddition[] = [
  {
    id: "add-bhat-1",
    projectId: "bhat",
    hours: 3,
    pool: "during",
    by: "rohan",
    at: "2026-09-14T15:20",
    amount: 15000,
    receivedOn: "2026-09-13",
    reference: "UTR ...3391",
    reason: "Bought after the electrical layout sessions.",
  },
];

/** Low means this many hours or fewer left in the current pool. */
export const LOW_HOURS = 3;

// ---- Thread posts ----

export type Post = {
  id: string;
  projectId: ProjectId;
  by: PersonId;
  at: string;
  text: string;
  photos: PhotoKind[];
  storey: StoreyGroup | null;
  /** "decision" is a system note: an approval, a payment step or a letter. */
  kind: "post" | "decision" | "version" | "revision";
  /** Names of files attached to a post, e.g. a client's own photo "kitchen-tiles.jpg". */
  files?: string[];
  /**
   * Photos shared in the chat by the team or the client, kept with the post so both sides see
   * them after a reload: each made small in the browser first (chat-images.ts).
   */
  images?: ChatImage[];
};

/** A photo in a chat post: a small JPEG data URL (or a seeded image path from /public), its file name and size. */
export type ChatImage = {
  /** The file name as picked: "kitchen-tiles.jpg". */
  name: string;
  /** "data:image/jpeg;base64,..." (made small by prepareChatImage), or a path such as "/photos/slab.jpg". */
  src: string;
  width: number;
  height: number;
};

export const seedPosts: Post[] = [
  {
    id: "p2",
    projectId: "iyer",
    by: "meera",
    at: "2026-10-30T21:40",
    text: "Can we see the railing samples on Saturday?",
    photos: [],
    storey: null,
    kind: "post",
  },
  {
    id: "p3",
    projectId: "iyer",
    by: "rohan",
    at: "2026-10-31T10:15",
    text: "Yes. The site team will keep two samples at site from 10 am.",
    photos: [],
    storey: null,
    kind: "post",
  },
  {
    id: "p5",
    projectId: "iyer",
    by: "vikram",
    at: "2026-11-07T16:10",
    text: "Priced the jacuzzi you asked about: ₹2,40,000 before GST and 12 days. The revised specification S-311 is in Changes.",
    photos: [],
    storey: "second",
    kind: "revision",
  },
  {
    id: "p6",
    projectId: "iyer",
    by: "vikram",
    at: "2026-11-09T10:15",
    text: "Vikram Desai raised the demand letter for Instalment 5, letter PD/DL/2026-27/0034.",
    photos: [],
    storey: "first",
    kind: "decision",
  },
  {
    id: "p7",
    projectId: "iyer",
    by: "ananya",
    at: "2026-11-06T16:00",
    text: "Door frames are up for your choice: teak for the main door, sal wood inside.",
    photos: [],
    storey: "first",
    kind: "version",
  },
  {
    id: "p8",
    projectId: "iyer",
    by: "suresh",
    at: "2026-11-10T08:05",
    text: "First floor walls at lintel height on the north side.",
    photos: ["blocks", "steel"],
    storey: "first",
    kind: "post",
  },
];

// ---- Approval log and audit trail (seed) ----

export type LogEntry = {
  id: string;
  at: string;
  by: PersonId;
  /** The admin, when she recorded it from this person's screen. */
  via?: PersonId;
  projectId?: ProjectId;
  kind: "client" | "staff" | "deleted";
  action: string;
  detail?: string;
  reason?: string;
};

export const seedLog: LogEntry[] = [
  { id: "l1", at: "2026-05-25T11:30", by: "rohan", projectId: "iyer", kind: "staff", action: "Signed agreement uploaded for Iyer Residence, ₹83,20,000." },
  { id: "l2", at: "2026-05-26T18:20", by: "meera", projectId: "iyer", kind: "client", action: "Approved the payment schedule, sign-up and 10 instalments." },
  { id: "l6", at: "2026-06-12T20:05", by: "meera", projectId: "iyer", kind: "client", action: "Approved the study, Addendum 1, +₹3,90,000 and 9 days." },
  { id: "l3", at: "2026-06-24T20:45", by: "meera", projectId: "iyer", kind: "client", action: "Approved the final draft floor plan, version 1." },
  { id: "l9", at: "2026-07-10T21:00", by: "meera", projectId: "iyer", kind: "client", action: "Approved the revised pricing." },
  { id: "l8", at: "2026-07-13T18:40", by: "meera", projectId: "iyer", kind: "client", action: "Approved payment for Instalment 1, ₹15,64,680." },
  { id: "l10", at: "2026-09-01T21:02", by: "meera", projectId: "iyer", kind: "client", action: "Approved payment for Instalment 2, ₹15,41,670." },
  { id: "l26", at: "2026-09-28T20:15", by: "meera", projectId: "iyer", kind: "client", action: "Approved payment for Instalment 3, ₹10,27,780." },
  { id: "l27", at: "2026-10-13T19:40", by: "meera", projectId: "iyer", kind: "client", action: "Approved payment for Instalment 4, ₹10,27,780." },
  {
    id: "l11",
    at: "2026-09-16T21:20",
    by: "meera",
    projectId: "iyer",
    kind: "client",
    action: "Asked for changes to the window & skylight grill, version 1.",
    detail: "Simpler bars on the skylight, no scrollwork.",
  },
  { id: "l12", at: "2026-09-18T20:30", by: "meera", projectId: "iyer", kind: "client", action: "Approved the window & skylight grill, version 2." },
  {
    id: "l13",
    at: "2026-11-03T15:00",
    by: "shalini",
    kind: "staff",
    action: "Gave Divya Shenoy finance access on all projects.",
    reason: "She records bills and payments.",
  },
  {
    id: "l17",
    at: "2026-11-05T10:05",
    by: "prakash",
    projectId: "iyer",
    kind: "staff",
    action: "Uploaded PO-2026-0418 for MR-2026-0136, 500 of 850 kg.",
  },
  { id: "l18", at: "2026-10-28T17:30", by: "suresh", projectId: "iyer", kind: "staff", action: "Marked Iyer Residence stage 3 complete, with 3 photos." },
  {
    id: "l19",
    at: "2026-11-09T10:15",
    by: "vikram",
    projectId: "iyer",
    kind: "staff",
    action: "Raised the demand letter for Iyer Residence Instalment 5, letter PD/DL/2026-27/0034.",
  },
  {
    id: "l20",
    at: "2026-11-07T11:20",
    by: "rohan",
    projectId: "sharma",
    kind: "staff",
    action: "Opened Sharma Villa and invited Rakesh Sharma.",
    detail: "One onboarded client, {{2026-11-07|month}}.",
  },
  {
    id: "l21",
    at: "2026-11-07T16:10",
    by: "vikram",
    projectId: "iyer",
    kind: "staff",
    action: "Raised cost revision CR-2026-007, jacuzzi, +₹2,40,000 and 12 days.",
  },
  {
    id: "l22",
    at: "2026-11-10T14:10",
    by: "divya",
    projectId: "bhat",
    kind: "staff",
    action: "Recorded ₹5,90,000 from the bank for Bhat Residence letter 0033.",
  },
  {
    id: "l24",
    at: "2026-09-14T15:20",
    by: "rohan",
    projectId: "bhat",
    kind: "staff",
    action: "Added 3 hours to Bhat Residence after ₹15,000 received.",
  },
  {
    id: "l25",
    at: "2026-10-05T10:40",
    by: "shalini",
    kind: "deleted",
    action: "Deleted vendor 'Sri Laxmi Steel' (a duplicate of Sri Lakshmi Steels).",
    reason: "Entered twice.",
  },
];

// ---- Designs on other projects (summary rows for staff) ----

type DesignSummary = {
  projectId: ProjectId;
  designId: string;
  title: string;
  version: number;
  sentAt: string;
  by: PersonId;
  status: DesignStatus;
};

export const designSummaries: DesignSummary[] = [
  {
    projectId: "bhat",
    designId: "m4-door-frames",
    title: "Door frames",
    version: 1,
    sentAt: "2026-11-02T16:00",
    by: "karan",
    status: "awaiting",
  },
];

// ---- Onboarding ----

/** A draft's id: the sample's ("kulkarni", "new-3") or a generated one (nextId). */
export type DraftId = string;

export type DraftStep1 = {
  clients: string[];
  email: string;
  phone: string;
  /** Road, area and PIN only, without the layout and plot no. */
  address: string;
  /** The layout code ("CFS") and the plot number ("501"): with the first client's initials they make the project code. */
  layout: string;
  plotNo: string;
  maps: string;
  lat: number;
  lng: number;
  plotPerimeter: number;
  /** "Already being built": an existing project loaded mid-construction. */
  underWay: boolean;
  /** Already being built: the last instalment paid before the portal (0 for the sign-up only). */
  paidUpTo?: number;
  /** Already being built: advisory hours used before construction, and during it. */
  usedBefore?: number;
  usedDuring?: number;
  name?: string;
  /** The bank lending the client the money, optional. */
  loanBank?: string;
  /** Every owner with a phone and email; the first is `clients[0]`, `phone` and `email`. */
  owners?: ProjectOwner[];
};

type DraftStep2 = {
  /** Set from the spec (SpecSheet.category); still saved for older steps that have no spec. */
  category: CategoryId;
  /** Built-up area, sq ft. */
  area: number;
  /** Before GST, per sq ft: the spec's rate when chosen, and still editable. */
  rate: number;
  addOns: { name: string; amount: number }[];
  /** Before GST. The compound wall keeps the rack rate per ft and fixed sum it was saved at (₹2,000 and ₹3,00,000 when none). */
  partB: { id: string; name: string; amount: number; rate?: number; fixed?: number }[];
  /** The client's spec. */
  specId?: SpecId;
  /** Plot area, sq ft. */
  plotArea?: number;
  /** Lines changed for this client; they go with the project when the workspace opens. */
  lineOverrides?: DraftSpecChange[];
};

type DraftStep3 = {
  agreementFile?: string;
  signedOn?: string;
  scheduleApproved?: boolean;
  /** Part A before GST, as step 2 worked it out. */
  contractValue?: number;
  /** The sign-up money received, with GST: counted as received once the workspace opens. */
  signUp?: { amount: number; on: string; reference: string };
};

type DraftStep4 = {
  poc?: PersonId;
  head?: PersonId;
  architects?: PersonId[];
  /** The house's Project Manager (team.manager), Poetry 19 Dec. */
  manager?: PersonId;
  engineers?: PersonId[];
  procurement?: PersonId[];
  credits?: { before: number; during: number };
};

export type Draft = {
  id: DraftId;
  startedAt: string;
  by: PersonId;
  step1?: DraftStep1;
  step2?: DraftStep2;
  step3?: DraftStep3;
  step4?: DraftStep4;
};

export const seedDrafts: Draft[] = [
  {
    id: "kulkarni",
    startedAt: "2026-11-08T16:00",
    by: "rohan",
    step1: {
      clients: ["Aditi Kulkarni", "Mohan Kulkarni"],
      email: "aditi.kulkarni@example.com",
      phone: "+91 98450 07788",
      address: "Hesaraghatta Main Road, Bengaluru 560088",
      layout: SITES.kulkarni.layout,
      plotNo: SITES.kulkarni.plotNo,
      maps: mapsLink(13.139, 77.487),
      lat: 13.139,
      lng: 77.487,
      plotPerimeter: 260,
      underWay: false,
    },
    step2: {
      category: "eco",
      specId: "eb6",
      plotArea: 4800,
      area: 2400,
      rate: 2800,
      lineOverrides: [{ lineId: "f-master", spec: "Kota Stone (Pre-polished)", reason: "Aditi wants Kota in every room." }],
      addOns: [],
      partB: [
        { id: "compound", name: "Compound wall, gate and setback works", amount: 820000 },
        { id: "sump", name: "Underground sump", amount: 150000 },
      ],
    },
  },
  // Kavya's: Ritu Bhandari paid the sign-up on 9 Nov. Her ₹2,450 is under the ₹2,600 sheet (CB8)
  // and waits for Rohan's approval (pricing-data.ts seedRateEvents), so the agreement waits too.
  {
    id: "new-3",
    startedAt: "2026-11-09T15:00",
    by: "kavya",
    step1: {
      clients: ["Ritu Bhandari"],
      email: "ritu.bhandari@example.com",
      phone: "+91 99860 41207",
      address: "Jakkur Main Road, Bengaluru 560064",
      layout: "JLV",
      plotNo: "14",
      maps: mapsLink(13.078, 77.606),
      lat: 13.078,
      lng: 77.606,
      plotPerimeter: 200,
      underWay: false,
    },
    step2: {
      category: "city-villa",
      specId: "cb8",
      plotArea: 2400,
      area: 2600,
      rate: 2450,
      addOns: [],
      partB: [
        { id: "compound", name: "Compound wall, gate and setback works", amount: 700000 },
        { id: "sump", name: "Underground sump", amount: 150000 },
      ],
    },
  },
];

// ---- Emails (only ever shown as previews) ----

export const emailRules: { event: string; to: string }[] = [
  { event: "A team member posts in the thread", to: "The client only. Client posts send no email." },
  { event: "New design version or specification package", to: "The client" },
  { event: "Client approves or asks for changes on a design", to: "The Project Head and the uploading architect" },
  { event: "Payment raised", to: "The client" },
  { event: "Client accepts a stage or approves a payment", to: "The Project Head and the accountant" },
  { event: "Material request raised", to: "Procurement for that site and the procurement lead, with the project code, stage, engineer, material and quantity" },
  { event: "Instalment received", to: "The site's engineers and the Project Manager: the stage it opens is open" },
  { event: "Stage marked complete", to: "The Project Head and the accountant: the next instalment is due" },
  { event: "Weekly site photos posted", to: "The client" },
  { event: "Saturday morning: weekly site photos due", to: "The site's engineers. The Project Manager when a week is missed" },
  { event: "Cost revision raised", to: "Everyone on the project, client included" },
  { event: "Rate below the spec sheet, or revised pricing, for approval", to: "The Business Head" },
  { event: "Revised pricing sent", to: "The client" },
  { event: "Cost revision or revised pricing approved", to: "The Project Head, procurement lead, accountant and admin" },
  { event: "Schedule change proposed", to: "The client" },
  { event: "Client asks for a change or more hours, inside a stage", to: "The Project Head" },
  { event: "Hours added", to: "The client and the accountant" },
  { event: "Invite", to: "The client" },
];

// ---- Events: the append-only record of everything done in this tab ----

/** One material on a stage's list: the catalogue item, its size and unit (site-data.ts presets). */
export type StageMaterialLine = {
  material: string;
  sub: string;
  unit: CatalogueUnit;
  /** Which of the stage's two lists (Poetry, 19 Dec): its Regular materials, or the Add-ons every stage offers. Missing means regular. */
  section?: "regular" | "addon";
};

type At = { projectId: ProjectId; n: number };

/** A project's team as the Team step (step 4) holds it. */
export type TeamPick = {
  poc: PersonId;
  head: PersonId;
  architects: PersonId[];
  engineers: PersonId[];
  procurement: PersonId[];
  /** The house's Project Manager (Poetry, 19 Dec): he runs its site and checks its orders. */
  manager?: PersonId;
};

/** The parts of a team a confirmation may change, as the record names them. */
export type TeamField = "poc" | "head" | "architects" | "engineers" | "manager" | "procurement" | "hours";

/** The team and hours a workspace opened with when the Team step was not saved, and why each was picked. */
export type SuggestedTeamRecord = {
  team: TeamPick;
  credits: { before: number; during: number };
  /** One short reason per pick: "Fewest projects: 2", "Made the draft", "Procurement lead", "Usual hours". */
  reasons: Partial<Record<TeamField, string>>;
};

/** What a client can correct on her "Check your details" task. */
export type ClientDetailField = "name" | "phone" | "email" | "address";

/** Where the first design meeting is held. */
export type MeetingMode = "office" | "video";

/**
 * One file a client sent for a document: its name, size in bytes, MIME type and day, and for a
 * photo a small JPEG data URL (client-start.ts prepareDocumentFile). A PDF keeps no content here.
 */
export type ClientDocumentFile = {
  id: string;
  name: string;
  size: number;
  type: string;
  thumb?: string;
};

/**
 * What a catalogue change does, for the derivation to apply. Writers give it beside the
 * record's sentence; an event without it is read back from the sentence's fixed words.
 */
export type CatalogueEdit =
  | { op: "add-item"; name: string; unit: CatalogueUnit }
  | { op: "add-sub"; itemId: string; sub: string }
  | { op: "rename-item"; itemId: string; to: string }
  | { op: "rename-sub"; itemId: string; from: string; to: string };

/** What a deletion strikes, for the derivation to apply. Without it the `what` words are read. */
export type DeletedTarget =
  | { kind: "catalogue-item"; itemId: string }
  | { kind: "catalogue-sub"; itemId: string; sub: string }
  | { kind: "vendor"; vendorId: string }
  | { kind: "bill"; billId: string };

type EventBody =
  | {
      kind: "request.raised";
      no: string;
      projectId: ProjectId;
      n: number;
      neededBy: string;
      lines: RequestLine[];
      queued?: boolean;
      /** The site task the material is for. */
      taskId?: string;
      /** Ordered from the open stage's own material list. `n` is that stage. */
      fromStage?: boolean;
      /** The site's note for the Project Manager and procurement. */
      note?: string;
      /**
       * Raised by the house's Project Manager, so it counts as checked from the start (Poetry,
       * 19 Dec). Decided when it is raised (the store sets it), never worked out again later.
       */
      checked?: boolean;
    }
  | { kind: "request.sent"; no: string }
  | { kind: "request.seen"; no: string }
  /**
   * The house's Project Manager checked a site engineer's request (Poetry, 19 Dec): with the
   * quantities he changed (`lines`, by line id), and a note. Only then does procurement see it.
   */
  | { kind: "request.approved"; no: string; lines?: { lineId: string; qty: number }[]; note?: string }
  /** The house's Project Manager sent a request back with a note. Final: the engineer raises a new one. */
  | { kind: "request.returned"; no: string; note: string }
  /** The raiser or the house's Project Manager chased an approved request procurement has not ordered (escalation rule in firm.ts). */
  | { kind: "request.escalated"; no: string; note?: string }
  | { kind: "po.linked"; po: PoSeed }
  | {
      kind: "request.delivered";
      no: string;
      /** The order received (audit F15); none in older records: every order written by then. */
      po?: string;
      /** How much came, by line id ("50 ordered, 40 delivered"); omitted means in full. */
      lines?: { lineId: string; qty: number }[];
    }
  /** A person signed in to the portal in this tab (Poetry, 19 Dec: logins tracked). `by` is the person. */
  | { kind: "signed-in"; account: string }
  /** A person signed out in this tab. `by` is the person. */
  | { kind: "signed-out"; account: string }
  | ({ kind: "stage.done"; note: string; photos: PhotoKind[] } & At)
  /** The Project Manager reopens a stage marked complete by slip, before the next letter is raised (audit F39): the stage.done before it no longer counts. */
  | ({ kind: "stage.reopened"; note: string } & At)
  /**
   * Procurement's green signal (Poetry, 19 Dec): instalment n is in full, so stage n may start on
   * site. By the procurement lead or one of the house's procurement team (firm.mayGiveSignal).
   */
  | ({ kind: "stage.cleared" } & At)
  | ({ kind: "payment.raised"; letterNo: string } & At)
  | ({ kind: "stage.accepted" } & At)
  | ({ kind: "payment.approved"; note?: string } & At)
  | { kind: "receipt.recorded"; receipt: Receipt }
  | ({ kind: "bill.entered"; vendorId: string; poNo?: string; billNo: string; amount: number; gst: number; on: string } & At)
  | {
      kind: "revision.raised";
      projectId: ProjectId;
      item: string;
      amount: number;
      days: number;
      specSheet: string;
      lands: { n: number; amount: number }[];
      heldUntil: string;
      fromRequest?: string;
    }
  | ({ kind: "schedule.proposed"; parts: [number, number]; reason: string } & At)
  | ({ kind: "schedule.decided"; status: "approved" | "changes-asked"; comment?: string } & At)
  | ({ kind: "milestone.revised"; from: string; to: string; reason: string } & At)
  /** Older screens' approval of the cottage's revised pricing: read as revised-pricing.approved. */
  | { kind: "estimate.approved"; projectId: "iyer-cottage"; note?: string }
  /** Older screens' approval of the cottage's new schedule: read as revised-pricing.schedule-approved. */
  | { kind: "cottage-schedule.approved" }
  | { kind: "credits.requested"; projectId: ProjectId; hours: number }
  | { kind: "credits.added"; addition: CreditAddition }
  | { kind: "credits.edited"; projectId: ProjectId; pool: "before" | "during"; from: number; to: number; reason: string }
  | { kind: "time.logged"; entry: TimeEntry }
  | { kind: "task.assigned"; task: TaskSeed }
  | { kind: "task.submitted" | "task.accepted" | "task.sent-back"; taskId: string; note?: string }
  | {
      kind: "design.uploaded";
      projectId: ProjectId;
      designId: string;
      version: number;
      note: string;
      neededBefore?: string;
      files: string[];
    }
  // The client's own decisions on designs and changes, kept for the log and the thread.
  | { kind: "design.decided"; projectId: ProjectId; designId: string; version: number; status: DesignStatus; comment?: string }
  | { kind: "change.decided"; projectId: ProjectId; changeId: string; status: ChangeStatus; comment?: string }
  | { kind: "post.added"; post: Post }
  | { kind: "draft.saved"; draftId: DraftId; step: 1 | 2 | 3 | 4; data: Record<string, unknown> }
  | {
      kind: "workspace.opened";
      draftId: DraftId;
      projectId: ProjectId;
      /** The project's name and clients as opened, so the record can name a project the seed does not have. */
      name?: string;
      clients?: string[];
      /**
       * A draft "already being built": the drawings whose site work is in a stage already built
       * (drawing template item ids), issued before the portal, as a running project brings them.
       */
      issuedDrawings?: string[];
      /**
       * Opened before the Team step was saved (step 4 is optional): the team and hours the
       * portal suggested (onboard-suggest.ts), with a short reason each. The project carries them
       * as "Team suggested" until the Head Architect (or the admin) confirms or changes them.
       */
      suggested?: SuggestedTeamRecord;
    }
  // ---- Getting a new client started (onboard.ts, client-start.ts) ----
  /** The Head Architect (or the admin) confirms a suggested team as it is, or with the changes in `team` and `credits`. */
  | { kind: "team.confirmed"; projectId: ProjectId; team?: TeamPick; credits?: { before: number; during: number }; changed?: TeamField[] }
  /** A client who has not signed in was reminded (Remind on WhatsApp). */
  | { kind: "invite.reminded"; personId: PersonId; token: string; projectId?: ProjectId; via: "whatsapp" }
  /** The client says her name, phone, email and site address are right. */
  | { kind: "client.details-confirmed"; projectId: ProjectId; personId: PersonId }
  /** BD or the admin adds the email of an owner the house opened without one; her sign-in and invite follow. */
  | { kind: "owner.email-added"; projectId: ProjectId; owner: string; email: string }
  /** The client corrected her details; `from` keeps what they were. */
  | {
      kind: "client.details-changed";
      projectId: ProjectId;
      personId: PersonId;
      patch: Partial<Record<ClientDetailField, string>>;
      from: Partial<Record<ClientDetailField, string>>;
    }
  /** The client asks for her first design meeting at one of the offered slots ("2026-12-15T11:00"). */
  | { kind: "meeting.requested"; projectId: ProjectId; meetingId: string; slot: string; mode: MeetingMode }
  /** The Project Head (else the point of contact, or the admin) confirms the time asked for. */
  | { kind: "meeting.confirmed"; projectId: ProjectId; meetingId: string }
  /** They pick another slot instead: it counts as confirmed. */
  | { kind: "meeting.moved"; projectId: ProjectId; meetingId: string; slot: string; mode?: MeetingMode }
  /** The client sent one file for a document Poetry needs (DOCUMENTS_WE_NEED). */
  | { kind: "document.uploaded"; projectId: ProjectId; docId: string; file: ClientDocumentFile }
  /** The client took a file back. */
  | { kind: "document.removed"; projectId: ProjectId; docId: string; fileId: string }
  /** The invite sent again: a project's client (older screens), or one person's invite. */
  | { kind: "invite.resent"; projectId?: ProjectId; personId?: PersonId; token?: string }
  /** An invite link made for a person (a client per owner when the workspace opens, staff when added). */
  | { kind: "invite.created"; token: string; personId: PersonId; signInId: string; projectId?: ProjectId }
  /** A new onboarding draft: "+ New client", or a lead's sign-up paid. */
  | { kind: "draft.created"; draftId: DraftId; prospectId?: string }
  /** A new client's draft started by mistake or not going ahead, discarded before it opened. */
  | { kind: "draft.discarded"; draftId: DraftId; reason: string }
  /**
   * A project already being built, brought into the portal with its opening balances: earlier
   * stages done and paid, instalments received, spend so far and drawings already issued.
   */
  | { kind: "project.added"; project: ProjectSeed; receipts: Receipt[]; issuedDrawings: string[] }
  /** Who holds a post (the admin, on People). The Project Manager's may have several holders. */
  | { kind: "posts.set"; post: PostId; people: PersonId[]; reason?: string }
  /** A project type's material list for one construction stage (Setup > Stage materials). Projects opened later take it. */
  | { kind: "stage-materials.set"; category: CategoryId; n: number; lines: StageMaterialLine[]; reason?: string }
  /** The admin looked over a "Get Poetry ready" line and marked it done (lib/clean-start.ts readiness). */
  | { kind: "setup.checked"; key: string }
  /** `projects`: the projects the person is put on (onto the team their role works in). */
  | { kind: "person.added"; person: Person; change: string; reason: string; projects?: ProjectId[] }
  | {
      kind: "person.changed";
      person: PersonId;
      change: string;
      reason: string;
      patch?: Partial<Pick<Person, "role" | "senior" | "title" | "active" | "lead" | "teams">>;
    }
  | { kind: "access.given"; personId: PersonId; access: "finance"; scope: ProjectId[] | "all"; reason: string }
  | { kind: "head.changed"; projectId: ProjectId; from: PersonId; to: PersonId; reason: string }
  | { kind: "member.added"; team: "Studio" | "Site" | "Procurement"; personId: PersonId; sites: ProjectId[] }
  /**
   * A person's open work handed to someone else by name (People > Deactivate): the tasks they
   * were doing, the tasks waiting on their review, the site instructions sent to them, and the
   * houses that named them Project Manager. Teams, posts and leads move by their own events.
   */
  | {
      kind: "work.passed";
      from: PersonId;
      to: PersonId;
      tasks?: string[];
      reviews?: string[];
      instructions?: string[];
      managing?: ProjectId[];
      reason?: string;
    }
  | { kind: "vendor.added"; vendor: Vendor }
  /** The areas a vendor serves, changed on the Vendors page (the procurement lead or the accountant). */
  | { kind: "vendor.areas-set"; vendorId: string; areas: string[] }
  | { kind: "catalogue.changed"; change: string; reason?: string; edit?: CatalogueEdit }
  /** `template` is the whole template after the change, Part B included. */
  | { kind: "template.changed"; templateId: CategoryId; change: string; template?: Template }
  | { kind: "record.deleted"; what: string; reason: string; target?: DeletedTarget }
  // ---- Payment gating: locked -> demand letter raised (payment.raised) -> payment made
  // (payment.client-paid) -> payment received (receipt.recorded). ----
  /** The client says the money has gone; `ref` is an optional UTR or cheque number. */
  | ({ kind: "payment.client-paid"; ref?: string } & At)
  /** The client asks Poetry for the demand letter of a stage whose work is done. */
  | ({ kind: "letter.requested" } & At)
  // ---- Design stage items ----
  /** The client opened a design item; marks that version viewed. */
  | { kind: "design.viewed"; projectId: ProjectId; designId: string; version: number }
  // ---- Chat ----
  /** Someone opened the project thread; posts from the other side before it count as read. */
  | { kind: "thread.read"; projectId: ProjectId }
  // ---- Site tasks ----
  | { kind: "site-task.progress"; projectId: ProjectId; taskId: string; percent: number; stepsDone?: number; note?: string }
  | {
      kind: "work-order.requested";
      projectId: ProjectId;
      taskId: string;
      /** "Tiling crew". */
      trade: string;
      days: number;
      startOn: string;
      note?: string;
    }
  | { kind: "work-order.booked"; projectId: ProjectId; workOrderId: string; crew?: string }
  /** Older screens' "sent to site": read as an upload (drawing.uploaded); the engineer still receives it in the app. */
  | { kind: "drawing.sent"; projectId: ProjectId; drawingId: string; file?: string }
  // ---- Project plans (workflow-plan.ts) ----
  /** The admin generated (or re-generated) a project's plan from the workflow template. */
  | { kind: "plan.generated"; projectId: ProjectId; preStart: string; constructionStart?: string }
  /** The admin gave a plan task to someone else. `taskId` is the template task id ("m4-ff-blocks"). */
  | { kind: "plan.task-assigned"; projectId: ProjectId; taskId: string; to: PersonId; from?: PersonId; reason?: string }
  // ---- Prospects, client requests and fees, client feedback, architects on a project, pictures (bd-data.ts) ----
  | DeskEventBody
  // ---- Spec sheets and revised pricing (pricing-data.ts) ----
  | PricingEventBody
  // ---- Drawings: uploads, receipts, flags and the admin's lists (drawing-data.ts) ----
  | DrawingEventBody
  | SiteEventBody
  // ---- Client changes on site and instructions to site (change-data.ts) ----
  | SiteChangeEventBody
  | InstructionEventBody
  // ---- After stage 10: the final inspection and the handover (close-out.ts) ----
  | CloseOutEventBody;

/**
 * One entry in the record. `id` is "e1", "e2", ... in order; `at` comes from stampNow(). `via`
 * is the admin when she recorded it from the screen of `by` ("Viewing Prakash's screen"), so the
 * record says who really pressed (F53).
 */
export type FirmEvent = EventBody & { id: string; at: string; by: PersonId; via?: PersonId };

/** What a writer passes: the event without its id and time, which the store adds. */
export type NewEvent = EventBody & { by: PersonId; via?: PersonId };
