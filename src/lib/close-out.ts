/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { FirmEvent, Person, PersonId, ProjectId } from "./firm-data";
import { today } from "./clock";
import { addDays, datePart, formatDate, formatShortDate, isIsoDay } from "./format";
import type { PaymentStageView } from "./portal";
import { PROJECT_HREF } from "./project-routes";
import type { StageBoard } from "./site-stages";

// Close-out: what comes after stage 10. Two acts, in order, by the house's Project Manager (the
// admin may record them too):
//
//   1. "Final inspection done": the day of the inspection, and the completion certificate (NOC)
//      noted as received when its file is named.
//   2. "Hand over": the day the house was handed to the client. Refused until the inspection is
//      recorded and every instalment is received.
//
// The plan's two close-out tasks follow them (firm.ts): the inspection closes "Final inspection",
// the handover closes "NOC" and marks the house Handed over, the same phase a house finished
// before the portal carries. From the inspection on, no weekly photos are asked for; after the
// handover the site has nothing left to do on the house.
//
// The words here carry no money: a site screen reads "Waiting for the office", never which
// instalment. `officeWords` names it, for the people who see money.

// ---- Events ----

export type CloseOutEventBody =
  /** The final inspection, on `on`. `certificate` is the completion certificate's (NOC's) file name, when it was received. */
  | { kind: "close-out.inspected"; projectId: ProjectId; on: string; certificate?: string }
  /** The house handed over to the client, on `on`. */
  | { kind: "close-out.handed-over"; projectId: ProjectId; on: string };

type InspectedEvent = Extract<FirmEvent, { kind: "close-out.inspected" }>;
type HandedOverEvent = Extract<FirmEvent, { kind: "close-out.handed-over" }>;

/** The house's final inspection as recorded here (the first one stands), or undefined. */
export function inspectionEventOf(events: FirmEvent[], projectId: ProjectId): InspectedEvent | undefined {
  return events.find((e): e is InspectedEvent => e.kind === "close-out.inspected" && e.projectId === projectId);
}

/** The house's handover as recorded here, or undefined. */
export function handoverEventOf(events: FirmEvent[], projectId: ProjectId): HandedOverEvent | undefined {
  return events.find((e): e is HandedOverEvent => e.kind === "close-out.handed-over" && e.projectId === projectId);
}

/** The plan's close-out tasks (workflow-template.ts) each act closes. */
export const CLOSE_OUT_TASKS = { inspection: "in-final", handover: "ho-noc" } as const;

/**
 * A close-out task's progress from the record, in the shape the plan reads a site update
 * (`taskId` is `${projectId}-${templateId}`); null for any other task and before the act.
 */
export function closeOutTaskUpdate(events: FirmEvent[], projectId: ProjectId, taskId: string): { percent: number; at: string } | null {
  if (taskId === `${projectId}-${CLOSE_OUT_TASKS.inspection}`) {
    const e = inspectionEventOf(events, projectId);
    return e ? { percent: 100, at: e.on } : null;
  }
  if (taskId === `${projectId}-${CLOSE_OUT_TASKS.handover}`) {
    const e = handoverEventOf(events, projectId);
    return e ? { percent: 100, at: e.on } : null;
  }
  return null;
}

// ---- Words ----

export const CLOSE_OUT_FILE_MAX = 120;

/** A whole calendar day as typed, YYYY-MM-DD, that exists (never 31 Feb). */
export function isCloseOutDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

/** A close-out day in words: "18 Feb", with its year when that is not this year ("18 Feb 2025"). "" for no day. */
export function closeOutDayWords(day: string): string {
  if (!isIsoDay(day)) return "";
  return day.slice(0, 4) === today().slice(0, 4) ? formatShortDate(day) : formatDate(day);
}

export type CloseOutProblem = "not-allowed" | "not-found" | "not-built" | "inspected" | "not-inspected" | "office" | "handed-over" | "date" | "file";

/** What a refused act says. No money in any of them. */
export const CLOSE_OUT_PROBLEM_WORDS: Record<CloseOutProblem, string> = {
  "not-allowed": "Only the house's Project Manager records this",
  "not-found": "This house is not here",
  "not-built": "Complete all ten stages first",
  inspected: "The final inspection is already recorded",
  "not-inspected": "Record the final inspection first",
  office: "Waiting for the office",
  "handed-over": "This house is already handed over",
  date: "Check the date",
  file: "The file name is too long",
};

// ---- The view ----

/** not-yet: still building. to-inspect: all ten stages complete. to-hand-over: inspected. */
export type CloseOutState = "not-yet" | "to-inspect" | "to-hand-over" | "handed-over";

export type CloseOutStepView = {
  key: "inspection" | "handover";
  /** "Final inspection", "Hand over". */
  title: string;
  state: "done" | "current" | "to-come";
  /** One line, no money: "Done 18 Feb · Completion certificate (NOC) received", "Waiting for Suresh", "Waiting for the office". */
  words: string;
};

export type CloseOutView = {
  projectId: ProjectId;
  projectName: string;
  state: CloseOutState;
  /**
   * The day the last stage was marked complete: no inspection is dated before it. null while
   * building, and for a house that came into the portal with its ten stages already done (the
   * portal never saw that day, so any day up to today may be entered).
   */
  builtOn: string | null;
  /**
   * The earliest day an inspection may carry: builtOn, or, for a house whose stage 10 the portal
   * never saw, the day its plan starts. null with neither.
   */
  inspectionFrom: string | null;
  /** The earliest day a handover may carry: the inspection's day, recorded here or before the portal. */
  handoverFrom: string | null;
  /** `certificate` is "" when no file was named. `recorded`: made in the portal (not a house that came in already inspected). */
  inspection: { on: string; certificate: string; at?: string; by?: PersonId; byName?: string; recorded: boolean } | null;
  handover: { on: string; at?: string; by?: PersonId; byName?: string; recorded: boolean } | null;
  /** Every instalment is received: the office's part before a handover. */
  officeClear: boolean;
  /** What the handover still waits for, naming the instalment: only for people who see money. "" when nothing. */
  officeWords: string;
  /** Who records both acts: the house's Project Manager, or null with none (the admin then). */
  manager: PersonId | null;
  managerFirst: string;
  /** The two steps, in order. */
  steps: [CloseOutStepView, CloseOutStepView];
  /** The whole of it in one line, no money: "Final inspection to record", "Ready to hand over", "Handed over 20 Feb". */
  words: string;
  /** The project screen's close-out card. */
  href: string;
};

export type CloseOutApi = {
  /** A house's close-out: its final inspection and handover. null for a draft or an unknown house. */
  closeOut: (projectId: ProjectId) => CloseOutView | null;
  /** Whether `by` records a house's close-out: its Project Manager, or the admin. */
  canCloseOut: (projectId: ProjectId, by: PersonId) => boolean;
  /** Why the final inspection may not be recorded now by `by` (dates aside), or null. */
  inspectionProblem: (projectId: ProjectId, by: PersonId) => CloseOutProblem | null;
  /** Why the house may not be handed over now by `by` (dates aside), or null. */
  handoverProblem: (projectId: ProjectId, by: PersonId) => CloseOutProblem | null;
};

/** The part of the project screen the close-out card sits at. */
export const CLOSE_OUT_ANCHOR = "close-out";

type HouseLike = {
  id: ProjectId;
  name: string;
  phase: string;
  inspectedOn?: string;
  handedOverOn?: string;
  portalFrom?: string;
  signedOn?: string;
  plan?: { preStart: string } | null;
};

type CloseOutInput = {
  events: FirmEvent[];
  projects: HouseLike[];
  people: Person[];
  stageBoard: (projectId: ProjectId) => StageBoard | null;
  payments: (projectId: ProjectId) => PaymentStageView[];
  projectManagerOf: (projectId: ProjectId) => PersonId | null;
};

export function deriveCloseOut(input: CloseOutInput): CloseOutApi {
  const { events, projects, people } = input;
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const cache = new Map<ProjectId, CloseOutView | null>();

  const closeOut = (projectId: ProjectId): CloseOutView | null => {
    if (cache.has(projectId)) return cache.get(projectId) ?? null;
    const p = projects.find((x) => x.id === projectId);
    let view: CloseOutView | null = null;
    if (p && p.phase !== "draft") {
      const board = input.stageBoard(projectId);
      const handedOver = p.phase === "handed-over";
      const built = handedOver || (!!board && board.stages.length > 0 && board.stages.every((s) => s.state === "complete"));
      const lastDone = built ? (board?.stages[board.stages.length - 1]?.completedOn ?? null) : null;
      const builtOn = lastDone && !(p.portalFrom && datePart(lastDone) < p.portalFrom) ? datePart(lastDone) : null;
      const inspected = inspectionEventOf(events, projectId);
      const handed = handoverEventOf(events, projectId);
      const by = (id: PersonId) => ({ by: id, byName: personOf(id)?.name ?? id });
      const inspection: CloseOutView["inspection"] = inspected
        ? { on: inspected.on, certificate: inspected.certificate ?? "", at: inspected.at, ...by(inspected.by), recorded: true }
        : built && p.inspectedOn
          ? { on: p.inspectedOn, certificate: "", recorded: false }
          : null;
      const handover: CloseOutView["handover"] = handed
        ? { on: handed.on, at: handed.at, ...by(handed.by), recorded: true }
        : handedOver
          ? { on: p.handedOverOn ?? "", recorded: false }
          : null;
      const state: CloseOutState = handedOver ? "handed-over" : !built ? "not-yet" : inspection ? "to-hand-over" : "to-inspect";
      const unpaid = input.payments(projectId).filter((s) => s.state !== "paid");
      const officeClear = unpaid.length === 0;
      const officeWords = officeClear ? "" : unpaid.length === 1 ? `${unpaid[0].instalmentLabel} is not received yet` : `${unpaid.length} instalments are not received yet`;
      const manager = input.projectManagerOf(projectId);
      const managerFirst = manager ? (personOf(manager)?.first ?? "") : "";
      const waitingOn = managerFirst ? `Waiting for ${managerFirst}` : "Waiting for the office";
      const on = (day: string) => (isIsoDay(day) ? ` ${closeOutDayWords(day)}` : "");
      const planStart = p.plan?.preStart ?? p.signedOn ?? null;
      const inspectionFrom = builtOn ?? (isIsoDay(planStart) ? datePart(planStart) : null);
      const handoverFrom = inspection && isIsoDay(inspection.on) ? datePart(inspection.on) : inspectionFrom;
      const steps: CloseOutView["steps"] = [
        {
          key: "inspection",
          title: "Final inspection",
          state: inspection || handedOver ? "done" : state === "to-inspect" ? "current" : "to-come",
          words: inspection
            ? `Done${on(inspection.on)}${inspection.certificate ? " · Completion certificate (NOC) received" : ""}`
            : handedOver
              ? "Done"
              : state === "to-inspect"
                ? waitingOn
                : "After stage 10",
        },
        {
          key: "handover",
          title: "Hand over",
          state: handedOver ? "done" : state === "to-hand-over" ? "current" : "to-come",
          words: handedOver
            ? `Handed over${on(handover?.on ?? "")}`
            : state === "to-hand-over"
              ? officeClear
                ? waitingOn
                : "Waiting for the office"
              : "After the final inspection",
        },
      ];
      view = {
        projectId,
        projectName: p.name,
        state,
        builtOn,
        inspectionFrom,
        handoverFrom,
        inspection,
        handover,
        officeClear,
        officeWords,
        manager,
        managerFirst,
        steps,
        words:
          state === "handed-over"
            ? `Handed over${on(handover?.on ?? "")}`
            : state === "to-hand-over"
              ? officeClear
                ? "Ready to hand over"
                : "Waiting for the office"
              : state === "to-inspect"
                ? "Final inspection to record"
                : "",
        href: `${PROJECT_HREF.project(projectId)}#${CLOSE_OUT_ANCHOR}`,
      };
    }
    cache.set(projectId, view);
    return view;
  };

  const canCloseOut = (projectId: ProjectId, by: PersonId): boolean => {
    const me = personOf(by);
    if (!me || !me.active) return false;
    return me.role === "admin" || input.projectManagerOf(projectId) === by;
  };

  const inspectionProblem = (projectId: ProjectId, by: PersonId): CloseOutProblem | null => {
    const view = closeOut(projectId);
    if (!view) return "not-found";
    if (!canCloseOut(projectId, by)) return "not-allowed";
    if (view.state === "handed-over") return "handed-over";
    if (view.state === "not-yet") return "not-built";
    if (view.inspection) return "inspected";
    return null;
  };

  const handoverProblem = (projectId: ProjectId, by: PersonId): CloseOutProblem | null => {
    const view = closeOut(projectId);
    if (!view) return "not-found";
    if (!canCloseOut(projectId, by)) return "not-allowed";
    if (view.state === "handed-over") return "handed-over";
    if (view.state === "not-yet") return "not-built";
    if (!view.inspection) return "not-inspected";
    if (!view.officeClear) return "office";
    return null;
  };

  return { closeOut, canCloseOut, inspectionProblem, handoverProblem };
}

// ---- The record and the client's chat ----

/** The record's line for a close-out act, or null for any other event. */
export function closeOutLogWords(event: FirmEvent, projectName: (id: ProjectId) => string): { projectId: ProjectId; action: string; detail?: string } | null {
  if (event.kind === "close-out.inspected")
    return {
      projectId: event.projectId,
      action: `Recorded the final inspection of ${projectName(event.projectId)}, done ${closeOutDayWords(event.on)}.`,
      detail: event.certificate ? `Completion certificate (NOC) received: ${event.certificate}` : undefined,
    };
  if (event.kind === "close-out.handed-over")
    return { projectId: event.projectId, action: `Handed over ${projectName(event.projectId)} on ${closeOutDayWords(event.on)}.` };
  return null;
}

/** What the client reads in her chat when the inspection is done and when her house is handed over, or null. */
export function closeOutChatWords(event: FirmEvent): string | null {
  if (event.kind === "close-out.inspected")
    return `The final inspection of your house was done on ${closeOutDayWords(event.on)}.${event.certificate ? " The completion certificate (NOC) is received." : ""}`;
  if (event.kind === "close-out.handed-over") return `Your house was handed over on ${closeOutDayWords(event.on)}.`;
  return null;
}
