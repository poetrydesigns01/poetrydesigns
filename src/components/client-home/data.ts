/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { clientNext, clientProgress, type ClientNextItem } from "@/lib/client-next";
import { useFirm, useProjection } from "@/lib/demo-store";
import { paidSummary } from "@/lib/money";
import type { SiteStageView, TimelineStage, TimelineView } from "@/lib/portal";

// Everything the client home and timeline read, worked out once from the firm. The client
// only ever sees her own house, so the project is fixed. "Next for you" and the tab badges
// come from one list (clientNext), so they always count the same rows, and another house of
// hers never shows here. The whole-house figure is the one staff cards show (clientProgress).

export const PROJECT = "iyer" as const;

/** The client these pages are for: what she may see of her own house is asked in her name. */
export const CLIENT = "meera" as const;

/** One row of "Next for you": the next payment first while an instalment is due. */
export type NextAction = ClientNextItem;

/** A task of the stage in hand, as the home shows it under the house. */
type ProgressTask = {
  id: string;
  title: string;
  percent: number;
  state: "not-started" | "in-progress" | "done";
  /** A selection the client still has to approve. */
  waitingForClient: boolean;
};

export type Progress = {
  /** The construction stage in hand (1 to 10), or null before construction and after it. */
  milestone: number | null;
  /** "Stage 4", or the workflow stage before construction ("Final Approval & Mobilization"). */
  label: string;
  /** Plain words: "First floor block work". */
  stageName: string;
  /** Stages finished, 0 to 10. */
  done: number;
  /** The whole house, the same figure as every staff card (firm.projectProgressView). */
  percent: number;
  /** "42% complete". */
  completeWords: string;
  /** The stage in hand is due to start but waits for its instalment. */
  held: boolean;
  /** The instalment it waits for, when held. */
  heldBy: number | null;
  /** The stage's design and engineering tasks from the workflow. */
  tasks: ProgressTask[];
};

/** The construction stages on the plan, in order. */
function milestoneStages(timeline: TimelineView | null): TimelineStage[] {
  return (timeline?.stages ?? []).filter((s) => s.milestone !== null);
}

/**
 * The stage in hand and its tasks, with the whole-house figure passed in (clientProgress, the
 * same as staff cards), so the client never reads a second percentage for her house.
 */
export function progressOf(
  timeline: TimelineView | null,
  site: SiteStageView | null,
  whole: { percent: number; completeWords: string },
): Progress {
  const milestones = milestoneStages(timeline);

  // The stage in hand: the one being built, else the one due to start but held for its
  // instalment, else the stage the site has open (its instalment is in and the stage before is
  // complete, but no work is logged yet, so the plan still calls it to come), else (before
  // construction) the workflow stage under way.
  const inHand =
    milestones.find((s) => s.state === "current") ??
    milestones.find((s) => s.state === "held") ??
    (site && !site.locked ? milestones.find((s) => s.milestone === site.n && s.state !== "done") : undefined) ??
    null;
  const before = !inHand && milestones.every((s) => s.state !== "done");
  const preStage = before ? (timeline?.stages ?? []).find((s) => s.state === "current" || s.state === "held") : undefined;
  const allDone = milestones.length > 0 && milestones.every((s) => s.state === "done");
  const closing = allDone ? (timeline?.stages ?? []).find((s) => s.phase === "close-out" && s.state !== "done") : undefined;

  const shown = inHand ?? preStage ?? closing ?? null;
  const tasks: ProgressTask[] =
    inHand && site && site.n === inHand.milestone
      ? site.tasks.map((t) => ({
          id: t.id,
          title: t.title,
          percent: t.percent,
          state: t.state,
          waitingForClient: t.waitingForClient,
        }))
      : [];

  return {
    milestone: inHand?.milestone ?? null,
    label: shown ? shown.name : allDone ? "Handed over" : "Before construction",
    stageName: shown ? shown.short : allDone ? "Your home is ready" : "",
    done: milestones.filter((s) => s.state === "done").length,
    percent: whole.percent,
    completeWords: whole.completeWords,
    held: inHand?.state === "held",
    heldBy: inHand?.state === "held" ? inHand.milestone : null,
    tasks,
  };
}

export function useClientHome() {
  const firm = useFirm();
  const projection = useProjection();
  const payments = firm.payments(PROJECT);
  const designStages = firm.designStages(PROJECT);
  const timeline = firm.timeline(PROJECT);
  const site = firm.siteStage(PROJECT);
  const project = firm.project(PROJECT);

  const whole = clientProgress(firm, PROJECT);
  const progress = progressOf(timeline, site, whole);
  // This house only: the next payment first, then designs, costs, changes and letters. The tab
  // badges count the same rows (client-nav.tsx).
  const next = clientNext(firm, PROJECT, projection);
  const paid = paidSummary(payments);

  const frontElevation =
    designStages.flatMap((s) => s.items).find((i) => i.id === "pd-elev-final" && i.version !== null) ?? null;
  // The weeks the site posted for her, newest first: photos, how far, remarks. Her house only.
  const weeks = firm.clientWeekly(PROJECT, CLIENT);

  return {
    firm,
    project,
    payments,
    designStages,
    frontElevation,
    weeks,
    timeline,
    progress,
    actions: next.items,
    count: next.count,
    paid,
  };
}
