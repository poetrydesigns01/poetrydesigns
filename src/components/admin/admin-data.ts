/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { TODAY } from "@/lib/demo-data";
import type { CatalogueLine, Firm, ProjectView, StampView } from "@/lib/firm";
import type {
  CatalogueUnit,
  FirmEvent,
  Person,
  PersonId,
  ProjectId,
  StaffRole,
  Template,
} from "@/lib/firm-data";
import { WEEK } from "@/lib/firm-data";
import { datePart, formatDate, formatShortDate, inr } from "@/lib/format";
import { FINANCE_AREA } from "@/lib/words";

// The admin's view of the firm, worked out from the same store as every other screen. The
// record keeps admin changes as plain sentences ("Added '4 inch' to Solid blocks in the
// catalogue."), written here in one place; each is recorded beside the structured change
// the firm applies, so every role reads the catalogue, templates and people as they stand.

type Ev<K extends FirmEvent["kind"]> = Extract<FirmEvent, { kind: K }>;

function eventsOf<K extends FirmEvent["kind"]>(events: FirmEvent[], kind: K): Ev<K>[] {
  return events.filter((e): e is Ev<K> => e.kind === kind);
}

/** Who struck a line out, when, and why. */
type Struck = { at: string; by: PersonId; reason: string };

// ---- Projects and money ----

/** A date as the record says it: "10 Nov", or "10 Nov 2025" when it is from another year. */
export function dayWords(iso: string): string {
  const day = datePart(iso);
  return day.slice(0, 4) === TODAY.slice(0, 4) ? formatShortDate(day) : formatDate(day);
}

/** A project's stage as the staff screens show it: "Stage 4" rather than "Building, stage 4". */
export function stageChip(p: Pick<ProjectView, "stageWords">): string {
  return p.stageWords.replace(/^Building, (milestone|stage) /i, "Stage ").replace(/^In design, /i, "");
}

// ---- People ----

export const ROLE_GROUP: Record<Person["role"], string> = {
  bd: "Business development",
  architect: "Architects",
  // The Project Manager and the site engineers under him.
  site: "Site team",
  finance: FINANCE_AREA,
  admin: "Admin",
  client: "Clients",
};

export const STAFF_ROLES: StaffRole[] = ["bd", "architect", "site", "finance", "admin"];

/** The team a role works in. */
export const ROLE_TEAM: Record<StaffRole, string> = {
  bd: "Business development",
  architect: "Studio",
  site: "Site",
  finance: "Procurement",
  admin: "Admin",
};

/** The record's words for a change of role. */
export function roleChangeWords(name: string, from: Person["role"], to: StaffRole): string {
  return `Moved ${name} from ${ROLE_GROUP[from]} to ${ROLE_GROUP[to]}.`;
}

export type PersonView = Person & {
  /** Projects worked on, with the Project Head flag. */
  projects: { id: ProjectId; name: string; head: boolean; poc: boolean }[];
  /** Projects this person opened, for business development. */
  onboarded: number;
  stamps: StampView[];
};

/** The words a change leaves on a person's row. */
function changeStampWords(change: string): string {
  if (change.startsWith("Moved ")) return "Role changed";
  if (change.startsWith("Deactivated")) return "Deactivated";
  if (change.startsWith("Reactivated")) return "Reactivated";
  if (change.endsWith(" senior.")) return "Marked senior";
  if (change.endsWith(" junior.")) return "Marked junior";
  return "Changed";
}

/** Everyone, as the people page lays them out: with their projects and their stamps. Role moves are already in. */
export function peopleOf(firm: Firm, events: FirmEvent[]): PersonView[] {
  const live = firm.projects.filter((p) => p.phase !== "draft");
  return firm.people.map((person) => {
    const stamps: StampView[] = [];
    for (const e of events) {
      if (e.kind === "person.added" && e.person.id === person.id) stamps.push({ words: "Added", at: e.at, by: e.by });
      else if (e.kind === "person.changed" && e.person === person.id) {
        stamps.push({ words: changeStampWords(e.change), at: e.at, by: e.by });
      } else if (e.kind === "access.given" && e.personId === person.id)
        stamps.push({ words: "Finance access given", at: e.at, by: e.by });
      else if (e.kind === "head.changed" && e.to === person.id)
        stamps.push({
          words: `Made Project Head of ${firm.project(e.projectId)?.name ?? e.projectId}`,
          at: e.at,
          by: e.by,
        });
      else if (e.kind === "head.changed" && e.from === person.id)
        stamps.push({
          words: `No longer Project Head of ${firm.project(e.projectId)?.name ?? e.projectId}`,
          at: e.at,
          by: e.by,
        });
      else if (e.kind === "member.added" && e.personId === person.id)
        stamps.push({ words: `Added to ${e.team}`, at: e.at, by: e.by });
    }
    const projects = live
      .filter((p) => {
        const t = p.team;
        return (
          t.poc === person.id ||
          t.head === person.id ||
          t.architects.includes(person.id) ||
          t.engineers.includes(person.id) ||
          t.procurement.includes(person.id) ||
          (person.role === "client" && p.clientEmail === person.email)
        );
      })
      .map((p) => ({ id: p.id, name: p.name, head: p.team.head === person.id, poc: p.team.poc === person.id }));
    // Meera and Arjun share both houses.
    const clientProjects =
      person.role === "client" && projects.length === 0 && (person.id === "meera" || person.id === "arjun")
        ? live
            .filter((p) => p.id === "iyer" || p.id === "iyer-cottage")
            .map((p) => ({ id: p.id, name: p.name, head: false, poc: false }))
        : projects;
    const onboarded = live.filter((p) => p.onboardedBy === person.id).length;
    return { ...person, projects: clientProjects, onboarded, stamps: stamps.reverse() };
  });
}

// ---- The catalogue ----

export type CatalogueRow = {
  id: string;
  name: string;
  unit: CatalogueUnit;
  subs: { name: string; struck?: Struck }[];
  struck?: Struck;
};

export const UNITS: CatalogueUnit[] = ["bags", "kg", "cu ft", "nos", "sq ft", "lengths"];

export const catalogueWords = {
  addSub: (sub: string, item: string) => `Added '${sub}' to ${item} in the catalogue.`,
  addItem: (name: string, unit: CatalogueUnit) => `Added the material '${name}', counted in ${unit}, to the catalogue.`,
  renameSub: (from: string, to: string, item: string) => `Renamed '${from}' to '${to}' under ${item} in the catalogue.`,
  renameItem: (from: string, to: string) => `Renamed the material '${from}' to '${to}' in the catalogue.`,
  /** For record.deleted: "Deleted '4 inch' from Solid blocks in the catalogue." */
  deleteSub: (sub: string, item: string) => `'${sub}' from ${item} in the catalogue`,
  deleteItem: (name: string) => `the material '${name}' from the catalogue`,
};

/** The catalogue as the admin left it, struck lines kept, from the firm's own reading of it. */
export function catalogueRowsOf(all: CatalogueLine[]): CatalogueRow[] {
  return all.map((item) => ({
    id: item.id,
    name: item.name,
    unit: item.unit,
    subs: [
      ...item.subs.map((name) => ({ name })),
      ...item.deletedSubs.map((sub) => ({ name: sub.name, struck: sub.deleted })),
    ],
    struck: item.deleted,
  }));
}

// ---- Vendors ----

/** For record.deleted, in the seed's own words: "Deleted vendor 'Sri Laxmi Steel'." */
export function vendorWhat(name: string): string {
  return `vendor '${name}'`;
}

// ---- Category templates ----

export type TemplateView = Template & { changed?: { at: string; by: PersonId } };

/** No semicolons inside a changed value, so the record's sentence reads back cleanly. */
export function cleanValue(value: string): string {
  return value.replace(/[;']/g, ",").replace(/\s+/g, " ").trim();
}

/**
 * The record's sentence for a saved template: what changed, and nothing else.
 * "Changed the Farmhouse template: rate from ₹2,400 to ₹2,500 per sq ft; instalment 3 from 15% to 14%."
 */
export function templateChangeWords(before: Template, after: Template): string | null {
  const parts: string[] = [];
  if (before.ratePerSqFt !== after.ratePerSqFt)
    parts.push(`rate from ${inr(before.ratePerSqFt)} to ${inr(after.ratePerSqFt)} per sq ft`);
  for (const m of after.milestones) {
    const was = before.milestones.find((x) => x.n === m.n);
    if (!was) continue;
    if (was.name !== m.name) parts.push(`instalment ${m.n} named '${cleanValue(m.name)}'`);
    if (was.covers !== m.covers) parts.push(`instalment ${m.n} covers '${cleanValue(m.covers)}'`);
    if (was.percent !== m.percent) parts.push(`instalment ${m.n} from ${was.percent}% to ${m.percent}%`);
  }
  if (parts.length === 0) return null;
  return `Changed the ${after.name} template: ${parts.join("; ")}.`;
}

/** The templates as the firm holds them, each marked with its last change in this tab. */
export function templatesOf(base: Template[], events: FirmEvent[]): TemplateView[] {
  const views: TemplateView[] = base.map((t) => ({ ...t, milestones: t.milestones.map((m) => ({ ...m })) }));
  for (const e of eventsOf(events, "template.changed")) {
    const t = views.find((v) => v.id === e.templateId);
    if (t) t.changed = { at: e.at, by: e.by };
  }
  return views;
}

// ---- The record ----

export type LogFilter = "all" | "approvals" | "payments" | "materials" | "people" | "deletions";

/** Which of the log's action filters an entry falls under. */
export function logKinds(entry: { kind: string; action: string }): LogFilter[] {
  const a = entry.action;
  const kinds: LogFilter[] = [];
  if (entry.kind === "deleted") kinds.push("deletions");
  if (entry.kind === "client" || /^(Approved|Accepted)\b/.test(a)) kinds.push("approvals");
  if (/payment|letter|Recorded ₹|bill|hours|₹/i.test(a) && entry.kind !== "deleted") kinds.push("payments");
  if (/\b(MR|PO)-\d{4}-\d{4}\b/.test(a)) kinds.push("materials");
  if (
    /^(Gave|Made|Moved|Marked .+ (senior|junior)|Deactivated|Reactivated|Added (?!the material|vendor|'|\d)[A-Z])/.test(
      a,
    )
  )
    kinds.push("people");
  return kinds;
}

/** Whether a timestamp falls in this week (Monday 9 November on) or this month. */
export function inRange(at: string, range: "week" | "month" | "all"): boolean {
  if (range === "all") return true;
  const day = datePart(at);
  if (range === "month") return day.slice(0, 7) === TODAY.slice(0, 7);
  return day >= WEEK.from && day <= WEEK.to;
}
