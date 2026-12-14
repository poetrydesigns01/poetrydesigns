/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { ACCOUNTS } from "@/lib/demo-accounts";
import type { Appraisal, ApprovalRecord } from "@/lib/desk";
import type { Person, PersonId } from "@/lib/firm-data";
import { addDays } from "@/lib/format";
import { FINANCE_AREA } from "@/lib/words";
import { today } from "@/lib/clock";

// The periods an appraisal can cover, who is appraised, and the orders the team table sorts
// by. The figures themselves come from firm.appraisal (lib/desk.ts).

export type PeriodId = "cycle" | "quarter" | "year";

type Period = { id: PeriodId; from: string; to: string; label: string };

/** The periods as of the tab's day; the cycle is the firm's (firm.appraisalPeriod), else the 90 days. */
function periods(cycle?: { from: string; to: string; label: string }): Period[] {
  return [
    { id: "cycle", from: cycle?.from || addDays(today(), -90), to: cycle?.to || today(), label: cycle?.label || "Last 90 days" },
    { id: "quarter", from: addDays(today(), -90), to: today(), label: "Last 90 days" },
    // India's financial year opens on 1 April.
    { id: "year", from: `${today().slice(0, 4)}-04-01`, to: today(), label: "Year to date" },
  ];
}

export const PERIOD_OPTIONS = periods().map((p) => ({ id: p.id, label: p.id === "cycle" ? "Cycle" : p.id === "quarter" ? "90 days" : "Year" }));

export function periodOf(id: string | null | undefined, cycle?: { from: string; to: string; label: string }): Period {
  const list = periods(cycle);
  return list.find((p) => p.id === id) ?? list[0];
}

/** Everyone on the staff but the admin, who appraises them. */
export function appraised(people: Person[]): Person[] {
  return people.filter((p) => p.role !== "client" && p.role !== "admin");
}

/**
 * The staff ids the report route builds ahead: the staff who can sign in (both datasets keep
 * them), but the admin. Anyone else, someone added under People included, opens on demand.
 */
export const APPRAISED_IDS: PersonId[] = ACCOUNTS.filter((a) => a.role !== "client" && a.role !== "admin").map((a) => a.person);

export type TeamSort = "delay" | "overdue" | "handled" | "name";

export const TEAM_SORTS: { id: TeamSort; label: string }[] = [
  { id: "delay", label: "Delay" },
  { id: "overdue", label: "Overdue" },
  { id: "handled", label: "Handled" },
  { id: "name", label: "A to Z" },
];

export function sortTeam(rows: Appraisal[], sort: TeamSort): Appraisal[] {
  const by = (a: Appraisal, b: Appraisal) => a.name.localeCompare(b.name);
  return [...rows].sort((a, b) => {
    if (sort === "delay") return (b.approvals.avgDelayDays ?? -1) - (a.approvals.avgDelayDays ?? -1) || by(a, b);
    if (sort === "overdue") return b.overdueNow - a.overdueNow || b.pending.oldestDays - a.pending.oldestDays || by(a, b);
    if (sort === "handled") return b.approvals.handled - a.approvals.handled || by(a, b);
    return by(a, b);
  });
}

/** "2.5 d", "–". */
export function daysWords(days: number | null | undefined): string {
  if (days === null || days === undefined) return "–";
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}

/** An answer slower than this many days reads in brick. */
export const SLOW_DAYS = 5;

export const KIND_WORDS: Record<ApprovalRecord["kind"], string> = {
  request: "Client request",
  fee: "Fee billed",
  escalation: "Escalation",
  letter: "Demand letter",
  material: "Material request",
  receipt: "Payment confirmed",
  review: "Task review",
  invite: "Invitation",
};

export const ROLE_WORDS: Record<Person["role"], string> = {
  client: "Client",
  bd: "Business development",
  architect: "Architect",
  // The team: a person's own title says Project Manager or Project engineer.
  site: "Site team",
  finance: FINANCE_AREA,
  admin: "Admin",
};
