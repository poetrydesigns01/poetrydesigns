/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { addDays, daysBetween } from "./format";
import {
  WORKFLOW_TEMPLATE,
  workflowStage,
  workingRoles,
  type WorkflowClock,
  type WorkflowRole,
  type WorkflowStage,
  type WorkflowStageId,
  type WorkflowTrack,
} from "./workflow-template";
import type { PersonId, ProjectId } from "./firm-data";

// A project's plan: the workflow template's tasks with dates worked out from a start date
// and a person given to each by role from the project team. Pure: nothing here reads a
// clock. The admin generates a plan (event plan.generated) and re-allocates a task (event
// plan.task-assigned); firm.ts applies both and portal.ts works out where each task stands.

// ---- Project codes ----

/** A layout code as BD types it: upper case, 2 to 6 letters or digits ("CFS"). */
export function layoutCode(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6);
}

/** A plot number as BD types it: letters, digits, "/" and "-", upper case ("501", "12A"). */
export function plotNumber(value: string): string {
  return value.trim().replace(/\s+/g, "").replace(/[^A-Za-z0-9/-]/g, "").toUpperCase().slice(0, 8);
}

/** The customer's initials, upper case: "Neeraj Kumar" gives "NK", "Sunil Bhat" gives "SB"; no name gives "". */
export function customerInitials(name: string | null | undefined): string {
  return (name ?? "")
    .replace(/[^A-Za-z\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase())
    .join("")
    .slice(0, 3);
}

/**
 * Poetry's project code, as their workflow sheet writes it: layout, plot number and the
 * customer's initials, joined by "_" ("CFS_501_NK" is layout CFS, plot 501, Neeraj Kumar).
 * Empty until the layout, the plot number and the customer's name are all known.
 */
export function projectCode(layout: string, plotNo: string, customerName: string | null | undefined): string {
  const l = layoutCode(layout);
  const n = plotNumber(plotNo);
  const i = customerInitials(customerName);
  if (!l || !n || !i) return "";
  return `${l}_${n}_${i}`;
}

/**
 * The site in one line, for a letter or a report: "Plot 504, CFS Layout, Kanakapura Road,
 * Bengaluru 560062". A project's address holds only the road, area and PIN; the layout and
 * plot number are kept apart (they make the code), so they are put back in front here.
 */
export function siteLine(site: { layout?: string; plotNo?: string; address?: string }): string {
  const plot = site.plotNo ? `Plot ${site.plotNo}` : "";
  const layout = site.layout ? `${site.layout} Layout` : "";
  return [plot, layout, site.address ?? ""].filter(Boolean).join(", ");
}

// ---- Weeks and dates ----

export type PlanAnchors = {
  /** Monday of pre-construction week 1 (the sign-up week). */
  preStart: string;
  /** Monday of construction week 1. By default pre-construction week 8. */
  constructionStart: string;
};

/** Construction week 1 when the plan gives none: pre-construction week 8, as the tracker overlaps them. */
export function defaultConstructionStart(preStart: string): string {
  return addDays(preStart, (WORKFLOW_TEMPLATE.overlap.pre - 1) * 7);
}

/**
 * Construction weeks milestone 1's site work starts in. The template gives a milestone's tasks
 * the milestone's weeks; within milestone 1 the work follows on (earthwork, footing, pedestal,
 * plinth, sump), so a drawing due before plinth is due before plinth in the plan too.
 */
export const TASK_START_WEEKS: Record<string, number> = {
  "m1-earthwork": 2,
  "m1-footing": 3,
  "m1-pedestal": 5,
  "m1-plinth": 6,
  "m1-sump": 8,
};

/** The Monday of a week on a clock. */
export function weekStart(anchors: PlanAnchors, clock: WorkflowClock, week: number): string {
  return addDays(clock === "pre" ? anchors.preStart : anchors.constructionStart, (week - 1) * 7);
}

/** The Sunday that ends a week on a clock. */
export function weekEnd(anchors: PlanAnchors, clock: WorkflowClock, week: number): string {
  return addDays(weekStart(anchors, clock, week), 6);
}

/** The construction week a date falls in (1 on construction start; 0 or less before it). */
export function constructionWeekOf(anchors: PlanAnchors, date: string): number {
  return Math.floor(daysBetween(anchors.constructionStart, date) / 7) + 1;
}

/** The pre-construction week a date falls in (1 on the sign-up week). */
export function preWeekOf(anchors: PlanAnchors, date: string): number {
  return Math.floor(daysBetween(anchors.preStart, date) / 7) + 1;
}

/** The Monday on or before a date. */
export function mondayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  // 1970-01-05 was a Monday; plain day arithmetic, no clock.
  const day = Math.round(Date.UTC(y, m - 1, d) / 86400000);
  const offset = (((day - 4) % 7) + 7) % 7;
  return addDays(date, -offset);
}

/**
 * The anchors of a plan laid for a project already under way as it joins the portal (S7: a
 * running project, or a draft "already being built"): the stage in hand falls in the week of
 * `day`, `percent` of the way through its weeks but never past its last, so it is always this
 * week's stage and nothing in it is owed before today; every stage before it lies in the past.
 * `planStart`, when given, pulls the design weeks back to it. A design stage in hand leaves
 * construction week 1 to its default.
 */
export function runningPlanAnchors(
  stage: Pick<WorkflowStage, "from" | "to" | "clock">,
  percent: number,
  day: string,
  planStart?: string,
): { preStart: string; constructionStart?: string } {
  const weeks = stage.to - stage.from + 1;
  const share = Math.max(0, Math.min(100, Math.round(percent)));
  const weeksIn = stage.from - 1 + Math.min(weeks - 1, Math.floor((weeks * share) / 100));
  const anchor = addDays(mondayOf(day), -7 * weeksIn);
  if (stage.clock !== "construction") return { preStart: anchor };
  // The latest pre-construction start that still meets this construction start (the template's overlap).
  const latestPre = addDays(anchor, -(WORKFLOW_TEMPLATE.overlap.pre - 1) * 7);
  const earliest = planStart ? mondayOf(planStart) : latestPre;
  return { constructionStart: anchor, preStart: earliest < latestPre ? earliest : latestPre };
}

// ---- The plan ----

/** The people a plan gives work to, by role. */
export type PlanTeam = {
  /** The client's portal person, when the client signs in (Iyer only). */
  client: PersonId | null;
  business: PersonId;
  finance: PersonId;
  /** The Project Architect (the project head): approvals and estimates. */
  architect: PersonId;
  /** The architect who draws: design-track tasks. Usually the junior on the team. */
  designer: PersonId;
  site: PersonId;
};

type PlanTask = {
  /** `${projectId}-${templateId}`. */
  id: string;
  projectId: ProjectId;
  templateId: string;
  stage: WorkflowStageId;
  /** 1 to 10 inside a construction milestone, else null. */
  milestone: number | null;
  name: string;
  track: WorkflowTrack;
  /** Who manages it in the portal (the template's `portal` when set, else the workbook's manager). */
  manager: WorkflowRole;
  support: WorkflowRole[];
  /** The workbook's task manager and supporting team, as the track map names them. */
  workbookManager: WorkflowRole;
  workbookSupport: WorkflowRole[];
  clientApproves: boolean;
  instalment?: number;
  group?: string;
  clock: WorkflowClock;
  fromWeek: number;
  toWeek: number;
  /** Monday of the first planned week. */
  plannedStart: string;
  /** Sunday of the last planned week. */
  plannedEnd: string;
  /** The person given the task: by role from the team, or as the admin re-allocated it. */
  assignee: PersonId | null;
  supportPeople: PersonId[];
};

export type ProjectPlan = PlanAnchors & {
  projectId: ProjectId;
  code: string;
  generatedAt: string;
  generatedBy: PersonId;
  tasks: PlanTask[];
};

/** The person a role falls to on a team; design-track architect work goes to the designer. */
function personForRole(team: PlanTeam, role: WorkflowRole, track: WorkflowTrack): PersonId | null {
  if (role === "client") return team.client;
  if (role === "architect") return track === "design" ? team.designer : team.architect;
  return team[role];
}

/** A project's tasks from the template, dated from its start and given to its team by role. */
export function generatePlan(input: {
  projectId: ProjectId;
  code: string;
  preStart: string;
  constructionStart?: string;
  team: PlanTeam;
  generatedAt: string;
  generatedBy: PersonId;
  /** Re-allocations: template task id to person. */
  assigned?: Record<string, PersonId>;
}): ProjectPlan {
  const anchors: PlanAnchors = {
    preStart: input.preStart,
    constructionStart: input.constructionStart ?? defaultConstructionStart(input.preStart),
  };
  const tasks: PlanTask[] = [];
  for (const stage of WORKFLOW_TEMPLATE.stages) {
    for (const t of stage.tasks) {
      // A payment task sits in the week its instalment falls due; every other task spans its stage.
      const instalment =
        t.instalment === undefined ? undefined : WORKFLOW_TEMPLATE.instalments.find((i) => i.n === t.instalment);
      const clock = instalment?.clock ?? stage.clock;
      const fromWeek = instalment?.week ?? TASK_START_WEEKS[t.id] ?? stage.from;
      const toWeek = instalment?.week ?? stage.to;
      const roles = workingRoles(t);
      tasks.push({
        id: `${input.projectId}-${t.id}`,
        projectId: input.projectId,
        templateId: t.id,
        stage: stage.id,
        milestone: stage.milestone,
        name: t.name,
        track: t.track,
        manager: roles.manager,
        support: roles.support,
        workbookManager: t.manager,
        workbookSupport: t.support,
        clientApproves: t.clientApproves,
        instalment: t.instalment,
        group: t.group,
        clock,
        fromWeek,
        toWeek,
        plannedStart: weekStart(anchors, clock, fromWeek),
        plannedEnd: weekEnd(anchors, clock, toWeek),
        assignee: input.assigned?.[t.id] ?? personForRole(input.team, roles.manager, t.track),
        supportPeople: roles.support
          .map((role) => personForRole(input.team, role, t.track))
          .filter((p): p is PersonId => p !== null),
      });
    }
  }
  return {
    ...anchors,
    projectId: input.projectId,
    code: input.code,
    generatedAt: input.generatedAt,
    generatedBy: input.generatedBy,
    tasks,
  };
}

/** Planned start and end of a stage. */
export function stageDates(anchors: PlanAnchors, id: WorkflowStageId): { start: string; end: string } {
  const stage = workflowStage(id);
  return { start: weekStart(anchors, stage.clock, stage.from), end: weekEnd(anchors, stage.clock, stage.to) };
}

/** Planned date an instalment falls due: the Monday of its week. */
export function instalmentDate(anchors: PlanAnchors, n: number): string {
  const i = WORKFLOW_TEMPLATE.instalments.find((x) => x.n === n);
  return i ? weekStart(anchors, i.clock, i.week) : anchors.preStart;
}

// ---- Seeds: where a project stands ----

/**
 * How far a seeded project has got. Every task of `doneThrough` and the stages before it is
 * finished (on its planned end shifted by `slipDays`, or on the date in `tasks`). Tasks of
 * later stages are at the percent in `tasks`, else not started. Payment tasks and client
 * approvals follow the money and the design items, not this.
 */
type PlanProgressSeed = {
  doneThrough: WorkflowStageId | null;
  /** Days the finished work ran behind plan. */
  slipDays?: number;
  /**
   * A project already under way as it joined the portal: the stages done before it finish no
   * later than this day (the day before it joined), so a template stage that overlaps the stage
   * in hand never reads as finishing after today.
   */
  finishedBy?: string;
  tasks?: Record<string, { percent?: number; startedOn?: string; doneOn?: string }>;
};

export type PlanSeed = {
  /** Monday of the sign-up week. */
  preStart: string;
  /** Monday of construction week 1; by default pre-construction week 8. */
  constructionStart?: string;
  generatedAt: string;
  generatedBy: PersonId;
  progress: PlanProgressSeed;
  /** Re-allocations made before the demo: template task id to person. */
  assigned?: Record<string, PersonId>;
};

/** The order of the stages, for "done through" comparisons. */
function stageIndex(id: WorkflowStageId): number {
  return WORKFLOW_TEMPLATE.stages.findIndex((s) => s.id === id);
}

// ---- Where a plan stands ----

/** locked: a construction task whose milestone's instalment is not received yet. */
type PlanTaskState = "done" | "in-progress" | "not-started" | "locked";

export type PlanTaskView = PlanTask & {
  state: PlanTaskState;
  percent: number;
  startedOn?: string;
  doneOn?: string;
  /** Past its planned end and not finished. */
  late: boolean;
  /** Days past its planned end while not finished, else 0. */
  daysLate: number;
};

/**
 * done: every task finished. current: work started and not finished. held: a construction
 * milestone whose instalment is not received, with nothing started on site. upcoming: not started.
 */
export type PlanStageState = "done" | "current" | "held" | "upcoming";

export type PlanStageView = {
  id: WorkflowStageId;
  milestone: number | null;
  name: string;
  short: string;
  phase: "pre-construction" | "construction" | "close-out";
  clock: WorkflowClock;
  fromWeek: number;
  toWeek: number;
  plannedStart: string;
  plannedEnd: string;
  state: PlanStageState;
  startedOn?: string;
  doneOn?: string;
  /**
   * A construction milestone: the newest weekly upload's figure for it, when there is one
   * (`reported`); else the average of the stage's work tasks (payment tasks left out), 0 until
   * work on site begins. 100 once done. Other stages: the average of their work tasks.
   */
  percent: number;
  /** The percent is the site's own figure from its newest weekly upload for this milestone. */
  reported: boolean;
  /** The instalment that must be received before it starts (milestones 1 to 10). */
  instalment: number | null;
  /** A construction milestone whose instalment is not received yet. */
  locked: boolean;
  /**
   * A running project's stage in hand when it joined the portal: it was opened before then,
   * whatever its instalment says (owed, or part in), so it is never locked behind it. The day it joined.
   */
  openedBefore: string | null;
  /**
   * The day procurement gave the green signal for its instalment (Poetry, 19 Dec), or null. A
   * construction milestone opens on the signal, not on the money alone (firm.clearedOn).
   */
  clearedOn: string | null;
  /** Milestones 1 to 9: the week the tracker marks for the engineer's check, the week before the next instalment (to confirm with Poetry). */
  checkWeek: number | null;
  /** Monday of `checkWeek`. */
  checkDate: string | null;
  tasks: PlanTaskView[];
};

export type PlanView = Omit<ProjectPlan, "tasks"> & {
  tasks: PlanTaskView[];
  stages: PlanStageView[];
  /** The construction milestone being built (or held), or null before construction and after it. */
  currentMilestone: number | null;
  /** The stage in hand: the first one under way, else the first not done. */
  currentStage: WorkflowStageId | null;
  /** Construction week of `today` (0 or less before construction). */
  todayWeek: number;
  /** Pre-construction week of `today`. */
  todayPreWeek: number;
};

type PlanFacts = {
  today: string;
  /** When instalment n (0 is the sign-up) was received in full, or null. */
  paidOn: (n: number) => string | null;
  /**
   * When procurement gave the green signal for instalment n (Poetry, 19 Dec), or null. What opens a
   * construction milestone's gate; without it the money alone does (older callers).
   */
  clearedOn?: (n: number) => string | null;
  /** A running project's stage in hand as it joined (milestone n): the day it joined, else null. Opens its gate as a payment would. */
  openedBefore?: (milestone: number) => string | null;
  /** When the site marked construction milestone n done (event stage.done), or null. */
  stageDoneOn: (milestone: number) => string | null;
  /** The newest weekly upload's percent for construction milestone n (event progress.posted, or seeded), or null with none. */
  stagePercent?: (milestone: number) => number | null;
  /** The newest site update on a plan task (event site-task.progress), or null. */
  taskUpdate: (planTaskId: string) => { percent: number; at: string } | null;
  /** A client design item's standing, when the project has one for the task. */
  designOf: (templateId: string) => { state: "done" | "in-progress" | "not-started"; doneOn?: string; startedOn?: string } | null;
};

/**
 * Every task's state, every stage's state and the milestone in hand. Pure.
 *
 * A construction milestone is done when the site marks it complete (stage.done), or the seed
 * says it was (`doneThrough`). Its tasks all reaching 100% does not close it: the engineer
 * closes a stage, and only then does the next one fall due and open.
 */
export function planProgress(plan: ProjectPlan, progress: PlanProgressSeed | undefined, facts: PlanFacts): PlanView {
  const doneUpTo = progress?.doneThrough ? stageIndex(progress.doneThrough) : -1;
  const slip = progress?.slipDays ?? 0;
  const tasks: PlanTaskView[] = plan.tasks.map((t) => {
    const seed = progress?.tasks?.[t.templateId];
    const view = (state: PlanTaskState, percent: number, startedOn?: string, doneOn?: string): PlanTaskView => {
      const daysLate = state !== "done" ? Math.max(0, daysBetween(t.plannedEnd, facts.today)) : 0;
      return { ...t, state, percent, startedOn, doneOn, late: daysLate > 0, daysLate };
    };
    if (t.instalment !== undefined) {
      const paid = facts.paidOn(t.instalment);
      if (paid) return view("done", 100, t.plannedStart, paid);
      return view(daysBetween(t.plannedStart, facts.today) >= 0 ? "in-progress" : "not-started", 0);
    }
    const design = t.clientApproves ? facts.designOf(t.templateId) : null;
    if (design) {
      const percent = design.state === "done" ? 100 : design.state === "in-progress" ? 50 : 0;
      return view(design.state, percent, design.startedOn, design.doneOn);
    }
    const stageDone = t.milestone !== null ? facts.stageDoneOn(t.milestone) : null;
    if (stageDone) return view("done", 100, seed?.startedOn ?? t.plannedStart, stageDone);
    if (seed?.doneOn) return view("done", 100, seed.startedOn ?? t.plannedStart, seed.doneOn);
    if (stageIndex(t.stage) <= doneUpTo) {
      const end = addDays(t.plannedEnd, slip);
      const doneOn = progress?.finishedBy && progress.finishedBy < end ? progress.finishedBy : end;
      return view("done", 100, t.plannedStart < doneOn ? t.plannedStart : doneOn, doneOn);
    }
    const update = facts.taskUpdate(t.id);
    const percent = Math.max(0, Math.min(100, update?.percent ?? seed?.percent ?? 0));
    if (percent >= 100) {
      return view("done", 100, seed?.startedOn ?? t.plannedStart, update ? update.at.slice(0, 10) : t.plannedEnd);
    }
    const gateOpen = t.milestone === null || !!(facts.clearedOn ?? facts.paidOn)(t.milestone) || !!facts.openedBefore?.(t.milestone);
    if (!gateOpen) return view("locked", percent);
    const startedOn = percent > 0 ? (seed?.startedOn ?? update?.at.slice(0, 10)) : undefined;
    return view(percent > 0 ? "in-progress" : "not-started", percent, startedOn);
  });

  const done = new Map<number, boolean>();
  const stages: PlanStageView[] = WORKFLOW_TEMPLATE.stages.map((s) => {
    const mine = tasks.filter((t) => t.stage === s.id);
    const work = mine.filter((t) => t.track !== "payment");
    const counted = work.length > 0 ? work : mine;
    const tasksDone = mine.length > 0 && mine.every((t) => t.state === "done");
    // A milestone the site marked complete is done, whatever a selection in it still waits for;
    // one it has not marked is not, even with every task at 100% (the seed's finished stages aside).
    const marked = s.milestone !== null ? facts.stageDoneOn(s.milestone) : null;
    const seeded = stageIndex(s.id) <= doneUpTo;
    // A house brought in past stage 10 (at its inspection or handover): its ten stages were built
    // before the portal, whatever instalment is still to come in. That money holds only the handover.
    const builtBefore = seeded && doneUpTo >= stageIndex("m10") && work.every((t) => t.state === "done");
    // A stage the seed says was built is done by its work: an instalment entered as unpaid for it
    // is money owed, not a stage still in hand (a running project brought in short).
    const seededDone = seeded && work.every((t) => t.state === "done");
    const allDone = s.milestone !== null ? !!marked || seededDone || builtBefore : tasksDone || seededDone;
    const started = mine.some((t) => t.state === "done" || t.state === "in-progress");
    // Only work on site makes a construction milestone under way or opens its lock: a drawing
    // or selection may be prepared ahead of its milestone while the instalment is unpaid.
    const siteWork = s.milestone !== null ? work.filter((t) => t.track === "engineering") : work;
    const workStarted = siteWork.some((t) => t.state === "done" || t.percent > 0);
    const startedOn = (s.milestone !== null && !allDone ? siteWork : mine)
      .map((t) => t.startedOn)
      .filter((d): d is string => !!d)
      .sort()[0];
    const doneOn = allDone
      ? (marked ??
        mine
          .map((t) => t.doneOn ?? t.plannedEnd)
          .sort()
          .pop())
      : undefined;
    const reportedPercent = s.milestone !== null && !allDone ? (facts.stagePercent?.(s.milestone) ?? null) : null;
    const instalment = s.milestone;
    const openedBefore = instalment !== null && !allDone ? (facts.openedBefore?.(instalment) ?? null) : null;
    // The green signal opens it (Poetry, 19 Dec); the instalment task itself is done once paid.
    const clearedOn = instalment !== null ? ((facts.clearedOn ?? facts.paidOn)(instalment) ?? null) : null;
    const gateOpen = instalment === null || !!clearedOn || !!openedBefore;
    const dates = stageDates(plan, s.id);
    let state: PlanStageState = allDone ? "done" : started ? "current" : "upcoming";
    // A construction milestone counts as under way only once work on site has begun.
    if (s.milestone !== null && state === "current" && !workStarted) state = "upcoming";
    const locked = s.milestone !== null && !allDone && !gateOpen && !workStarted;
    // Held: due to start (the one before is done, or its planned start has come) but its instalment is not in.
    // Milestone 1 follows project initiation (kept as milestone 0 here).
    const previous = s.milestone !== null ? done.get(s.milestone - 1) : false;
    if (locked && (previous || daysBetween(dates.start, facts.today) >= 0)) state = "held";
    if (s.milestone !== null) done.set(s.milestone, allDone);
    if (s.id === "initiation") done.set(0, allDone);
    return {
      id: s.id,
      milestone: s.milestone,
      name: s.name,
      short: s.short,
      phase: s.phase,
      clock: s.clock,
      fromWeek: s.from,
      toWeek: s.to,
      plannedStart: dates.start,
      plannedEnd: dates.end,
      state,
      startedOn,
      doneOn,
      // A construction milestone shows no progress until work on site begins, so a drawing
      // prepared ahead does not count as building.
      percent:
        s.milestone !== null && allDone
          ? 100
          : reportedPercent !== null
            ? Math.max(0, Math.min(100, Math.round(reportedPercent)))
            : s.milestone !== null && !workStarted
              ? 0
              : // A construction stage's figure is its site work's, the same as on its tasks (audit F11).
                Math.round(
                  (s.milestone !== null && siteWork.length > 0 ? siteWork : counted).reduce((total, t) => total + t.percent, 0) /
                    Math.max(1, (s.milestone !== null && siteWork.length > 0 ? siteWork : counted).length),
                ),
      reported: reportedPercent !== null,
      instalment,
      locked,
      openedBefore,
      clearedOn,
      checkWeek: s.checkWeek ?? null,
      checkDate: s.checkWeek ? weekStart(plan, s.clock, s.checkWeek) : null,
      tasks: mine,
    };
  });

  const milestones = stages.filter((s) => s.milestone !== null);
  const building = milestones.find((s) => s.state === "current");
  // Between milestones, the one in hand is the first not done, held or not.
  const firstOpen = milestones.find((s) => s.state !== "done");
  const preDone = stages.filter((s) => s.phase === "pre-construction").every((s) => s.state === "done");
  const currentMilestone = building?.milestone ?? (preDone && firstOpen ? firstOpen.milestone : null);
  const currentStage = (stages.find((s) => s.state === "current") ?? stages.find((s) => s.state !== "done"))?.id ?? null;
  return {
    ...plan,
    tasks,
    stages,
    currentMilestone,
    currentStage,
    todayWeek: constructionWeekOf(plan, facts.today),
    todayPreWeek: preWeekOf(plan, facts.today),
  };
}
