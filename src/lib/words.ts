/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { formatShortDate, inr } from "./format";
import { STAGE_LABELS } from "./site-data";

// One glossary for everything a person reads: screens, page titles, demand letters, emails,
// log lines and chips (Poetry, step 1 of the clean-up). Internal type and variable names may
// keep older words ("milestone", "PO uploaded"); what is shown goes through here.
//
//   Building work   "Stage 1" to "Stage 10" (STAGE_LABELS in site-data.ts names each one).
//                   Never "Milestone", "M4", "Pre", "Payment stages", "P1–P8" or week codes.
//   Money           "Sign-up", then "Instalment 1" to "Instalment 10"; instalment n opens stage n.
//   Drawings        Schedule groups are named by when they are needed: "Before stage 1".
//   Price           "Contract value" (as signed, before GST), "Net cost" (contract value plus
//                   approved changes, before GST), "Total with GST" (what the client pays).
//   Lists           "Waiting on you" (staff), "Next for you" (client), "Running late" (projects).
//   Requests        New, Seen, PO sent, Delivered (and "PO in part" only where it applies).
//   Progress        "42% complete" for the whole project; a stage's own figure always names
//                   its stage: "Stage 4: 55%".

// ---- Stages and instalments ----

/** The construction stages, 1 to 10. */
const STAGE_COUNT = 10;

/** "Stage 4". */
export function stageName(n: number): string {
  return `Stage ${n}`;
}

/** A stage's work by its one name: "First floor block work". "" for a number outside 1 to 10. */
function stageWork(n: number): string {
  return STAGE_LABELS[n] ?? "";
}

/** "Stage 4 · First floor block work", or "Stage 4" when the work has no label. */
export function stageTitle(n: number, work: string = stageWork(n)): string {
  return work ? `${stageName(n)} · ${work}` : stageName(n);
}

/** One stage's own figure, always with its stage: "Stage 4: 55%". */
export function stageFigure(n: number, percent: number): string {
  return `${stageName(n)}: ${Math.round(percent)}%`;
}

/** "Sign-up" for 0, else "Instalment 5". */
export function instalmentName(n: number): string {
  return n === 0 ? "Sign-up" : `Instalment ${n}`;
}

/** What an instalment opens: "Opens stage 5"; "" for the sign-up. Instalment n opens stage n. */
export function instalmentOpens(n: number): string {
  return n >= 1 && n <= STAGE_COUNT ? `Opens stage ${n}` : "";
}

/** "Instalment 5 · opens stage 5", or "Sign-up". */
export function instalmentTitle(n: number): string {
  const opens = instalmentOpens(n);
  return opens ? `${instalmentName(n)} · ${opens.charAt(0).toLowerCase()}${opens.slice(1)}` : instalmentName(n);
}

/**
 * Money received against an instalment that is not yet paid in full, with GST, said the same way
 * on every screen (14 Dec): "₹2,50,000 received, ₹1,48,840 left". "" when nothing is in, or all of it.
 */
export function receivedLeftWords(received: number, total: number): string {
  if (!(received > 0) || received >= total) return "";
  return `${inr(received)} received, ${inr(total - received)} left`;
}

/**
 * How many instalments are paid, the sign-up said apart: "Sign-up + 4 of 10 paid", "Sign-up paid",
 * "Nothing paid yet". With nothing paid in full but money in against one (a booking token), `part`
 * says so instead: "Sign-up · ₹2,50,000 received, ₹1,48,840 left".
 */
export function instalmentsPaidWords(signUpPaid: boolean, paidOfTen: number, part = ""): string {
  if (!signUpPaid && paidOfTen === 0 && part) return part;
  if (!signUpPaid && paidOfTen === 0) return "Nothing paid yet";
  if (paidOfTen === 0) return "Sign-up paid";
  return `${signUpPaid ? "Sign-up + " : ""}${paidOfTen} of ${STAGE_COUNT} paid`;
}

/** A drawing schedule group, by when it is needed: "Before stage 1". */
export function drawingGroupName(stage: number): string {
  return `Before stage ${stage}`;
}

/**
 * Dates instead of week codes: "16 Nov – 13 Dec", or one date when both ends are the same day.
 * A range that runs into another year names both years ("16 Aug 2026 – 17 Jul 2027"), so it never
 * reads backwards (F68).
 */
export function dateRangeWords(from: string, to: string): string {
  const a = formatShortDate(from);
  const b = formatShortDate(to);
  if (a === b) return a;
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${a} ${from.slice(0, 4)} – ${b} ${to.slice(0, 4)}`;
  return `${a} – ${b}`;
}

/**
 * A template stage's length without week codes, for Setup's workflow (a template has no dates):
 * "4 weeks", "1 week". On a project, say its dates instead (dateRangeWords).
 */
export function weeksSpanWords(fromWeek: number, toWeek: number): string {
  const n = Math.max(1, toWeek - fromWeek + 1);
  return `${n} ${n === 1 ? "week" : "weeks"}`;
}

// ---- Price ----

/** The price terms, one name each. */
export const PRICE_WORDS = {
  /** As signed, before GST. Never changes. */
  contract: "Contract value",
  /** Contract value plus approved changes, before GST: what the instalments follow. */
  net: "Net cost",
  /** What the client pays. */
  total: "Total with GST",
  beforeGst: "before GST",
  withGst: "with GST",
  /** The parts of the Estimate tab's one box. */
  house: "House",
  changes: "Changes",
  around: "Around the house",
  clientPays: "Client pays",
} as const;

// ---- Lists ----

export const LIST_WORDS = {
  /** A staff person's rows. */
  staff: "Waiting on you",
  /** The client's rows. */
  client: "Next for you",
  /** Projects with a problem. */
  late: "Running late",
} as const;

/** A staff headline over the rows waiting on a person: "7 waiting on you, Rohan", or "All clear, Rohan". */
export function waitingHeadline(count: number, first: string): string {
  const name = first ? `, ${first}` : "";
  return count > 0 ? `${count} waiting on you${name}` : `All clear${name}`;
}

/** The chip beside it: "2 urgent", or "" with none. Count the urgent rows of the list it sits on. */
export function urgentWords(urgent: number): string {
  return urgent > 0 ? `${urgent} urgent` : "";
}

/** Business development's Projects headline (new leads and follow-ups, not "waiting"): "7 leads and follow-ups, Rohan". */
export function leadsHeadline(newLeads: number, followUps: number, first: string): string {
  const name = first ? `, ${first}` : "";
  const n = newLeads + followUps;
  if (n === 0) return `No new leads${name}`;
  if (followUps === 0) return `${newLeads} new ${newLeads === 1 ? "lead" : "leads"}${name}`;
  if (newLeads === 0) return `${followUps} ${followUps === 1 ? "follow-up" : "follow-ups"}${name}`;
  return `${n} leads and follow-ups${name}`;
}

/** The line under it: "5 new · 2 follow-ups", or "". */
export function leadsSplitWords(newLeads: number, followUps: number): string {
  const parts = [newLeads > 0 ? `${newLeads} new` : "", followUps > 0 ? `${followUps} ${followUps === 1 ? "follow-up" : "follow-ups"}` : ""];
  return parts.filter(Boolean).join(" · ");
}

/** A business executive's approvals folded to one line: "2 with Rohan · 1 approved", "1 declined", "1 returned". "" with none. */
export function approvalsFoldLine(counts: { waiting: number; approved: number; declined: number; returned?: number }, headFirst: string): string {
  const parts = [
    counts.declined > 0 ? `${counts.declined} declined` : "",
    (counts.returned ?? 0) > 0 ? `${counts.returned} returned` : "",
    counts.waiting > 0 ? `${counts.waiting} with ${headFirst || "the Business Head"}` : "",
    counts.approved > 0 ? `${counts.approved} approved` : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

// ---- Days and hours ----
// Always the word, never "4 d" or "12 h" (audit F48): "1 day", "4 days", "2.5 days", "1 hour".

/** A figure with at most one decimal, no trailing ".0": "2.5", "3". */
function figure(n: number): string {
  return Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toString();
}

/** "1 day", "4 days", "2.5 days". */
export function daysText(days: number): string {
  return `${figure(days)} ${Math.abs(days) === 1 ? "day" : "days"}`;
}

/** "1 hour", "12 hours", "2.5 hours". */
export function hoursText(hours: number): string {
  return `${figure(hours)} ${Math.abs(hours) === 1 ? "hour" : "hours"}`;
}

/** "4 days late". */
export function daysLateText(days: number): string {
  return `${daysText(days)} late`;
}

/** A catalogue unit as it is read: the catalogue's "nos" (numbers) reads "pieces"; every other unit as it is. */
export function unitWords(unit: string): string {
  return unit === "nos" ? "pieces" : unit;
}

/** A material request's number as the site reads it: "Request 0141" for "MR-2026-0141" (F48, F54). */
export function requestShortName(no: string): string {
  return no.replace(/^MR-\d{4}-/, "Request ");
}

// ---- Progress ----

/** The whole project's figure, the same word for staff and client: "42% complete". */
export function completeWords(percent: number): string {
  return `${Math.round(percent)}% complete`;
}

// ---- Material requests ----

/** The request's status as a person reads it. The internal value "PO uploaded" reads "PO sent". */
export const REQUEST_STATUS_WORDS = {
  "With PM": "With the Project Manager",
  "Sent back": "Sent back",
  New: "New",
  Seen: "Seen",
  "PO in part": "PO in part",
  "PO uploaded": "PO sent",
  Delivered: "Delivered",
} as const;

/** "PO sent" for "PO uploaded"; every other status as it is. */
export function requestStatusWords(status: keyof typeof REQUEST_STATUS_WORDS | string): string {
  return (REQUEST_STATUS_WORDS as Record<string, string>)[status] ?? status;
}

// ---- Areas, roles and people ----

/** The finance area, as a heading, a page title or a list of teams. */
export const FINANCE_AREA = "Procurement and accounts";

/** The groups People lists the staff under. */
export type PeopleGroup = "Business development" | "Architects" | "Site" | "Procurement" | "Accounts" | "Admin";

export const PEOPLE_GROUPS: PeopleGroup[] = ["Business development", "Architects", "Site", "Procurement", "Accounts", "Admin"];

/** Who a demo person is, for guide text that must not name demo people: "the Business Head". */
export function roleWordsFor(post: "businessHead" | "headArchitect" | "projectManager" | "procurementLead" | "accountant" | "admin"): string {
  return {
    businessHead: "the Business Head",
    headArchitect: "the Head Architect",
    projectManager: "the Project Manager",
    procurementLead: "the procurement lead",
    accountant: "the accountant",
    admin: "the admin",
  }[post];
}
