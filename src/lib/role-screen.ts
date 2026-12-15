/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DrawingView } from "./drawings";
import type { Firm, RequestView, SiteFeedItem } from "./firm";
import type { PersonId, PhotoKind, ProjectId } from "./firm-data";
import { datePart, formatShortDate } from "./format";
import type { InstructionView } from "./instructions";
import type { MaterialListLine } from "./materials-list";
import type { DesignItemView, SiteStageView, Tone } from "./portal";
import { drawingAnchor, PROJECT_HREF, STAGE_SECTION } from "./project-routes";
import type { CustomerDelay, SiteChangeView } from "./site-changes";
import type { ProgressVideo } from "./site-data";
import type { StageView, WeeklyEntryView } from "./site-stages";
import { STAGE_LABELS } from "./site-data";
import { milestoneStage } from "./workflow-template";

// The one project screen for the site (engineer and Project Manager) and the architect (Poetry,
// 12 Dec, D7): the ten stages listed with their state in words a site person reads (never money),
// the latest photos, each stage's drawings line, and one stage's screen (its photos, drawings,
// orders, work, holds and changes). Every role reads the same data; only the tasks differ.
// Worked out on demand from the finished firm (like the Projects page's cards). Pure.

/** A stage's drawings line: red "2 of 5 drawings not issued", or green "Drawings issued · 4 Dec". */
export type StageDrawingsLine = {
  n: number;
  /** issued: every drawing for the stage is uploaded. not-issued: some are not. none: the stage has no drawings. */
  state: "issued" | "not-issued" | "none";
  /** The day the last of them was first uploaded (issued only). */
  on?: string;
  /** "Drawings issued · 4 Dec", "2 of 5 drawings not issued", "No drawings for this stage". */
  words: string;
  tone: Tone;
  total: number;
  issued: number;
  /** Accepted by the Project Manager. */
  accepted: number;
  /** Not uploaded and past their due date. */
  late: number;
  /** With an open flag. */
  flagged: number;
};

/** One stage as the project screen lists it. */
export type RoleStageRow = {
  n: number;
  /** "m4". */
  key: string;
  /** "Stage 4". */
  name: string;
  /** "First floor block work". */
  work: string;
  /** "First floor block work". */
  label: string;
  /** design: the house is still in design (every stage greyed). */
  state: "locked" | "open" | "complete" | "design";
  /** The site's words, never money: "Open", "Complete", "Waiting on the office", "On hold", "Paused", "In design". */
  words: string;
  /** "Day 12 of 28", "3 days late", "On time", "Opens after stage 4", "Waiting on the office". */
  clockWords: string;
  /** "lock", "hammer", "check", "pause" (held): beside the word, so colour is never the only sign. */
  icon: "lock" | "hammer" | "check" | "pause";
  tone: Tone;
  percent: number;
  late: boolean;
  onHold: boolean;
  paused: boolean;
  holdDays: number;
  /** What holds it now: the client, the architect's revised drawing, an order; null when nothing does. */
  holdBy: "customer" | "architect" | "order" | null;
  holdWords: string;
  drawings: StageDrawingsLine;
  /** Its stage screen. */
  href: string;
};

/** The Design group of the Drawings summary: the client's design sheets. */
export type DesignDrawingGroup = { title: "Design"; items: DesignItemView[]; total: number; approved: number; waiting: number; toRevise: number };

/** One construction stage's drawings on the Drawings summary. */
export type DrawingStageSummary = {
  n: number;
  key: string;
  name: string;
  work: string;
  drawings: DrawingView[];
  line: StageDrawingsLine;
  /** Uploaded, not accepted yet. */
  toAccept: number;
  /** Not uploaded, due within DRAWING_ALERT_DAYS or late. */
  alert: number;
  href: string;
};

export type DrawingsByStage = {
  projectId: ProjectId;
  /** The client's design sheets, first; null for a house with none. */
  design: DesignDrawingGroup | null;
  /** Stages 1 to 10, every one (a stage with no drawings reads "No drawings for this stage"). */
  stages: DrawingStageSummary[];
  total: number;
  issued: number;
  late: number;
  flagged: number;
};

/** One photo (or a video's frame) on the project screen, newest first. */
export type PhotoView = {
  /** `${feed item id}:${i}`. */
  id: string;
  itemId: string;
  kind: "image" | "drawn" | "video";
  /** A device photo or a video's frame. */
  src?: string;
  /** A drawn site photo's kind. */
  photo?: PhotoKind;
  video?: ProgressVideo;
  at: string;
  by: PersonId;
  byName: string;
  caption: string;
  stage: number | null;
};

/**
 * Why a stage may not be completed now. The store refuses on the same checks as the button
 * (audit F39): drawings its work waits on, the work not at 100% (or every task done), no photos
 * posted for the stage, and no note of what was finished.
 */
export type CompleteProblem = "not-allowed" | "not-open" | "on-hold" | "drawings" | "work" | "photos" | "note";

export const COMPLETE_STAGE_PROBLEM_WORDS: Record<CompleteProblem, string> = {
  "not-allowed": "This site is not yours to complete",
  "not-open": "This stage is not open",
  "on-hold": "On hold: a client change or an order holds this stage",
  drawings: "Accept the drawings this work waits on first",
  work: "Post photos at 100%, or finish every task, first",
  photos: "Post this stage's photos first",
  note: "Say what was finished",
};

/** Why a stage once complete may not be reopened: not the Project Manager's, not complete, or the next letter is raised (or the next stage open). */
export type ReopenProblem = "not-allowed" | "not-complete" | "too-late" | "note";

export const REOPEN_STAGE_PROBLEM_WORDS: Record<ReopenProblem, string> = {
  "not-allowed": "Only the house's Project Manager reopens a stage",
  "not-complete": "This stage is not complete",
  "too-late": "The next stage has moved on: it cannot be reopened now",
  note: "Say why it is reopened",
};

/** One stage's screen. */
export type StageScreen = {
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  n: number;
  row: RoleStageRow;
  /** The stage board's view; null for a house with no plan. */
  stage: StageView | null;
  /** "Day 12 of 28 · due in 16 days", "Opens after stage 4", "Complete · On time": no money. */
  clockWords: string;
  percent: number;
  /** This stage's uploads, newest first. */
  uploads: WeeklyEntryView[];
  latest: WeeklyEntryView | null;
  drawings: DrawingView[];
  drawingsLine: StageDrawingsLine;
  changes: SiteChangeView[];
  instructions: InstructionView[];
  /** The stage's site tasks, while it is the open one. */
  siteTasks: SiteStageView | null;
  /** The Order dropdown: this stage's own list, then the whole list; null unless the stage is open. */
  order: { stage: MaterialListLine[]; all: MaterialListLine[]; others: MaterialListLine[] } | null;
  /** The viewer may order for it (the open stage, a site person who may act on the site). */
  mayOrder: boolean;
  /** This stage's material requests, newest first, with the site's status words. */
  requests: RequestView[];
  /** The viewer may post the week's photos and videos for it. */
  mayPost: boolean;
  mayComplete: boolean;
  /** The viewer may reopen this stage, marked complete by slip (F39): its Project Manager, before the next letter. */
  mayReopen: boolean;
  completeProblem: CompleteProblem | null;
  /** The viewer may send an instruction to site for it (architects, the house's Project Manager, the admin). */
  maySend: boolean;
  /** The customer delay on this stage. */
  customerDelay: CustomerDelay;
  /** Section anchors, for the phone's jump row. */
  sections: typeof STAGE_SECTION;
  viewer: { personId: PersonId; site: boolean; architect: boolean; projectManager: boolean };
};

export type RoleScreenApi = {
  /** The ten stages of a house as the site and architect project screen lists them. */
  roleStages: (projectId: ProjectId) => RoleStageRow[];
  /** One stage's screen for a viewer; null for an unknown house or a number outside 1 to 10. */
  stageScreen: (projectId: ProjectId, n: number, personId: PersonId) => StageScreen | null;
  /** Why `personId` may not mark stage n complete now (the button's checks, the store's too), or null. The note is the writer's own check. */
  completeStageProblem: (projectId: ProjectId, n: number, personId: PersonId) => CompleteProblem | null;
  /** Why `personId` may not reopen stage n (complete by slip), or null: the house's Project Manager (or the admin), before the next letter is raised. */
  reopenStageProblem: (projectId: ProjectId, n: number, personId: PersonId) => ReopenProblem | null;
  /** The latest photos on a house (device photos, then drawn ones, then video frames), newest first. */
  latestPhotos: (projectId: ProjectId, count: number) => PhotoView[];
  /** The Drawings summary: the design sheets, then stage by stage. */
  drawingsByStage: (projectId: ProjectId) => DrawingsByStage;
  /** A stage's drawings line. */
  stageDrawingsLine: (projectId: ProjectId, n: number) => StageDrawingsLine;
};

const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The construction stage a drawing goes with (the work it comes before), 1 to 10. */
function stageOfDrawing(d: DrawingView): number {
  return d.milestone >= 1 && d.milestone <= 10 ? d.milestone : 1;
}

export function deriveRoleScreens(firmOf: () => Firm): RoleScreenApi {
  const lineCache = new Map<string, StageDrawingsLine>();
  const drawingsOn = (projectId: ProjectId, n: number) =>
    firmOf()
      .drawings.filter((d) => d.projectId === projectId && stageOfDrawing(d) === n)
      .sort((a, b) => a.stage - b.stage || Number(a.extra) - Number(b.extra) || (a.sno ?? 99) - (b.sno ?? 99) || a.sheet.localeCompare(b.sheet));

  const stageDrawingsLine = (projectId: ProjectId, n: number): StageDrawingsLine => {
    const key = `${projectId}:${n}`;
    const cached = lineCache.get(key);
    if (cached) return cached;
    const list = drawingsOn(projectId, n);
    const issuedList = list.filter((d) => d.state !== "pending");
    const late = list.filter((d) => d.overdue).length;
    const flagged = list.filter((d) => d.flagged).length;
    const accepted = list.filter((d) => d.state === "received").length;
    const firsts = issuedList.map((d) => datePart(d.firstUploadedAt ?? "")).filter(Boolean).sort();
    const on = firsts[firsts.length - 1];
    const missing = list.length - issuedList.length;
    const line: StageDrawingsLine =
      list.length === 0
        ? { n, state: "none", words: "No drawings for this stage", tone: "locked", total: 0, issued: 0, accepted: 0, late: 0, flagged: 0 }
        : missing === 0
          ? { n, state: "issued", on, words: `Drawings issued${on ? ` · ${formatShortDate(on)}` : ""}`, tone: flagged > 0 ? "waiting" : "done", total: list.length, issued: issuedList.length, accepted, late, flagged }
          : {
              n,
              state: "not-issued",
              words: `${missing} of ${list.length} ${list.length === 1 ? "drawing" : "drawings"} not issued`,
              tone: "late",
              total: list.length,
              issued: issuedList.length,
              accepted,
              late,
              flagged,
            };
    lineCache.set(key, line);
    return line;
  };

  const roleStages = (projectId: ProjectId): RoleStageRow[] => {
    const firm = firmOf();
    const p = firm.project(projectId);
    const board = firm.stageBoard(projectId);
    // In design, unless the design is done and stage 1 only waits for the office (the sign-up advance).
    const designing = (!p || p.phase === "draft" || p.phase === "invited" || p.phase === "in-design") && !board?.stages.some((s) => s.lockedBy.signUp);
    return STAGES.map((n): RoleStageRow => {
      const s = board?.stages.find((x) => x.n === n) ?? null;
      const work = s?.work ?? milestoneStage(n)?.short ?? "";
      const drawings = stageDrawingsLine(projectId, n);
      if (!s || (designing && s.state === "locked")) {
        return {
          n,
          key: `m${n}`,
          name: `Stage ${n}`,
          work,
          label: STAGE_LABELS[n] ?? work,
          state: "design",
          words: p?.phase === "handed-over" ? "Complete" : "In design",
          clockWords: "In design",
          icon: "lock",
          tone: "locked",
          percent: 0,
          late: false,
          onHold: false,
          paused: false,
          holdDays: 0,
          holdBy: null,
          holdWords: "",
          drawings,
          href: PROJECT_HREF.stage(projectId, n),
        };
      }
      // Held only while open: a change on a stage still to come holds it when it opens (F52).
      const open = s.state === "open";
      const held = open && (s.onHold || s.paused);
      return {
        n,
        key: `m${n}`,
        name: s.name,
        work: s.work,
        label: s.label,
        state: s.state,
        words: s.siteStatusWords,
        clockWords: s.state === "locked" ? s.siteLockWords || s.siteStatusWords : s.clockWords,
        icon: held ? "pause" : s.icon,
        tone: s.state === "complete" ? "done" : held || s.late ? "late" : s.state === "open" ? "progress" : "locked",
        percent: s.percent,
        late: s.late,
        onHold: open && s.onHold,
        paused: open && s.paused,
        holdDays: s.holdDays,
        holdBy: s.holdBy,
        holdWords: s.holdWords,
        drawings,
        href: PROJECT_HREF.stage(projectId, n),
      };
    });
  };

  const feedPhotos = (items: SiteFeedItem[]): PhotoView[] =>
    items.flatMap((item) => {
      const base = { itemId: item.id, at: item.at, by: item.by, byName: item.byName, caption: item.caption, stage: item.stage };
      const images = item.images.map((img, i): PhotoView => ({ ...base, id: `${item.id}:i${i}`, kind: "image", src: img.src }));
      const drawn = item.photos.map((photo, i): PhotoView => ({ ...base, id: `${item.id}:d${i}`, kind: "drawn", photo }));
      const videos = item.videos.map((video, i): PhotoView => ({ ...base, id: `${item.id}:v${i}`, kind: "video", src: video.poster?.src, video }));
      return [...images, ...drawn, ...videos];
    });

  const latestPhotos = (projectId: ProjectId, count: number): PhotoView[] => feedPhotos(firmOf().siteFeed(projectId)).slice(0, Math.max(0, count));

  const drawingsByStage = (projectId: ProjectId): DrawingsByStage => {
    const firm = firmOf();
    const items = firm.designStages(projectId).flatMap((s) => s.items);
    const design: DesignDrawingGroup | null =
      items.length === 0
        ? null
        : {
            title: "Design",
            items,
            total: items.length,
            approved: items.filter((i) => i.status === "approved").length,
            waiting: items.filter((i) => i.status === "waiting").length,
            toRevise: items.filter((i) => i.status === "modify").length,
          };
    const stages = STAGES.map((n): DrawingStageSummary => {
      const drawings = drawingsOn(projectId, n);
      return {
        n,
        key: `m${n}`,
        name: `Stage ${n}`,
        work: milestoneStage(n)?.short ?? "",
        drawings,
        line: stageDrawingsLine(projectId, n),
        toAccept: drawings.filter((d) => d.state === "uploaded").length,
        alert: drawings.filter((d) => d.alert).length,
        href: PROJECT_HREF.stage(projectId, n, STAGE_SECTION.drawings),
      };
    });
    const all = stages.flatMap((s) => s.drawings);
    return {
      projectId,
      design,
      stages,
      total: all.length,
      issued: all.filter((d) => d.state !== "pending").length,
      late: all.filter((d) => d.overdue).length,
      flagged: all.filter((d) => d.flagged).length,
    };
  };

  // The button's checks, in the order the site meets them; the store refuses on the same (F39).
  const completeStageProblem = (projectId: ProjectId, n: number, personId: PersonId): CompleteProblem | null => {
    const firm = firmOf();
    if (!firm.mayActOnSite(projectId, personId)) return "not-allowed";
    const stage = firm.stageOf(projectId, n);
    if (!stage || stage.state !== "open") return "not-open";
    if (stage.onHold || stage.paused) return "on-hold";
    const open = firm.siteStage(projectId);
    const tasks = open && open.n === n ? open.tasks.filter((t) => t.track !== "design") : [];
    if (tasks.some((t) => t.gated)) return "drawings";
    const tasksDone = tasks.length > 0 && tasks.every((t) => t.state === "done" || t.percent >= 100);
    if (stage.percent < 100 && !tasksDone) return "work";
    if (!firm.weeklyProgress(projectId).entries.some((e) => e.stage === n)) return "photos";
    return null;
  };
  // A stage marked complete by slip: its Project Manager (or the admin) reopens it until the
  // next instalment's letter is raised or anything is received for it, the next stage still
  // locked; stage 10 until the final inspection is recorded (F39).
  const reopenStageProblem = (projectId: ProjectId, n: number, personId: PersonId): ReopenProblem | null => {
    const firm = firmOf();
    const p = firm.project(projectId);
    const me = firm.person(personId);
    if (!p || !me?.active) return "not-allowed";
    if (firm.projectManagerOf(projectId) !== personId && me.role !== "admin") return "not-allowed";
    const stage = firm.stageOf(projectId, n);
    if (!stage || stage.state !== "complete" || stage.beforePortal || !stage.completedBy || p.phase !== "building") return "not-complete";
    const next = n < 10 ? firm.stageOf(projectId, n + 1) : null;
    if (next && next.state !== "locked") return "too-late";
    const instalment = p.milestones.find((m) => m.n === n + 1);
    if (instalment && (instalment.raisedAt || instalment.received > 0)) return "too-late";
    if (n === 10 && p.inspectedOn) return "too-late";
    return null;
  };

  const stageScreen = (projectId: ProjectId, n: number, personId: PersonId): StageScreen | null => {
    const firm = firmOf();
    const p = firm.project(projectId);
    if (!p || !Number.isInteger(n) || n < 1 || n > 10) return null;
    const row = roleStages(projectId).find((r) => r.n === n);
    if (!row) return null;
    const stage = firm.stageOf(projectId, n);
    const me = firm.person(personId);
    const site = me?.role === "site";
    const architect = me?.role === "architect";
    const weekly = firm.weeklyProgress(projectId);
    const uploads = weekly.entries.filter((e) => e.stage === n);
    const open = stage?.state === "open";
    const mayAct = firm.mayActOnSite(projectId, personId);
    const changes = firm.siteChangesForStage(projectId, n);
    // A pause order stops it being completed as a stop or hold order does; so do the button's checks.
    const completeProblem: CompleteProblem | null = completeStageProblem(projectId, n, personId);
    const siteTasks = firm.siteStage(projectId);
    const clockWords = !stage
      ? row.clockWords
      : stage.state === "open"
        ? stage.dueWords && stage.clock === "running"
          ? `${stage.clockWords} · ${stage.dueWords.charAt(0).toLowerCase()}${stage.dueWords.slice(1)}`
          : stage.clockWords
        : stage.state === "complete"
          ? `Complete · ${stage.clockWords}`
          : stage.siteLockWords || stage.siteStatusWords;
    return {
      projectId,
      projectName: p.name,
      projectCode: p.code,
      n,
      row,
      stage,
      clockWords,
      percent: stage?.percent ?? 0,
      uploads,
      latest: uploads[0] ?? null,
      drawings: drawingsOn(projectId, n),
      drawingsLine: stageDrawingsLine(projectId, n),
      changes,
      instructions: firm.instructionsForStage(projectId, n),
      siteTasks: open && siteTasks?.n === n ? siteTasks : null,
      order: open ? firm.stageOrderOptions(projectId, n) : null,
      mayOrder: open && mayAct,
      requests: firm.requests.filter((r) => r.projectId === projectId && r.n === n).sort((a, b) => b.at.localeCompare(a.at)),
      mayPost: mayAct && weekly.applies && weekly.stages.includes(n),
      mayComplete: completeProblem === null,
      mayReopen: reopenStageProblem(projectId, n, personId) === null,
      completeProblem,
      maySend: firm.canSendInstruction(projectId, personId),
      customerDelay: firm.customerDelay(projectId, n),
      sections: STAGE_SECTION,
      viewer: { personId, site, architect, projectManager: firm.projectManagerOf(projectId) === personId },
    };
  };

  return { roleStages, stageScreen, completeStageProblem, reopenStageProblem, latestPhotos, drawingsByStage, stageDrawingsLine };
}

/** A drawing's place on its stage screen: "/staff/projects/iyer/stage/4#drawing-dr-iyer-p201". */
export function drawingStageHref(d: Pick<DrawingView, "projectId" | "id" | "milestone">): string {
  const n = d.milestone >= 1 && d.milestone <= 10 ? d.milestone : 1;
  return PROJECT_HREF.stage(d.projectId, n, drawingAnchor(d.id));
}
