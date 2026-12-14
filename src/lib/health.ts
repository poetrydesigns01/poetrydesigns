/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm } from "./firm";
import type { ProjectId } from "./firm-data";
import type { Tone } from "./portal";

// A project's health as one word and its reason (step 1, D4). Never "Healthy" for a project
// with a problem: the worst reason shows, in this order: Escalated, "n days late", Payment
// overdue, Thin margin; otherwise "On track". A draft reads "Onboarding" and a finished house
// "Handed over". Replaces healthOf() in components/admin/portfolio.ts and healthWords() in
// components/admin/admin-data.ts. Pure; today() only through the firm's own views.

/**
 * The margin below which a project is flagged "Thin margin", in percent of the work done.
 * A question for Poetry (draft question 9): 15% until they say otherwise.
 */
const THIN_MARGIN = 15;

type HealthReason = "escalated" | "late" | "payment-overdue" | "thin-margin" | "on-track" | "draft" | "handed-over";

export type ProjectHealth = {
  /** "Escalated", "3 days late", "Payment overdue", "Thin margin", "On track", "Onboarding", "Handed over". */
  words: string;
  tone: Tone;
  reason: HealthReason;
  /** One plain line on the reason: "Stage 4 is 3 days late", "Margin 7% of the work done (below 15%)". "" when on track. */
  detail: string;
  /** Every problem found, worst first: the first is `reason`. Empty when on track. */
  problems: HealthReason[];
};

const dayWords = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** The worst reason a project has, in D4's order. */
export function projectHealth(firm: Firm, projectId: ProjectId): ProjectHealth {
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return { words: "Onboarding", tone: "locked", reason: "draft", detail: "", problems: [] };
  if (p.phase === "handed-over") return { words: "Handed over", tone: "done", reason: "handed-over", detail: "", problems: [] };

  const found: { reason: HealthReason; words: string; detail: string }[] = [];

  // Escalated: a client request business development has open.
  const escalated = firm.clientRequests.filter((r) => r.projectId === projectId && r.escalation?.open);
  if (escalated.length > 0)
    found.push({ reason: "escalated", words: "Escalated", detail: escalated.length === 1 ? `${escalated[0].title}, escalated` : `${escalated.length} requests escalated` });

  // Late: the open stage past its days, or a task of the plan past its end (design work too).
  const open = firm.stageBoard(projectId)?.open ?? null;
  const stageLate = open?.late ? open.daysLate : 0;
  const tasksLate = (p.plan?.tasks ?? []).filter((t) => t.late && t.state !== "done" && t.state !== "locked" && t.track !== "payment");
  const taskDays = tasksLate.reduce((max, t) => Math.max(max, t.daysLate), 0);
  const days = Math.max(stageLate, taskDays);
  if (days > 0)
    found.push({
      reason: "late",
      words: `${dayWords(days)} late`,
      detail: stageLate >= taskDays && open ? `Stage ${open.n} is ${dayWords(stageLate)} late` : `${tasksLate.length === 1 ? "1 task" : `${tasksLate.length} tasks`} late`,
    });

  // Payment overdue: an instalment past its due date, not paid.
  const overdue = firm.payments(projectId).filter((s) => s.overdueDays > 0);
  if (overdue.length > 0)
    found.push({ reason: "payment-overdue", words: "Payment overdue", detail: `${overdue[0].instalmentLabel}, ${dayWords(overdue[0].overdueDays)} overdue` });

  // Thin margin: below THIN_MARGIN percent of the work done (a loss is thinner still).
  if (p.margin !== null && p.marginPercent !== null && p.marginPercent < THIN_MARGIN)
    found.push({
      reason: "thin-margin",
      words: "Thin margin",
      detail: p.margin < 0 ? `Costs above the work done (margin ${p.marginPercent}%)` : `Margin ${p.marginPercent}% of the work done (below ${THIN_MARGIN}%)`,
    });

  if (found.length === 0) return { words: "On track", tone: "done", reason: "on-track", detail: "", problems: [] };
  const worst = found[0];
  return { words: worst.words, tone: "late", reason: worst.reason, detail: worst.detail, problems: found.map((f) => f.reason) };
}

/** Worst first: the D4 order, then on track, then drafts and handed-over houses. For sorting a list of projects. */
export function healthRank(h: ProjectHealth): number {
  const order: HealthReason[] = ["escalated", "late", "payment-overdue", "thin-margin", "on-track", "draft", "handed-over"];
  return order.indexOf(h.reason);
}
