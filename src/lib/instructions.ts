/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import {
  INSTRUCTION_KIND_WORDS,
  INSTRUCTION_KINDS,
  type InstructionEventKind,
  type InstructionKind,
  type InstructionMaterial,
} from "./change-data";
import {
  isHeadArchitect,
  isProjectManager,
  type CatalogueItem,
  type FirmEvent,
  type LogEntry,
  type Person,
  type PersonId,
  type ProjectId,
} from "./firm-data";
import { datePart, formatShortDate, listWords } from "./format";
import type { Tone } from "./portal";
import { PROJECT_HREF } from "./project-routes";
import { isOpenChange, type SiteChangeRecord } from "./site-changes";
import { ARCHITECT_PLACE_HREF, instructionAnchor, SITE_PLACE_HREF } from "./staff-routes";
import { milestoneStage } from "./workflow-template";
import { seedRecords } from "./seed";

// Instructions to site (Poetry, 12 Dec, D13): the architect's (or the Project Manager's)
// instructions for one stage ("the client changed this window to a door, redo it"), stop / pause
// / hold orders, and material changes, sent to the house's site people; and, made by the portal,
// a hold task for every open client change on a stage, red until the architect uploads the
// revised drawing, then green ("Work resumes") until the site marks it done. Pure: the seed
// (change-data.ts) and the events recorded in this tab. deriveFirm puts the API on the Firm.

/**
 * new: sent, not started. doing: started. paused: an engineer paused it (with a reason), or a
 * pause order in force. on-hold: a stop or hold order in force, or a client change holding the
 * stage. done: finished. lifted: an order lifted, an instruction withdrawn, a client change closed.
 */
export type InstructionState = "new" | "doing" | "paused" | "on-hold" | "done" | "lifted";

const STATE_WORDS: Record<InstructionState, string> = {
  new: "New",
  doing: "Doing",
  paused: "Paused",
  "on-hold": "On hold",
  done: "Done",
  lifted: "Lifted",
};

const STATE_TONE: Record<InstructionState, Tone> = {
  new: "waiting",
  doing: "progress",
  paused: "waiting",
  "on-hold": "late",
  done: "done",
  lifted: "done",
};

/** An order: holds or pauses the stage while in force. */
const ORDERS = new Set<InstructionKind>(["stop", "pause", "hold"]);

/** An instruction as the record has it. */
export type InstructionRecord = {
  id: string;
  projectId: ProjectId;
  n: number;
  kind: InstructionKind;
  text: string;
  material?: InstructionMaterial;
  to: PersonId[];
  from: PersonId;
  at: string;
  /** Each state set on it, oldest first. */
  history: { state: "doing" | "paused" | "done"; note?: string; at: string; by: PersonId }[];
  lifted?: { note?: string; at: string; by: PersonId };
};

type InstructionEvent = Extract<FirmEvent, { kind: InstructionEventKind }>;

function isInstructionEvent(e: { kind: string }): e is InstructionEvent {
  return INSTRUCTION_KINDS.has(e.kind);
}

/** Every instruction sent, the seed's and this tab's, with what the site did. A hold's own states ("hold:<changeId>") are kept apart (holdStates). */
export function instructionRecords(events: FirmEvent[]): { records: InstructionRecord[]; holdStates: Map<string, InstructionRecord["history"]> } {
  const records: InstructionRecord[] = [];
  const holdStates = new Map<string, InstructionRecord["history"]>();
  const all = [...(seedRecords().instructionEvents as unknown as FirmEvent[]), ...events];
  for (const e of all) {
    // A person's instructions handed to someone else (People > Deactivate): the new name reads and acts on them.
    if (e.kind === "work.passed") {
      for (const r of records) {
        if (e.instructions?.includes(r.id) && r.to.includes(e.from)) r.to = [...new Set(r.to.map((id) => (id === e.from ? e.to : id)))];
      }
      continue;
    }
    if (!isInstructionEvent(e)) continue;
    if (e.kind === "instruction.sent") {
      if (records.some((r) => r.id === e.instructionId)) continue;
      records.push({ id: e.instructionId, projectId: e.projectId, n: e.n, kind: e.type, text: e.text, material: e.material, to: [...e.to], from: e.by, at: e.at, history: [] });
      continue;
    }
    if (e.instructionId.startsWith("hold:")) {
      if (e.kind === "instruction.state") holdStates.set(e.instructionId, [...(holdStates.get(e.instructionId) ?? []), { state: e.state, note: e.note, at: e.at, by: e.by }]);
      continue;
    }
    const r = records.find((x) => x.id === e.instructionId);
    if (!r || r.lifted) continue;
    if (e.kind === "instruction.lifted") r.lifted = { note: e.note, at: e.at, by: e.by };
    else if (!ORDERS.has(r.kind) && r.history[r.history.length - 1]?.state !== "done") r.history.push({ state: e.state, note: e.note, at: e.at, by: e.by });
  }
  return { records, holdStates };
}

/**
 * Every stop, hold and pause order a stage has had, in force or lifted, as day spans (from the day
 * it was sent to the day it was lifted, or null while in force): the stage board pauses the stage's
 * clock for them, so the site is not late for the office's order (site-stages.ts).
 */
export function orderSpansOf(records: InstructionRecord[], projectId: ProjectId, n: number): { id: string; kind: "stop" | "hold" | "pause"; from: string; to: string | null; by: PersonId }[] {
  return records
    .filter((r) => r.projectId === projectId && r.n === n && ORDERS.has(r.kind))
    .map((r) => ({ id: r.id, kind: r.kind as "stop" | "hold" | "pause", from: datePart(r.at), to: r.lifted ? datePart(r.lifted.at) : null, by: r.from }));
}

/** The stop, hold and pause orders in force on a stage, for the stage board (site-stages.ts). */
export function ordersInForce(records: InstructionRecord[], projectId: ProjectId, n: number): { id: string; kind: "stop" | "hold" | "pause"; since: string; by: PersonId }[] {
  return records
    .filter((r) => r.projectId === projectId && r.n === n && ORDERS.has(r.kind) && !r.lifted)
    .map((r) => ({ id: r.id, kind: r.kind as "stop" | "hold" | "pause", since: r.at, by: r.from }));
}

export type InstructionView = {
  /** "in-e40", or a client change's hold: "hold:sc-e12". */
  id: string;
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  n: number;
  /** "Stage 4". */
  stageName: string;
  work: string;
  kind: InstructionKind;
  /** "Instruction", "Stop work", "Pause work", "Hold", "Material change", "Client change". */
  kindWords: string;
  text: string;
  material?: InstructionMaterial;
  /** "Solid blocks: 4 inch to 6 inch". */
  materialWords: string;
  /** Who sent it (a client change's hold: the client who asked). */
  from: PersonId;
  fromName: string;
  fromFirst: string;
  to: PersonId[];
  /** "Suresh and Manjunath". */
  toWords: string;
  /** When it was sent (a hold: when the change was raised). */
  at: string;
  state: InstructionState;
  /** "New", "Doing", "Paused", "On hold", "Done", "Lifted"; a hold that turned green: "Work resumes". */
  stateWords: string;
  tone: Tone;
  /** When it reached its state. */
  since: string;
  /** The reason given with the latest pause, or the note it was lifted with. */
  note?: string;
  history: { state: InstructionState; note?: string; at: string; by: PersonId; byName: string }[];
  /** A client change's hold. */
  changeId?: string;
  /** A stop, hold or pause order (not a task to do). */
  order: boolean;
  /** An order in force, or a client change holding the stage. */
  inForce: boolean;
  /** Not done and not lifted. */
  open: boolean;
  /** On the site's Tasks page. */
  href: string;
  /** Its stage's screen. */
  stageHref: string;
};

/** The top of a Tasks page: "2 new · 1 on hold · 1 paused · 1 material change". */
export type TasksSummary = { new: number; doing: number; paused: number; onHold: number; material: number; words: string };

export type TasksInbox = { summary: TasksSummary; items: InstructionView[] };

/** Why an instruction writer refused. */
export type InstructionProblem = "not-allowed" | "not-found" | "stage" | "kind" | "text" | "people" | "material" | "state" | "note";

export const INSTRUCTION_PROBLEM_WORDS: Record<InstructionProblem, string> = {
  "not-allowed": "This is not yours to do",
  "not-found": "This instruction is not here",
  stage: "Choose a stage, 1 to 10",
  kind: "Choose what it is",
  text: "Write the instruction",
  people: "Choose who it is for",
  material: "Choose the material",
  state: "It has moved on. Look again",
  note: "Say why you are pausing it",
};

/** The longest instruction or note, in characters. */
export const INSTRUCTION_TEXT_MAX = 400;

export type InstructionApi = {
  /** Every instruction and hold, or a house's: open first, newest first. */
  instructions: (projectId?: ProjectId) => InstructionView[];
  instruction: (id: string) => InstructionView | undefined;
  instructionsForStage: (projectId: ProjectId, n: number) => InstructionView[];
  /** A site person's Tasks: what was sent to them (the Project Manager: everything on his houses) and the holds on their houses. */
  tasksInbox: (personId: PersonId) => TasksInbox;
  /** What a person sent, newest first (the architect's "Sent to site"). */
  sentInstructions: (personId: PersonId) => InstructionView[];
  /** May `by` send an instruction on this house: its architects, the Head Architect, its Project Manager, the admin. */
  canSendInstruction: (projectId: ProjectId, by: PersonId) => boolean;
  /** Who an instruction from `by` goes to by default: the house's site people (engineers and its Project Manager) but the sender. */
  instructionRecipients: (projectId: ProjectId, by: PersonId) => PersonId[];
  /** May `by` set this state on it (a recipient, on a task to do or a hold that turned green). */
  canSetInstructionState: (id: string, state: "doing" | "paused" | "done", by: PersonId) => boolean;
  /** May `by` lift it (an order, or withdraw an instruction): the sender, the house's architects, its Project Manager, the admin. */
  canLiftInstruction: (id: string, by: PersonId) => boolean;
  nextInstructionId: string;
};

type HouseLike = { id: ProjectId; name: string; code: string; phase: string; team: { head: PersonId; architects: PersonId[]; engineers: PersonId[] } };

type InstructionsInput = {
  events: FirmEvent[];
  records: InstructionRecord[];
  holdStates: Map<string, InstructionRecord["history"]>;
  changes: SiteChangeRecord[];
  projects: HouseLike[];
  people: Person[];
  catalogue: CatalogueItem[];
  projectManagerOf: (projectId: ProjectId) => PersonId | null;
  /** The client who raised a change, by name, when she is not a person here. */
  clientName: (projectId: ProjectId, by: PersonId) => { name: string; first: string };
};

export function deriveInstructions(input: InstructionsInput): InstructionApi {
  const { records, projects, people, changes, events } = input;
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);
  const firstOf = (id: PersonId) => personOf(id)?.first ?? id;
  const nameOf = (id: PersonId) => personOf(id)?.name ?? id;

  /** The house's site people: its engineers and its Project Manager. */
  const sitePeopleOf = (projectId: ProjectId): PersonId[] => {
    const p = projectOf(projectId);
    const pm = input.projectManagerOf(projectId);
    return [...new Set([...(p?.team.engineers ?? []), ...(pm ? [pm] : [])])].filter((id) => personOf(id)?.active);
  };
  const materialWords = (m?: InstructionMaterial) => {
    if (!m) return "";
    const item = input.catalogue.find((c) => c.id === m.material)?.name ?? m.material;
    const size = m.from && m.to ? `${m.from} to ${m.to}` : (m.to ?? m.sub ?? "");
    return size ? `${item}: ${size}` : item;
  };
  const base = (projectId: ProjectId, n: number) => {
    const p = projectOf(projectId);
    return {
      projectId,
      projectName: p?.name ?? projectId,
      projectCode: p?.code ?? "",
      n,
      stageName: `Stage ${n}`,
      work: milestoneStage(n)?.short ?? "",
      stageHref: PROJECT_HREF.stage(projectId, n),
    };
  };

  const sent: InstructionView[] = records.map((r) => {
    const order = ORDERS.has(r.kind);
    const last = r.history.at(-1);
    const state: InstructionState = r.lifted ? "lifted" : order ? (r.kind === "pause" ? "paused" : "on-hold") : (last?.state ?? "new");
    const since = r.lifted?.at ?? (order ? r.at : (last?.at ?? r.at));
    const history: InstructionView["history"] = [
      ...r.history.map((h) => ({ ...h, byName: nameOf(h.by) })),
      ...(r.lifted ? [{ state: "lifted" as const, note: r.lifted.note, at: r.lifted.at, by: r.lifted.by, byName: nameOf(r.lifted.by) }] : []),
    ];
    return {
      id: r.id,
      ...base(r.projectId, r.n),
      kind: r.kind,
      kindWords: INSTRUCTION_KIND_WORDS[r.kind],
      text: r.text,
      material: r.material,
      materialWords: materialWords(r.material),
      from: r.from,
      fromName: nameOf(r.from),
      fromFirst: firstOf(r.from),
      to: [...r.to],
      toWords: listWords(r.to.map(firstOf)),
      at: r.at,
      state,
      stateWords: STATE_WORDS[state],
      tone: STATE_TONE[state],
      since,
      note: r.lifted?.note ?? (state === "paused" ? last?.note : undefined),
      history,
      order,
      inForce: order && !r.lifted,
      open: state !== "done" && state !== "lifted",
      href: `${SITE_PLACE_HREF.tasks}#${instructionAnchor(r.id)}`,
    };
  });

  // A hold task for every client change: red (on hold) while it is open, green ("Work resumes")
  // once the revised drawing is up, then the site's own states; lifted when the change closed.
  const holds: InstructionView[] = changes.map((c) => {
    const id = `hold:${c.id}`;
    const own = input.holdStates.get(id) ?? [];
    const after = c.revised ? own.filter((h) => h.at >= (c.revised?.at ?? "")) : [];
    const last = after.at(-1);
    const closed = c.state === "withdrawn" || c.state === "no-change" || c.state === "declined" || c.state === "cancelled";
    const state: InstructionState = closed ? "lifted" : isOpenChange(c.state) ? "on-hold" : (last?.state ?? "new");
    const client = input.clientName(c.projectId, c.raisedBy);
    const since = closed ? (c.closed?.at ?? c.raisedAt) : state === "on-hold" ? c.raisedAt : (last?.at ?? c.revised?.at ?? c.raisedAt);
    return {
      id,
      ...base(c.projectId, c.n),
      kind: "change",
      kindWords: INSTRUCTION_KIND_WORDS.change,
      text: c.what,
      materialWords: "",
      from: c.raisedBy,
      fromName: client.name,
      fromFirst: client.first,
      to: sitePeopleOf(c.projectId),
      toWords: listWords(sitePeopleOf(c.projectId).map(firstOf)),
      at: c.raisedAt,
      state,
      stateWords: state === "new" ? "Work resumes" : state === "lifted" ? "No change · work goes on" : STATE_WORDS[state],
      tone: state === "new" ? "done" : STATE_TONE[state],
      since,
      note: closed ? c.closed?.note : undefined,
      history: after.map((h) => ({ ...h, byName: nameOf(h.by) })),
      changeId: c.id,
      order: false,
      inForce: isOpenChange(c.state),
      open: state !== "done" && state !== "lifted",
      href: `${SITE_PLACE_HREF.tasks}#${instructionAnchor(id)}`,
    };
  });

  const all = [...sent, ...holds];
  const rank: Record<InstructionState, number> = { "on-hold": 0, new: 1, paused: 2, doing: 3, done: 4, lifted: 5 };
  const ordered = [...all].sort((a, b) => Number(b.open) - Number(a.open) || (a.open ? rank[a.state] - rank[b.state] : 0) || b.at.localeCompare(a.at));
  const instructionOf = (id: string) => all.find((x) => x.id === id);

  const summaryOf = (items: InstructionView[]): TasksSummary => {
    const open = items.filter((x) => x.open);
    const s = {
      new: open.filter((x) => x.state === "new").length,
      doing: open.filter((x) => x.state === "doing").length,
      paused: open.filter((x) => x.state === "paused").length,
      onHold: open.filter((x) => x.state === "on-hold").length,
      material: open.filter((x) => x.kind === "material").length,
    };
    const parts = [
      s.new ? `${s.new} new` : "",
      s.onHold ? `${s.onHold} on hold` : "",
      s.paused ? `${s.paused} paused` : "",
      s.doing ? `${s.doing} doing` : "",
      s.material ? `${s.material} material ${s.material === 1 ? "change" : "changes"}` : "",
    ].filter(Boolean);
    return { ...s, words: parts.length > 0 ? parts.join(" · ") : "Nothing new" };
  };

  const isAdmin = (by: PersonId) => personOf(by)?.role === "admin" && !!personOf(by)?.active;
  const architectOn = (projectId: ProjectId, by: PersonId) => {
    const p = projectOf(projectId);
    const me = personOf(by);
    return !!p && !!me && me.active && me.role === "architect" && (p.team.head === by || p.team.architects.includes(by) || isHeadArchitect(by));
  };
  const pmOf = (projectId: ProjectId, by: PersonId) => input.projectManagerOf(projectId) === by;
  const canSendInstruction = (projectId: ProjectId, by: PersonId) => {
    const p = projectOf(projectId);
    if (!p || p.phase === "draft" || p.phase === "handed-over") return false;
    return architectOn(projectId, by) || pmOf(projectId, by) || isAdmin(by);
  };

  const tasksInbox = (personId: PersonId): TasksInbox => {
    const me = personOf(personId);
    if (!me) return { summary: summaryOf([]), items: [] };
    // The Project Manager sees everything on the houses he manages; anyone else what reached them.
    const managed = new Set(isProjectManager(personId) ? projects.filter((p) => input.projectManagerOf(p.id) === personId).map((p) => p.id) : []);
    const items = ordered.filter((x) => x.to.includes(personId) || (me.role === "site" && managed.has(x.projectId)));
    return { summary: summaryOf(items), items };
  };

  return {
    instructions: (projectId) => (projectId ? ordered.filter((x) => x.projectId === projectId) : ordered),
    instruction: instructionOf,
    instructionsForStage: (projectId, n) => ordered.filter((x) => x.projectId === projectId && x.n === n),
    tasksInbox,
    // What one person sent, each opening where the sender keeps it: an architect's "Sent to site"
    // on his Tasks, the Project Manager's (site) Tasks.
    sentInstructions: (personId) =>
      sent
        .filter((x) => x.from === personId)
        .map((x) => (personOf(personId)?.role === "architect" ? { ...x, href: `${ARCHITECT_PLACE_HREF.tasks}#${instructionAnchor(x.id)}` } : x))
        .sort((a, b) => b.at.localeCompare(a.at)),
    canSendInstruction,
    instructionRecipients: (projectId, by) => sitePeopleOf(projectId).filter((id) => id !== by),
    canSetInstructionState: (id, state, by) => {
      const x = instructionOf(id);
      if (!x || !x.to.includes(by) || x.order) return false;
      if (x.kind === "change" && (x.state === "on-hold" || x.state === "lifted")) return false;
      if (x.state === "done" || x.state === "lifted") return false;
      if (state === "paused") return x.state === "doing" || x.state === "new";
      if (state === "doing") return x.state === "new" || x.state === "paused";
      return true;
    },
    canLiftInstruction: (id, by) => {
      const x = instructionOf(id);
      if (!x || x.kind === "change" || x.state === "lifted" || x.state === "done") return false;
      return x.from === by || architectOn(x.projectId, by) || pmOf(x.projectId, by) || isAdmin(by);
    },
    nextInstructionId: `in-e${events.length + 1}`,
  };
}

// ---- The record's words ----

type Words = Pick<LogEntry, "action"> & Partial<Pick<LogEntry, "projectId" | "reason" | "detail">>;

/** The record log's line for an instruction event, or null for another kind. */
export function instructionLogWords(event: FirmEvent, events: FirmEvent[], projectName: (id: ProjectId) => string, name: (id: PersonId) => string): Words | null {
  if (!isInstructionEvent(event)) return null;
  const sentEvent = [...(seedRecords().instructionEvents as unknown as FirmEvent[]), ...events].find(
    (e): e is Extract<FirmEvent, { kind: "instruction.sent" }> => e.kind === "instruction.sent" && e.instructionId === event.instructionId,
  );
  const changeOf = (id: string) =>
    [...(seedRecords().siteChangeEvents as unknown as FirmEvent[]), ...events].find(
      (e): e is Extract<FirmEvent, { kind: "site-change.raised" }> => e.kind === "site-change.raised" && e.changeId === id,
    );
  const change = event.instructionId.startsWith("hold:") ? changeOf(event.instructionId.slice("hold:".length)) : undefined;
  const what = sentEvent ? `"${sentEvent.text}"` : change ? `the work on the change "${change.what}"` : "an instruction";
  const on = projectName(event.projectId);
  switch (event.kind) {
    case "instruction.sent":
      return {
        projectId: event.projectId,
        action: `Sent ${INSTRUCTION_KIND_WORDS[event.type].toLowerCase()} for stage ${event.n} of ${on} to ${listWords(event.to.map(name))}.`,
        detail: event.text,
      };
    case "instruction.state":
      return {
        projectId: event.projectId,
        action: event.state === "doing" ? `Started ${what} on ${on}.` : event.state === "paused" ? `Paused ${what} on ${on}.` : `Finished ${what} on ${on}.`,
        reason: event.note || undefined,
      };
    case "instruction.lifted":
      return { projectId: event.projectId, action: `Lifted ${what} on ${on}.`, reason: event.note || undefined };
  }
}

/** "Sent 12 Dec". */
export function sentWords(at: string): string {
  return `Sent ${formatShortDate(datePart(at))}`;
}
