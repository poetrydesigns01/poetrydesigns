/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { pricingStateOf } from "@/components/designs/stage-table";
import { clientNext, clientProgress, type ClientNextItem } from "@/lib/client-next";
import { clientPhase, hasPaymentSchedule } from "@/lib/clean-start";
import { useClientHouse, useDemo, useFirm, useProjection } from "@/lib/demo-store";
import type { CreditAddition, PersonId, ProjectId } from "@/lib/firm-data";
import { clientMoney, paidSummary } from "@/lib/money";
import type { SiteStageView, TimelineStage, TimelineView } from "@/lib/portal";
import { personName, type Projection } from "@/lib/projection";

// Everything the client home and timeline read, worked out once from the firm, for the house
// the signed-in client is looking at (useClientHouse): never a fixed house. "Next for you" and
// the tab badges come from one list (clientNext), so they always count the same rows, and
// another house of hers never shows here. The whole-house figure is the one staff cards show
// (clientProgress).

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

/**
 * The older projection (changes recommended by the architect, the advisory-hours log and the
 * approvals log) holds one house's records: the sample's first. Every other house reads the
 * firm alone. Pass the projection to clientNext only for that house.
 */
const PROJECTION_HOUSE: ProjectId = "iyer";

export function projectionFor(projectId: ProjectId | null, projection: Projection): Projection | null {
  return projectId && projectId === PROJECTION_HOUSE ? projection : null;
}

export function useClientHome() {
  const firm = useFirm();
  const projection = useProjection();
  const house = useClientHouse();
  const projectId = house.projectId ?? "";
  const viewer: PersonId = house.personId ?? "";
  const payments = projectId ? firm.payments(projectId) : [];
  const designStages = projectId ? firm.designStages(projectId) : [];
  const timeline = projectId ? firm.timeline(projectId) : null;
  const site = projectId ? firm.siteStage(projectId) : null;
  const project = house.project;

  const whole = projectId ? clientProgress(firm, projectId) : { percent: 0, completeWords: "", stageFigure: null, stageWords: "" };
  const progress = progressOf(timeline, site, whole);
  // This house only: the next payment first, then designs, costs, changes and letters. The tab
  // badges count the same rows (client-nav.tsx).
  const next = projectId ? clientNext(firm, projectId, projectionFor(projectId, projection)) : null;
  // Her total and what she has paid, from the one place her Changes, Record and Payments read too.
  const money = projectId ? clientMoney(firm, projectId) : null;
  const paid = money?.paid ?? paidSummary([]);
  // Revised pricing as she reads it on Approvals: waiting for her, or approved by her.
  const priced = projectId ? firm.revisedPricingFor(projectId) : null;
  const pricing = pricingStateOf(priced?.state);

  const frontElevation =
    designStages.flatMap((s) => s.items).find((i) => i.id === "pd-elev-final" && i.version !== null) ?? null;
  // The weeks the site posted for her, newest first: photos, how far, remarks. Her house only.
  const weeks = projectId && viewer ? firm.clientWeekly(projectId, viewer) : [];

  return {
    firm,
    house,
    project,
    payments,
    designStages,
    pricing,
    frontElevation,
    weeks,
    timeline,
    progress,
    actions: next?.items ?? [],
    count: next?.count ?? 0,
    money,
    paid,
    phase: clientPhase(project),
    scheduled: hasPaymentSchedule(project),
  };
}

/** A consultation, as her hours list shows it. */
export type HoursSession = { id: string; date: string; phase: string; topic: string; with: string; hours: number };

export type HouseCredits = {
  before: { granted: number; used: number };
  during: { granted: number; used: number };
  /** The pool in use: before construction while she is in design, else during. */
  current: "before" | "during";
  /** Left in the pool in use. */
  left: number;
  added: CreditAddition[];
  /** Newest first. */
  sessions: HoursSession[];
};

/**
 * Her advisory hours on one house: the sample's first house from the older projection (as it
 * always was), any other from the firm's register and the consultations logged in this tab.
 */
export function useHouseCredits(projectId: ProjectId | null): HouseCredits {
  const firm = useFirm();
  const projection = useProjection();
  const demo = useDemo();
  if (projectId && projectionFor(projectId, projection)) {
    const c = projection.credits;
    return { before: c.before, during: c.during, current: "during", left: c.left, added: c.added, sessions: c.sessions };
  }
  const view = projectId ? firm.credits.find((c) => c.projectId === projectId) : undefined;
  const phase = projectId ? firm.project(projectId)?.phase : undefined;
  const current = view?.current ?? (phase === "building" || phase === "handed-over" ? "during" : "before");
  const sessions: HoursSession[] = [];
  for (const e of demo.events) {
    if (e.kind !== "time.logged" || !e.entry.consultation || e.entry.projectId !== projectId) continue;
    sessions.push({
      id: e.entry.id,
      date: e.entry.date,
      phase: current === "during" ? "Construction" : "Design",
      topic: e.entry.topic ?? "Consultation",
      with: personName(e.entry.person, demo.events),
      hours: e.entry.hours,
    });
  }
  sessions.sort((a, b) => b.date.localeCompare(a.date));
  return {
    before: view?.before ?? { granted: 0, used: 0 },
    during: view?.during ?? { granted: 0, used: 0 },
    current,
    left: view?.left ?? 0,
    added: view?.added ?? [],
    sessions,
  };
}
