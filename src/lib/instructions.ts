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
import { datePart, listWords } from "./format";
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
export const ORDERS = new Set<InstructionKind>(["stop", "pause", "hold"]);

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
  history: { state: "doing" | "paused" | "done"; note?: string; at: string; by: PersonId; answersBefore?: number }[];
  lifted?: { note?: string; at: string; by: PersonId };
  /** Answers: the sender's to a pause reason (F40), the architect's to the site's question (F41). */
  answers: { note: string; at: string; by: PersonId }[];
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
      records.push({ id: e.instructionId, projectId: e.projectId, n: e.n, kind: e.type, text: e.text, material: e.material, to: [...e.to], from: e.by, at: e.at, history: [], answers: [] });
      continue;
    }
    if (e.instructionId.startsWith("hold:")) {
      if (e.kind === "instruction.state") holdStates.set(e.instructionId, [...(holdStates.get(e.instructionId) ?? []), { state: e.state, note: e.note, at: e.at, by: e.by }]);
      continue;
    }
    const r = records.find((x) => x.id === e.instructionId);
    if (!r || r.lifted) continue;
    if (e.kind === "instruction.lifted") r.lifted = { note: e.note, at: e.at, by: e.by };
    else if (e.kind === "instruction.answered") r.answers.push({ note: e.note, at: e.at, by: e.by });
    else if (r.kind === "question") continue;
    // How many answers came before this state, so an answer stands only for the pause after it (by order, not the clock's minute).
    else if (!ORDERS.has(r.kind) && r.history[r.history.length - 1]?.state !== "done") r.history.push({ state: e.state, note: e.note, at: e.at, by: e.by, answersBefore: r.answers.length });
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
  /**
   * The answer that stands: the sender's to the latest pause (F40), the architect's to a
   * question (F41). Undefined until one is given (after the latest pause, for a pause).
   */
  answer?: { note: string; at: string; by: PersonId; byFirst: string };
  /** Paused by a recipient with a reason the sender has not answered yet (F40). */
  awaitsAnswer: boolean;
  /** Who answers that pause now: the sender while on the house, else its Project Head (an architect's) or Project Manager (the site's). */
  answerBy: PersonId[];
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

/**
 * The top of a Tasks page: "2 new · 1 on hold · 1 paused · 1 to come · 1 material change". A
 * change's hold on a stage still to come counts as "to come", not on hold (F52).
 */
export type TasksSummary = { new: number; doing: number; paused: number; onHold: number; toCome: number; material: number; words: string };

export type TasksInbox = { summary: TasksSummary; items: InstructionView[] };

/** Why an instruction writer refused. */
export type InstructionProblem = "not-allowed" | "not-found" | "stage" | "kind" | "text" | "people" | "material" | "state" | "note" | "finished" | "not-building";

export const INSTRUCTION_PROBLEM_WORDS: Record<InstructionProblem, string> = {
  "not-allowed": "This is not yours to do",
  "not-found": "This instruction is not here",
  stage: "Choose a stage, 1 to 10",
  kind: "Choose what it is",
  text: "Write the instruction",
  people: "Choose who it is for",
  material: "Choose the material",
  state: "Someone else has changed this instruction since you opened it. Open it again to see where it stands",
  note: "Say why you are pausing it",
  finished: "This stage is complete: there is no work to stop",
  "not-building": "The site has not started: there is no work to stop",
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
  /** May `by` lift it (an order, or withdraw an instruction): the sender, the house's architects, its Project Manager, the admin. A question: its asker (withdraw it, or close it once answered). */
  canLiftInstruction: (id: string, by: PersonId) => boolean;
  /** May `by` answer it: the sender, to a recipient's pause reason (F40); an architect on the house, to the site's question (F41). */
  canAnswerInstruction: (id: string, by: PersonId) => boolean;
  /** May `by` ask the architect a question on this house (F41): its Project Manager or one of its project engineers, while it is being built. */
  canAskArchitect: (projectId: ProjectId, by: PersonId) => boolean;
  /** Who the site's question goes to: the house's Project Head, else the Head Architect. */
  questionRecipients: (projectId: ProjectId) => PersonId[];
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
  /** Is this stage open now: a client change holds a stage only while it is (F52). */
  stageOpen: (projectId: ProjectId, n: number) => boolean;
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

  const isAdmin = (by: PersonId) => personOf(by)?.role === "admin" && !!personOf(by)?.active;
  const architectOn = (projectId: ProjectId, by: PersonId) => {
    const p = projectOf(projectId);
    const me = personOf(by);
    return !!p && !!me && me.active && me.role === "architect" && (p.team.head === by || p.team.architects.includes(by) || isHeadArchitect(by));
  };
  const pmOf = (projectId: ProjectId, by: PersonId) => input.projectManagerOf(projectId) === by;
  /** The house's Project Head, else the Head Architect: who answers the site's questions. */
  const questionTo = (projectId: ProjectId): PersonId[] => {
    const head = projectOf(projectId)?.team.head;
    if (head && personOf(head)?.active) return [head];
    const chief = people.find((x) => x.active && isHeadArchitect(x.id));
    return chief ? [chief.id] : [];
  };
  /**
   * Who answers a pause on an instruction (F40): its sender while they still hold the house; once
   * they are off it (or switched off), the house's Project Head for an architect's instruction,
   * its Project Manager for the site's, so the question never waits on someone who cannot see it.
   */
  const pauseAnswerer = (projectId: ProjectId, from: PersonId): PersonId[] => {
    const sender = personOf(from);
    if (sender?.role === "architect" && architectOn(projectId, from)) return [from];
    if (sender?.role === "site" && sender.active && sitePeopleOf(projectId).includes(from)) return [from];
    if (sender?.role === "admin" && sender.active) return [from];
    if (sender?.role === "site") {
      const pm = input.projectManagerOf(projectId);
      return pm && personOf(pm)?.active ? [pm] : [];
    }
    return questionTo(projectId);
  };
  /**
   * Who an open instruction is with now: those it was sent to who are still on the house; when
   * none are left, the house's site people as they stand (as a client change's hold goes). A
   * question goes to the house's Project Head as it stands (F41), not the one asked at the time.
   */
  const recipientsNow = (r: InstructionRecord, open: boolean): PersonId[] => {
    if (!open) return [...r.to];
    if (r.kind === "question") return questionTo(r.projectId);
    const onHouse = sitePeopleOf(r.projectId);
    const still = r.to.filter((id) => onHouse.includes(id));
    return still.length > 0 ? still : onHouse.filter((id) => id !== r.from);
  };

  const sent: InstructionView[] = records.map((r) => {
    const order = ORDERS.has(r.kind);
    const question = r.kind === "question";
    const last = r.history.at(-1);
    // A question is asked (new) until the architect answers it (done); its asker closes it (lifted).
    const state: InstructionState = r.lifted ? "lifted" : question ? (r.answers.length > 0 ? "done" : "new") : order ? (r.kind === "pause" ? "paused" : "on-hold") : (last?.state ?? "new");
    // The answer that stands: a question's latest; a pause's, given after that pause.
    const latest = r.answers.at(-1);
    const standing = latest && (question || (state === "paused" && last && r.answers.length > (last.answersBefore ?? 0))) ? latest : undefined;
    const since = r.lifted?.at ?? (order ? r.at : (last?.at ?? r.at));
    const to = recipientsNow(r, state !== "done" && state !== "lifted");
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
      to,
      toWords: listWords(to.map(firstOf)),
      at: r.at,
      state,
      stateWords: question ? (state === "new" ? "Asked" : state === "done" ? "Answered" : "Closed") : STATE_WORDS[state],
      tone: question && state === "new" ? "waiting" : STATE_TONE[state],
      since: question && standing ? standing.at : since,
      note: r.lifted?.note ?? (state === "paused" ? last?.note : undefined),
      answer: standing ? { ...standing, byFirst: firstOf(standing.by) } : undefined,
      // Paused by someone it was sent to, or by whoever it fell to once they all left the house.
      awaitsAnswer: !question && state === "paused" && !!last?.note && !standing && (r.to.includes(last.by) || to.includes(last.by)),
      answerBy: !question && state === "paused" ? pauseAnswerer(r.projectId, r.from) : [],
      history,
      order,
      inForce: order && !r.lifted,
      open: state !== "done" && state !== "lifted",
      href: `${SITE_PLACE_HREF.tasks}#${instructionAnchor(r.id)}`,
    };
  });

  // A hold task for every client change: red (on hold) while it is open, green ("Work resumes")
  // once the revised drawing is up, then the site's own states; lifted when the change closed.
  // A change on a stage still to come holds nothing yet: its card reads "Stage to come", is not
  // counted on hold, and turns red when the stage opens (F52).
  const holds: InstructionView[] = changes.map((c) => {
    const id = `hold:${c.id}`;
    const own = input.holdStates.get(id) ?? [];
    const after = c.revised ? own.filter((h) => h.at >= (c.revised?.at ?? "")) : [];
    const last = after.at(-1);
    const closed = c.state === "withdrawn" || c.state === "no-change" || c.state === "declined" || c.state === "cancelled";
    const state: InstructionState = closed ? "lifted" : isOpenChange(c.state) ? "on-hold" : (last?.state ?? "new");
    const holding = state === "on-hold" && input.stageOpen(c.projectId, c.n);
    const waiting = state === "on-hold" && !holding;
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
      stateWords: waiting ? "Stage to come" : state === "new" ? "Work resumes" : state === "lifted" ? "No change · work goes on" : STATE_WORDS[state],
      tone: waiting ? "waiting" : state === "new" ? "done" : STATE_TONE[state],
      since,
      note: closed ? c.closed?.note : undefined,
      awaitsAnswer: false,
      answerBy: [],
      history: after.map((h) => ({ ...h, byName: nameOf(h.by) })),
      changeId: c.id,
      order: false,
      inForce: holding,
      open: state !== "done" && state !== "lifted",
      href: `${SITE_PLACE_HREF.tasks}#${instructionAnchor(id)}`,
    };
  });

  const all = [...sent, ...holds];
  const rank: Record<InstructionState, number> = { "on-hold": 0, new: 1, paused: 2, doing: 3, done: 4, lifted: 5 };
  // A change's hold on a stage still to come sits below the work to do now.
  const rankOf = (x: InstructionView) => (x.kind === "change" && x.state === "on-hold" && !x.inForce ? 3.5 : rank[x.state]);
  const ordered = [...all].sort((a, b) => Number(b.open) - Number(a.open) || (a.open ? rankOf(a) - rankOf(b) : 0) || b.at.localeCompare(a.at));
  const instructionOf = (id: string) => all.find((x) => x.id === id);

  const summaryOf = (items: InstructionView[]): TasksSummary => {
    const open = items.filter((x) => x.open);
    const s = {
      new: open.filter((x) => x.state === "new").length,
      doing: open.filter((x) => x.state === "doing").length,
      paused: open.filter((x) => x.state === "paused").length,
      // Holding work now: an order in force, or a change on its open stage (not one still to come).
      onHold: open.filter((x) => x.state === "on-hold" && x.inForce).length,
      // A change's hold on a stage still to come: on no other chip, so the chips add up to the cards.
      toCome: open.filter((x) => x.state === "on-hold" && !x.inForce).length,
      material: open.filter((x) => x.kind === "material").length,
    };
    const parts = [
      s.new ? `${s.new} new` : "",
      s.onHold ? `${s.onHold} on hold` : "",
      s.paused ? `${s.paused} paused` : "",
      s.doing ? `${s.doing} doing` : "",
      s.toCome ? `${s.toCome} to come` : "",
      s.material ? `${s.material} material ${s.material === 1 ? "change" : "changes"}` : "",
    ].filter(Boolean);
    return { ...s, words: parts.length > 0 ? parts.join(" · ") : "Nothing new" };
  };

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
    // The site's own questions to the architect read on their stage, not here (F41).
    // A site person taken off a house no longer has its instructions here, done ones included.
    const items = ordered.filter(
      (x) =>
        x.kind !== "question" &&
        (x.to.includes(personId) || (me.role === "site" && managed.has(x.projectId))) &&
        (me.role !== "site" || sitePeopleOf(x.projectId).includes(personId)),
    );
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
      // Only someone it is with now, still on the house (a person taken off it no longer acts on it).
      if (!x || !x.to.includes(by) || !sitePeopleOf(x.projectId).includes(by) || x.order || x.kind === "question") return false;
      if (x.kind === "change" && (x.state === "on-hold" || x.state === "lifted")) return false;
      if (x.state === "done" || x.state === "lifted") return false;
      if (state === "paused") return x.state === "doing" || x.state === "new";
      if (state === "doing") return x.state === "new" || x.state === "paused";
      return true;
    },
    canLiftInstruction: (id, by) => {
      const x = instructionOf(id);
      if (x?.kind === "question") return x.state !== "lifted" && (x.from === by || isAdmin(by));
      if (!x || x.kind === "change" || x.state === "lifted" || x.state === "done") return false;
      return x.from === by || architectOn(x.projectId, by) || pmOf(x.projectId, by) || isAdmin(by);
    },
    canAnswerInstruction: (id, by) => {
      const x = instructionOf(id);
      if (!x || x.state === "lifted") return false;
      if (x.kind === "question") return x.state === "new" && (architectOn(x.projectId, by) || isAdmin(by));
      return x.awaitsAnswer && (x.answerBy.includes(by) || isAdmin(by));
    },
    canAskArchitect: (projectId, by) => {
      const p = projectOf(projectId);
      const me = personOf(by);
      if (!p || p.phase !== "building" || !me?.active || me.role !== "site") return false;
      return (pmOf(projectId, by) || p.team.engineers.includes(by)) && questionTo(projectId).length > 0;
    },
    questionRecipients: (projectId) => questionTo(projectId),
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
    case "instruction.answered":
      return { projectId: event.projectId, action: `Answered ${what} on ${on}.`, detail: event.note };
  }
}
