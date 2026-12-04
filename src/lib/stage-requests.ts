/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ClientRequestType } from "./bd-data";
import type { ClientRequestView } from "./fees";
import type { PersonId, ProjectSeed } from "./firm-data";
import type { PlanStageState, PlanView } from "./workflow-plan";
import { WORKFLOW_TEMPLATE, type WorkflowPhase, type WorkflowStageId } from "./workflow-template";

// Client requests by stage. A stage is a workflow stage: a row of the Stages tab (the week
// chart and the tasks by stage) and a row of the client's own stage list (her timeline has one
// row per stage; the home's milestone rail is stages m1 to m10). Every request carries one, so
// staff see each stage's requests inside it, and the client asks for a change inside the stage
// it is about. Only clients raise requests. Pure: no clock.

/** The one stage key both sides share: the workflow stage ("planning-design", "m4", "handover"). */
export type StageKey = WorkflowStageId;

/** Every stage in order, sign-up to handover. */
export const STAGE_KEYS: StageKey[] = WORKFLOW_TEMPLATE.stages.map((s) => s.id);

export function isStageKey(value: unknown): value is StageKey {
  return typeof value === "string" && (STAGE_KEYS as string[]).includes(value);
}

/** The stage's name and work: { name: "Milestone 5", short: "First floor roof slab" }. */
export function stageWords(stage: StageKey): { name: string; short: string } {
  const s = WORKFLOW_TEMPLATE.stages.find((x) => x.id === stage);
  return { name: s?.name ?? stage, short: s?.short ?? "" };
}

/**
 * A construction milestone (1 to 10) as its stage, for the home's milestone rail. 0 (before
 * construction) is Planning & Design, where changes before building are asked; 11 and over is
 * Handover.
 */
export function stageOfMilestone(n: number): StageKey {
  if (n >= 1 && n <= 10) return `m${Math.round(n)}` as StageKey;
  return n > 10 ? "handover" : "planning-design";
}

/**
 * The client's timeline row a stage sits in: 0 for every stage before construction, n for
 * milestone n, null after construction (inspection and handover have no row).
 */
export function timelineRowOf(stage: StageKey): number | null {
  const s = WORKFLOW_TEMPLATE.stages.find((x) => x.id === stage);
  if (!s) return null;
  if (s.milestone !== null) return s.milestone;
  return s.phase === "pre-construction" ? 0 : null;
}

/**
 * The stage in hand on a day (YYYY-MM-DD): the first stage, in the plan's order, not finished by
 * then. Used for requests raised before they carried a stage. No plan: Planning & Design.
 */
export function stageOnDate(plan: Pick<PlanView, "stages"> | null | undefined, date: string): StageKey {
  if (!plan || plan.stages.length === 0) return "planning-design";
  const open = plan.stages.find((s) => !(s.state === "done" && s.doneOn && s.doneOn <= date));
  return open?.id ?? plan.stages[plan.stages.length - 1].id;
}

/** Where a request goes when the client names no stage: the plan's stage in hand, else Planning & Design. */
export function currentStageOf(plan: Pick<PlanView, "stages" | "currentStage"> | null | undefined): StageKey {
  if (!plan) return "planning-design";
  return plan.currentStage ?? plan.stages.find((s) => s.state !== "done")?.id ?? "handover";
}

/** The kind of request, in two words. */
export const REQUEST_TYPE_WORDS: Record<ClientRequestType, string> = {
  hours: "Advisory hours",
  "design-change": "Change",
};

/** Projects a client may raise requests on: invited, in design or building (not a draft, not handed over). */
const OPEN_PHASES = new Set<ProjectSeed["phase"]>(["invited", "in-design", "building"]);

/** Whether a stage takes a new request: the project is under way and the stage is not finished. */
export function stageTakesRequests(phase: ProjectSeed["phase"], state: PlanStageState | undefined): boolean {
  return OPEN_PHASES.has(phase) && state !== "done";
}

/** Who the viewer is to a project's requests, for the counts. */
export type RequestViewer = {
  id: PersonId;
  role: "client" | "bd" | "architect" | "site" | "finance" | "admin";
};

/** One stage of a project with the requests raised inside it, as one viewer sees them. */
export type StageRequests = {
  stage: StageKey;
  /** 1 to 10 for the construction milestones, else null. */
  milestone: number | null;
  /** "Milestone 5", "Planning & Design". */
  name: string;
  /** "First floor roof slab". */
  short: string;
  phase: WorkflowPhase;
  /** Where the stage stands on the plan ("upcoming" while there is no plan). */
  state: PlanStageState;
  /** A construction milestone whose instalment is not received yet. */
  locked: boolean;
  /** The client's timeline row: 0 before construction, n for milestone n, null after construction. */
  row: number | null;
  /** The requests this viewer sees in the stage: open first, then newest. BD sees escalations only. */
  requests: ClientRequestView[];
  /** Of those, still open (someone has to act). */
  open: number;
  /** Of those, waiting on the Project Head. */
  withHead: number;
  /** Of those, waiting on this viewer: the head to decide, the client's fee or payment, BD's escalation, finance's bill. */
  forViewer: number;
  /** This viewer may ask for a change here: a client of the project, the stage not finished. */
  canRequest: boolean;
};

/** Whether a request waits on this viewer. */
export function waitsOn(r: ClientRequestView, viewer: RequestViewer): boolean {
  if (viewer.role === "client") return r.waitingOn === "client";
  if (viewer.role === "bd") return r.waitingOn === "bd" && r.escalation?.to === viewer.id;
  if (viewer.role === "finance") return r.waitingOn === "finance";
  if (viewer.role === "architect") return r.waitingOn === "head" && r.head === viewer.id;
  if (viewer.role === "admin") return r.waitingOn === "head";
  return false;
}

/** The requests a viewer sees: business development sees only what was escalated; everyone else, all of them. */
export function requestsSeenBy(requests: ClientRequestView[], viewer: RequestViewer): ClientRequestView[] {
  return viewer.role === "bd" ? requests.filter((r) => r.escalation) : requests;
}

/**
 * Every stage of a project, sign-up to handover, each with the requests raised inside it as the
 * viewer sees them. `requests` are the project's; `isClient` says the viewer is its client.
 */
export function groupRequestsByStage(input: {
  plan: Pick<PlanView, "stages"> | null;
  phase: ProjectSeed["phase"];
  requests: ClientRequestView[];
  viewer: RequestViewer;
  isClient: boolean;
}): StageRequests[] {
  const { plan, phase, viewer, isClient } = input;
  const seen = requestsSeenBy(input.requests, viewer);
  return WORKFLOW_TEMPLATE.stages.map((s): StageRequests => {
    const planned = plan?.stages.find((x) => x.id === s.id);
    const state: PlanStageState = planned?.state ?? "upcoming";
    const requests = seen
      .filter((r) => r.stage === s.id)
      .sort((a, b) => Number(b.open) - Number(a.open) || b.raisedAt.localeCompare(a.raisedAt));
    return {
      stage: s.id,
      milestone: s.milestone,
      name: s.name,
      short: s.short,
      phase: s.phase,
      state,
      locked: planned?.locked ?? false,
      row: timelineRowOf(s.id),
      requests,
      open: requests.filter((r) => r.open).length,
      withHead: requests.filter((r) => r.waitingOn === "head").length,
      forViewer: requests.filter((r) => waitsOn(r, viewer)).length,
      canRequest: isClient && stageTakesRequests(phase, state),
    };
  });
}
