/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { InstructionKind } from "./change-data";
import type { DrawingView } from "./drawings";
import type { Firm, SiteRequestView } from "./firm";
import { siteRequestView } from "./site-request";
import type { FirmEvent, PersonId, ProjectId, StaffRole } from "./firm-data";
import { addDays, datePart, dayCount, daysBetween, listWords } from "./format";
import type { Tone } from "./portal";
import { postHolder } from "./posts";
import { PROJECT_HREF } from "./project-routes";
import { drawingStageHref } from "./role-screen";
import { ARCHITECT_PLACE_HREF, instructionAnchor, SITE_PLACE_HREF, stageRequestHref } from "./staff-routes";
import { todayItems } from "./today-count";
import { seedRecords } from "./seed";
import { requestShortName } from "./words";

// The site's and the architect's inboxes (Poetry, 12 Dec, D14 to D17): the drawings that need
// someone (late, due within five days, to accept, flagged, asked about), my requests (material
// requests for the site; changes, client requests, flags and queries for the architect), the
// notifications on a house (Today's rows, the last 14 days' events, live drawing alerts), and the
// Project Manager's delays overview: who is holding things up. Worked out on demand from the
// finished firm. Pure: the firm's own day (firm.today), never the clock. Nothing here shows money.

// ---- Drawings ----

export type DrawingInboxKind =
  /** Site: not uploaded and past its due date. */
  | "late"
  /** Site: not uploaded, due within five days (the site may chase). */
  | "due-soon"
  /** The Project Manager: a revision to accept, or an architect's reply to check. */
  | "to-accept"
  /** Site: flagged back and waiting on the architect. */
  | "flagged"
  /** Site: a question on a drawing (the site's own waiting on the architect, or the architect's to answer). */
  | "query"
  /** Site and architect: the reply to a question of their own, until they open the drawing. */
  | "answered"
  /** Architect: a drawing of theirs to upload, due within five days or late. */
  | "to-upload"
  /** Architect: a flag on a drawing of theirs to answer. */
  | "flag-to-answer"
  /** Architect: a site question on a drawing of theirs. */
  | "query-to-answer"
  /** Architect: a client design sheet to revise. */
  | "design-to-revise";

export type DrawingInboxItem = {
  id: string;
  kind: DrawingInboxKind;
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  drawingId?: string;
  sheet: string;
  title: string;
  /** "P-201 is 5 days late", "S-212 due in 3 days", "Accept S-212 rev 1", "Upload P-201", "Answer Manjunath on P-201". */
  what: string;
  /** One short line: the title, who has it, a chase. */
  detail: string;
  since: string;
  due?: string;
  /** Days late, days left, or days waited (by kind). */
  days: number;
  tone: Tone;
  /** The viewer may chase it now (site, a drawing not uploaded and due within five days or late). */
  chase: boolean;
  /** "Chased by Ravi, 12 Dec"; "". */
  chasedWords: string;
  /** The construction stage it goes with (its stage screen); null for a design sheet. */
  n: number | null;
  /** The stage screen at the drawing; a design sheet: its row in the project's Drawings tab. */
  href: string;
};

export type DrawingsInbox = {
  personId: PersonId;
  items: DrawingInboxItem[];
  counts: Record<DrawingInboxKind, number> & { total: number };
  /** "2 late · 1 due soon · 1 to accept", "Nothing waiting". */
  words: string;
};

// ---- Requests ----

/** Material requests as the site follows them: open (not received) and closed (received). */
export type MyRequests = { open: SiteRequestView[]; closed: SiteRequestView[] };

export type ArchitectRequestItem = {
  id: string;
  kind: "change" | "client-request" | "flag" | "query";
  projectId: ProjectId;
  projectName: string;
  projectCode: string;
  /** "Make the kitchen window a door", "5 more advisory hours", "Error on S-07", "Question on P-201". */
  title: string;
  /** "Stage 4 · Kitchen, west wall", "From Suresh", ... */
  detail: string;
  /** "Lakshmi to review", "With Meera", "Corrected", ... */
  statusWords: string;
  tone: Tone;
  since: string;
  open: boolean;
  href: string;
};

export type ArchitectRequests = { open: ArchitectRequestItem[]; closed: ArchitectRequestItem[] };

// ---- Notifications ----

export type NotificationView = {
  id: string;
  /** row: a Today row. event: something that happened in the last 14 days. alert: a drawing due within five days or late. */
  source: "row" | "event" | "alert";
  /** What it is about, for an icon. */
  topic: "drawing" | "change" | "instruction" | "material" | "photos" | "stage" | "task";
  at: string;
  projectId?: ProjectId;
  projectName?: string;
  words: string;
  detail?: string;
  tone: Tone;
  href: string;
};

/** How far back the events on a house reach. */
export const NOTIFICATION_DAYS = 14;

// ---- Delays ----

export type DelayRow = {
  id: string;
  projectId: ProjectId;
  projectName: string;
  /** The construction stage it holds; null when it is not one stage's (a drawing's stage is given). */
  n: number | null;
  /**
   * Who is holding things up: the client (a change), the architect (drawings, flags, questions,
   * the revised drawing, his stop, hold or pause order), the office (an order from the Project
   * Manager or the admin; a stage otherwise ready that waits to open on the office), the site (a
   * late stage, photos).
   */
  who: "customer" | "architect" | "office" | "site";
  /** "Sunil", "Ananya", "Ravi and Manjunath". */
  whoName: string;
  /** "Kitchen window to a door · stage 4", "P-201 not uploaded", "Stage 4 late", "Photos late". */
  what: string;
  days: number;
  /** "3 days". */
  daysWords: string;
  href: string;
  tone: Tone;
};

export type DelayTotals = Record<"customer" | "architect" | "office" | "site", { count: number; days: number; longest: number }> & { words: string };

export type Delays = { rows: DelayRow[]; totals: DelayTotals };

export type InboxApi = {
  /** The drawings that need this person: site (late, due within five days, to accept, flagged, questions) or architect (to upload, flags and questions to answer, design sheets to revise). */
  drawingsInbox: (personId: PersonId) => DrawingsInbox;
  /** Material requests: a site engineer's own, the Project Manager's every one on his houses. Open (not received) and closed. */
  myRequests: (personId: PersonId) => MyRequests;
  /** What the architect handles: client changes, client requests, drawing flags and questions; open and closed. */
  architectRequests: (personId: PersonId) => ArchitectRequests;
  /** The person's notifications on a house (or every house they hold), newest first; no read state. */
  /** `withoutRows`: for Today, which draws its rows above the panel; leaves them out, and a drawing's alert that repeats its row. */
  notificationsFor: (personId: PersonId, projectId?: ProjectId, options?: { withoutRows?: boolean }) => NotificationView[];
  /** Who is holding things up on the person's houses (or one house): customer, architect, site. */
  delays: (personId: PersonId, projectId?: ProjectId) => Delays;
};

const lateWords = (days: number) => `${dayCount(days)} late`;

/** An instruction's kind in a sentence: "sent an instruction", "lifted a stop order". */
const ORDER_WORDS: Record<InstructionKind, string> = {
  do: "an instruction",
  stop: "a stop order",
  pause: "a pause order",
  hold: "a hold order",
  material: "a material change",
  change: "a client change's hold",
  question: "a question",
};
const lower = (text: string) => (text ? `${text.charAt(0).toLowerCase()}${text.slice(1)}` : text);

export function deriveInboxes(firmOf: () => Firm, events: FirmEvent[]): InboxApi {
  const cache = new Map<string, unknown>();
  const once = <T>(key: string, make: () => T): T => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key) as T;
  };
  const roleOf = (personId: PersonId): StaffRole | null => {
    const role = firmOf().person(personId)?.role;
    return role && role !== "client" ? role : null;
  };
  const firstOf = (id: PersonId) => firmOf().person(id)?.first ?? id;
  /** The houses a person holds, drafts and handed-over houses left out. */
  const housesOf = (personId: PersonId): ProjectId[] => {
    const role = roleOf(personId);
    if (!role) return [];
    return firmOf()
      .assignedProjects(role, personId)
      .filter((p) => p.phase !== "draft" && p.phase !== "handed-over")
      .map((p) => p.id);
  };
  const base = (d: DrawingView) => ({
    projectId: d.projectId,
    projectName: d.projectName,
    projectCode: d.projectCode,
    drawingId: d.id,
    sheet: d.sheet,
    title: d.title,
    n: d.milestone >= 1 && d.milestone <= 10 ? d.milestone : 1,
    href: drawingStageHref(d),
    chasedWords: d.chasedWords,
  });

  /** The reply to the person's own question, until they open the drawing: "Ananya answered on P-201". */
  const answered = (d: DrawingView, a: DrawingView["answers"][number]): DrawingInboxItem => ({
    ...base(d),
    id: `answer:${a.id}`,
    kind: "answered",
    what: `${a.first} answered on ${d.sheet}`,
    detail: a.text,
    since: a.at,
    days: Math.max(0, daysBetween(datePart(a.at), firmOf().today)),
    tone: "waiting",
    chase: false,
  });

  // ---- Drawings ----
  const drawingsInbox = (personId: PersonId): DrawingsInbox =>
    once(`drawings:${personId}`, () => {
      const firm = firmOf();
      const role = roleOf(personId);
      const items: DrawingInboxItem[] = [];
      if (role === "site") {
        const houses = new Set(housesOf(personId));
        for (const d of firm.drawings) {
          if (!houses.has(d.projectId)) continue;
          const chase = firm.canChaseDrawing(d.id, personId);
          // Late or due soon: followed on a house being built only (audit F17).
          const building = firm.project(d.projectId)?.phase === "building";
          if (building && d.state === "pending" && d.overdue)
            items.push({ ...base(d), id: `late:${d.id}`, kind: "late", what: `${d.sheet} is ${lateWords(d.daysLate)}`, detail: `${d.title} · ${d.byName}`, since: d.dueOn ?? firmOf().today, due: d.dueOn ?? undefined, days: d.daysLate, tone: "late", chase });
          else if (building && d.state === "pending" && d.alert)
            items.push({ ...base(d), id: `soon:${d.id}`, kind: "due-soon", what: `${d.sheet} ${lower(d.dueWords)}`, detail: `${d.title} · ${d.byName}`, since: d.startedOn ?? firmOf().today, due: d.dueOn ?? undefined, days: d.daysLeft ?? 0, tone: "waiting", chase });
          if (firm.canReceiveDrawing(d.id, personId)) {
            const replied = d.openFlag?.state === "with-pm" && d.openFlag.rectifiedRev === undefined;
            items.push({
              ...base(d),
              id: `accept:${d.id}:${d.rev}`,
              kind: "to-accept",
              what: replied ? `Check ${firstOf(d.openFlag?.reply?.by ?? d.by)}'s reply on ${d.sheet}` : `Accept ${d.sheet} revision ${d.rev}`,
              detail: replied ? (d.openFlag?.reply?.note ?? d.title) : d.title,
              since: (replied ? d.openFlag?.reply?.at : d.uploadedAt) ?? firmOf().today,
              days: d.waitingDays,
              tone: "waiting",
              chase: false,
            });
          }
          const flag = d.openFlag;
          // An older "late" flag on a drawing still not uploaded is the late item above already.
          if (flag?.state === "with-architect" && !(flag.kind === "late" && d.state === "pending"))
            items.push({ ...base(d), id: `flag:${flag.id}`, kind: "flagged", what: `${flag.kindWords} on ${d.sheet} · with ${firstOf(flag.architect)}`, detail: flag.note, since: flag.at, days: flag.days, tone: "late", chase: false });
          const q = d.openQuery;
          if (q)
            items.push({
              ...base(d),
              id: `query:${q.id}`,
              kind: "query",
              what: q.waitingOn === "site" ? `Answer ${q.first} on ${d.sheet}` : `Question on ${d.sheet} · with ${firstOf(d.by)}`,
              detail: q.text,
              since: q.at,
              days: Math.max(0, daysBetween(datePart(q.at), firmOf().today)),
              tone: q.waitingOn === "site" ? "waiting" : "progress",
              chase: false,
            });
          for (const a of d.answers) if (a.to === personId) items.push(answered(d, a));
        }
      } else if (role === "architect") {
        for (const d of firm.drawings) {
          const p = firm.project(d.projectId);
          if (!p || p.phase === "handed-over" || p.phase === "draft") continue;
          const flag = d.openFlag;
          if (flag?.state === "with-architect" && flag.architect === personId)
            items.push({
              ...base(d),
              id: `flag:${flag.id}`,
              kind: "flag-to-answer",
              what: flag.kind === "missing" ? `Add the detail on ${d.sheet}` : flag.kind === "late" ? `Upload ${d.sheet}` : `Correct ${d.sheet}`,
              detail: `${flag.note} · from ${firstOf(flag.by)}`,
              since: flag.answer?.at ?? flag.at,
              days: flag.days,
              tone: "late",
              chase: false,
            });
          else if (d.by === personId && d.state === "pending" && (d.alert || d.overdue))
            items.push({
              ...base(d),
              id: `upload:${d.id}`,
              kind: "to-upload",
              what: `Upload ${d.sheet}`,
              detail: [d.title, d.dueWords, d.chasedWords].filter(Boolean).join(" · "),
              since: (d.overdue ? d.dueOn : d.startedOn) ?? firmOf().today,
              due: d.dueOn ?? undefined,
              days: d.overdue ? d.daysLate : (d.daysLeft ?? 0),
              tone: d.overdue ? "late" : "waiting",
              chase: false,
            });
          const q = d.openQuery;
          if (q && q.waitingOn === "architect" && d.by === personId)
            items.push({ ...base(d), id: `query:${q.id}`, kind: "query-to-answer", what: `Answer ${q.first} on ${d.sheet}`, detail: q.text, since: q.at, days: Math.max(0, daysBetween(datePart(q.at), firmOf().today)), tone: "waiting", chase: false });
          for (const a of d.answers) if (a.to === personId) items.push(answered(d, a));
        }
        for (const p of firm.projects) {
          if (p.phase === "draft" || p.phase === "handed-over" || (p.team.head !== personId && !p.team.architects.includes(personId))) continue;
          for (const s of firm.designStages(p.id))
            for (const item of s.items)
              if (item.status === "modify" && item.preparedBy === personId)
                items.push({
                  id: `design:${p.id}:${item.id}`,
                  kind: "design-to-revise",
                  projectId: p.id,
                  projectName: p.name,
                  projectCode: p.code,
                  sheet: item.sheet,
                  title: item.title,
                  what: `Revise ${lower(item.title)}`,
                  detail: item.comment ?? item.stageLabel,
                  since: item.decidedAt ?? firmOf().today,
                  days: Math.max(0, daysBetween(datePart(item.decidedAt ?? firmOf().today), firmOf().today)),
                  tone: "waiting",
                  chase: false,
                  chasedWords: "",
                  n: null,
                  href: PROJECT_HREF.design(p.id, item.id),
                });
        }
      }
      const rank: Record<DrawingInboxKind, number> = { late: 0, "flag-to-answer": 0, "to-upload": 1, "due-soon": 1, "to-accept": 2, "query-to-answer": 2, answered: 2, flagged: 3, query: 4, "design-to-revise": 5 };
      items.sort((a, b) => Number(b.tone === "late") - Number(a.tone === "late") || rank[a.kind] - rank[b.kind] || b.days - a.days || a.id.localeCompare(b.id));
      const counts = { late: 0, "due-soon": 0, "to-accept": 0, flagged: 0, query: 0, answered: 0, "to-upload": 0, "flag-to-answer": 0, "query-to-answer": 0, "design-to-revise": 0, total: items.length } as DrawingsInbox["counts"];
      for (const x of items) counts[x.kind] += 1;
      const words: Record<DrawingInboxKind, string> = {
        late: "late",
        "due-soon": "due soon",
        "to-accept": "to accept",
        flagged: "flagged",
        query: counts.query === 1 ? "question" : "questions",
        answered: "answered",
        "to-upload": "to upload",
        "flag-to-answer": counts["flag-to-answer"] === 1 ? "flag" : "flags",
        "query-to-answer": counts["query-to-answer"] === 1 ? "question" : "questions",
        "design-to-revise": "to revise",
      };
      const parts = (Object.keys(words) as DrawingInboxKind[]).filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${words[k]}`);
      return { personId, items, counts, words: parts.length > 0 ? parts.join(" · ") : "Nothing waiting" };
    });

  // ---- Material requests ----
  const myRequests = (personId: PersonId): MyRequests =>
    once(`requests:${personId}`, () => {
      const firm = firmOf();
      if (roleOf(personId) !== "site") return { open: [], closed: [] };
      const mine = firm.requests
        // A request whose engineer was deactivated stays with the house's engineers.
        .filter(
          (r) =>
            r.by === personId ||
            firm.projectManagerOf(r.projectId) === personId ||
            (!firm.person(r.by)?.active && !!firm.project(r.projectId)?.team.engineers.includes(personId)),
        )
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(siteRequestView);
      return { open: mine.filter((r) => r.siteStatus !== "received"), closed: mine.filter((r) => r.siteStatus === "received") };
    });

  // ---- What the architect handles ----
  const architectRequests = (personId: PersonId): ArchitectRequests =>
    once(`arch:${personId}`, () => {
      const firm = firmOf();
      if (roleOf(personId) !== "architect") return { open: [], closed: [] };
      const head = firm.isHeadArchitect(personId);
      const on = (projectId: ProjectId) => {
        const p = firm.project(projectId);
        return !!p && (p.team.head === personId || p.team.architects.includes(personId));
      };
      const items: ArchitectRequestItem[] = [];
      for (const c of firm.siteChanges())
        if (on(c.projectId) || head)
          items.push({
            id: `change:${c.id}`,
            kind: "change",
            projectId: c.projectId,
            projectName: c.projectName,
            projectCode: c.projectCode,
            title: c.what,
            detail: `${c.stageName} · ${c.where}`,
            statusWords: c.staffWords,
            tone: c.tone,
            since: c.raisedAt,
            open: c.open,
            href: c.href,
          });
      for (const r of firm.clientRequests)
        if (r.head === personId)
          items.push({
            id: `req:${r.id}`,
            kind: "client-request",
            projectId: r.projectId,
            projectName: firm.project(r.projectId)?.name ?? r.projectId,
            projectCode: firm.project(r.projectId)?.code ?? "",
            title: r.title,
            detail: `${r.stageName} · ${r.askedBy}`,
            statusWords: r.statusWords,
            tone: r.tone,
            since: r.raisedAt,
            open: r.open,
            href: PROJECT_HREF.request(r.projectId, r.id),
          });
      for (const f of firm.drawingFlags) {
        const d = firm.drawing(f.drawingId);
        if (!d || f.architect !== personId) continue;
        items.push({
          id: `flag:${f.id}`,
          kind: "flag",
          projectId: f.projectId,
          projectName: f.projectName,
          projectCode: d.projectCode,
          title: `${f.kindWords} on ${f.sheet}`,
          detail: `${f.note} · from ${firstOf(f.by)}`,
          statusWords: f.stateWords,
          tone: f.tone,
          since: f.at,
          open: f.open,
          href: drawingStageHref(d),
        });
      }
      for (const d of firm.drawings) {
        if (d.by !== personId) continue;
        for (const c of d.comments)
          if (c.kind === "query" && c.side === "site") {
            const answered = d.comments.slice(d.comments.indexOf(c) + 1).some((x) => x.kind === "reply");
            items.push({
              id: `query:${c.id}`,
              kind: "query",
              projectId: d.projectId,
              projectName: d.projectName,
              projectCode: d.projectCode,
              title: `Question on ${d.sheet}`,
              detail: `${c.text} · from ${c.first}`,
              statusWords: answered ? "Answered" : `With ${firstOf(personId)}`,
              tone: answered ? "done" : "waiting",
              since: c.at,
              open: !answered,
              href: drawingStageHref(d),
            });
          }
      }
      const newest = (a: ArchitectRequestItem, b: ArchitectRequestItem) => b.since.localeCompare(a.since);
      return { open: items.filter((x) => x.open).sort(newest), closed: items.filter((x) => !x.open).sort(newest) };
    });

  // ---- Notifications ----
  const eventsOn = (): FirmEvent[] =>
    once("events", () => [
      ...(seedRecords().drawingEvents as unknown as FirmEvent[]),
      ...(seedRecords().siteChangeEvents as unknown as FirmEvent[]),
      ...(seedRecords().instructionEvents as unknown as FirmEvent[]),
      ...events,
    ]);
  const notificationsFor = (personId: PersonId, projectId?: ProjectId, options?: { withoutRows?: boolean }): NotificationView[] => {
    const all = allNotificationsFor(personId, projectId);
    if (!options?.withoutRows) return all;
    return once(`notes-bare:${personId}:${projectId ?? "all"}`, () => {
      // The drawings a Today row already asks about ("Upload P-201", "Receive E-201 rev 2").
      const rowDrawings = new Set(
        all
          .filter((n) => n.source === "row" && (n.id.startsWith("row:drawing:") || n.id.startsWith("row:drawing-receive:")))
          .map((n) => n.id.split(":")[2]),
      );
      return all.filter((n) => n.source !== "row" && !(n.source === "alert" && rowDrawings.has(n.id.slice("alert:".length))));
    });
  };
  const allNotificationsFor = (personId: PersonId, projectId?: ProjectId): NotificationView[] =>
    once(`notes:${personId}:${projectId ?? "all"}`, () => {
      const firm = firmOf();
      const role = roleOf(personId);
      if (!role) return [];
      const houses = new Set(projectId ? [projectId] : housesOf(personId));
      const from = addDays(firmOf().today, -NOTIFICATION_DAYS);
      const recent = (at: string) => datePart(at) >= from && datePart(at) <= firmOf().today;
      const out: NotificationView[] = [];
      const nameOf = (id: ProjectId) => firm.project(id)?.name ?? id;
      const tierTone: Record<string, Tone> = { urgent: "late", waiting: "waiting", normal: "progress" };
      // Today's rows on the house.
      for (const x of todayItems(firm, role, personId, projectId ?? "all"))
        out.push({ id: `row:${x.id}`, source: "row", topic: "task", at: x.since, projectId: x.projectId, projectName: x.projectName, words: x.what, detail: x.detail, tone: tierTone[x.tier] ?? "progress", href: x.href });
      // Live drawing alerts: the site's on the house, the architect's own.
      for (const d of firm.drawings)
        if (houses.has(d.projectId) && d.alert && (role !== "architect" || d.by === personId))
          out.push({
            id: `alert:${d.id}`,
            source: "alert",
            topic: "drawing",
            at: firmOf().today,
            projectId: d.projectId,
            projectName: d.projectName,
            words: `${d.sheet} ${d.overdue ? `is ${lateWords(d.daysLate)}` : lower(d.dueWords)}`,
            detail: d.chasedWords || `${d.title} · ${d.byName}`,
            tone: d.overdue ? "late" : "waiting",
            href: drawingStageHref(d),
          });
      // What happened on the house in the last 14 days. An event that only repeats a Today row
      // above (the instruction sent that the row asks to start, the revision the row asks to
      // accept, the question the row asks to answer) is left out: one line an item.
      const rowIds = new Set(out.filter((n) => n.source === "row").map((n) => n.id.slice("row:".length)));
      const repeatsRow = (e: FirmEvent): boolean => {
        switch (e.kind) {
          case "instruction.sent":
            return rowIds.has(`instruction:${e.instructionId}`);
          case "drawing.uploaded":
          case "drawing.rectified":
            return rowIds.has(`drawing-receive:${e.drawingId}:${e.rev}`);
          case "drawing.comment":
            return rowIds.has(`drawing-query:${e.commentId}`) || rowIds.has(`drawing-answer:${e.commentId}`);
          case "site-change.raised":
            return rowIds.has(`hold:${e.changeId}`) || rowIds.has(`change:${e.changeId}:review`) || rowIds.has(`change:${e.changeId}:talk`);
          case "site-change.message":
            return rowIds.has(`change-msg:${e.changeId}:${e.messageId}`);
          default:
            return false;
        }
      };
      const push = (at: string, pid: ProjectId, topic: NotificationView["topic"], words: string, href: string, tone: Tone = "progress", detail?: string, id?: string) => {
        if (!houses.has(pid) || !recent(at)) return;
        out.push({ id: id ?? `ev:${topic}:${pid}:${at}:${out.length}`, source: "event", topic, at, projectId: pid, projectName: nameOf(pid), words, detail, tone, href });
      };
      for (const e of eventsOn()) {
        if (!("projectId" in e) || typeof e.projectId !== "string") continue;
        if (repeatsRow(e)) continue;
        const pid = e.projectId;
        const who = firstOf(e.by);
        switch (e.kind) {
          case "drawing.uploaded":
          case "drawing.rectified":
          case "drawing.received":
          case "drawing.flagged":
          case "drawing.flag-replied":
          case "drawing.comment": {
            const d = firm.drawing(e.drawingId);
            if (!d) break;
            const href = drawingStageHref(d);
            const words =
              e.kind === "drawing.uploaded"
                ? `${who} uploaded ${d.sheet} revision ${e.rev}`
                : e.kind === "drawing.rectified"
                  ? `${who} uploaded corrected ${d.sheet} revision ${e.rev}`
                  : e.kind === "drawing.received"
                    ? `${who} accepted ${d.sheet} revision ${e.rev}`
                    : e.kind === "drawing.flagged"
                      ? `${who} flagged ${d.sheet}`
                      : e.kind === "drawing.flag-replied"
                        ? `${who} replied on the flag on ${d.sheet}`
                        : e.type === "chase"
                          ? `${who} chased ${d.sheet}`
                          : e.type === "reply"
                            ? `${who} replied on ${d.sheet}`
                            : `${who} asked about ${d.sheet}`;
            const detail = e.kind === "drawing.flagged" ? e.note : e.kind === "drawing.flag-replied" ? e.note : e.kind === "drawing.comment" ? e.text || undefined : d.title;
            push(e.at, pid, "drawing", words, href, e.kind === "drawing.flagged" ? "late" : "progress", detail, `ev:${e.id}`);
            break;
          }
          case "site-change.raised":
          case "site-change.costed":
          case "site-change.decided":
          case "site-change.payment-confirmed":
          case "site-change.revised":
          case "site-change.closed":
          case "site-change.message": {
            const c = firm.siteChange(e.changeId);
            if (!c) break;
            const words =
              e.kind === "site-change.raised"
                ? `${c.raisedByFirst} asked for a change at stage ${c.n}`
                : e.kind === "site-change.costed"
                  ? `${who} posted the change summary`
                  : e.kind === "site-change.decided"
                    ? e.decision === "approved"
                      ? `${c.raisedByFirst} approved the change`
                      : `${c.raisedByFirst} declined the change`
                    : e.kind === "site-change.payment-confirmed"
                      ? `Hold cleared on stage ${c.n}`
                      : e.kind === "site-change.revised"
                        ? `${who} uploaded the revised drawing`
                        : e.kind === "site-change.closed"
                          ? e.outcome === "cancelled"
                            ? `Change cancelled · hold cleared on stage ${c.n}`
                            : "Client change closed, no change"
                          : `${who} wrote on the change`;
            push(e.at, pid, "change", words, c.href, e.kind === "site-change.raised" ? "late" : "progress", e.kind === "site-change.message" ? e.text : c.what, `ev:${e.id}`);
            break;
          }
          case "instruction.sent":
          case "instruction.state":
          case "instruction.lifted":
          case "instruction.answered": {
            const x = firm.instruction(e.instructionId);
            if (!x) break;
            // The site's Tasks; the architect's "Sent to site" for one he sent, else its line on the stage screen.
            // A question to the architect reads on its stage, for both sides.
            const href =
              x.kind === "question"
                ? PROJECT_HREF.stage(x.projectId, x.n, instructionAnchor(x.id))
                : role !== "architect"
                ? `${SITE_PLACE_HREF.tasks}#${instructionAnchor(x.id)}`
                : x.from === personId
                  ? `${ARCHITECT_PLACE_HREF.tasks}#${instructionAnchor(x.id)}`
                  : PROJECT_HREF.stage(x.projectId, x.n, instructionAnchor(x.id));
            const what = ORDER_WORDS[x.kind];
            const words =
              e.kind === "instruction.answered"
                ? `${who} answered ${what} on stage ${x.n}`
                : e.kind === "instruction.sent"
                ? x.kind === "question"
                  ? `${who} asked a question on stage ${x.n}`
                  : `${who} sent ${what} for stage ${x.n}`
                : e.kind === "instruction.lifted"
                  ? `${who} lifted ${what} on stage ${x.n}`
                  : e.state === "doing"
                    ? `${who} started an instruction`
                    : e.state === "paused"
                      ? `${who} paused an instruction`
                      : `${who} finished an instruction`;
            push(e.at, pid, "instruction", words, href, e.kind === "instruction.state" && e.state === "paused" ? "waiting" : "progress", (e.kind === "instruction.state" || e.kind === "instruction.answered") && e.note ? e.note : x.text, `ev:${e.id}`);
            break;
          }
          default:
            break;
        }
      }
      // Material requests moving (the seed's and this tab's, from the requests themselves).
      for (const r of firm.requests) {
        if (!houses.has(r.projectId)) continue;
        // The site opens the request on its stage's Order material tab; the office, the spec sheet.
        const href = role === "site" ? stageRequestHref(r) : PROJECT_HREF.sheet(r.projectId);
        // The site reads "Request 0141"; the office keeps the full number.
        const no = role === "site" ? requestShortName(r.no) : r.no;
        push(r.at, r.projectId, "material", `${firstOf(r.by)} asked for ${no}`, href, "progress", r.lineWords[0], `mr:${r.no}:raised`);
        if (r.seenAt) push(r.seenAt, r.projectId, "material", `${no} accepted`, href, "progress", r.lineWords[0], `mr:${r.no}:seen`);
        for (const po of r.pos) push(po.at, r.projectId, "material", `${no} dispatched`, href, "progress", r.lineWords[0], `mr:${r.no}:${po.no}`);
        if (r.deliveredAt) push(r.deliveredAt, r.projectId, "material", `${no} received`, href, "done", r.lineWords[0], `mr:${r.no}:delivered`);
      }
      // Photos posted, stages opened and completed.
      for (const pid of houses) {
        for (const w of firm.weeklyProgress(pid).entries)
          push(w.at, pid, "photos", `${firstOf(w.by)} posted photos for stage ${w.stage}`, PROJECT_HREF.stage(pid, w.stage, "photos"), "progress", w.remarks, `wk:${w.id}`);
        for (const s of firm.stageBoard(pid)?.stages ?? []) {
          if (s.startedOn) push(s.startedOn, pid, "stage", `Stage ${s.n} opened`, PROJECT_HREF.stage(pid, s.n), "progress", s.work, `stage:${pid}:${s.n}:open`);
          if (s.completedOn) push(s.completedOn, pid, "stage", `Stage ${s.n} complete`, PROJECT_HREF.stage(pid, s.n), "done", s.work, `stage:${pid}:${s.n}:done`);
        }
      }
      // A stage reopened by its Project Manager (F39), with his reason.
      for (const e of events)
        if (e.kind === "stage.reopened" && houses.has(e.projectId))
          push(e.at, e.projectId, "stage", `${firstOf(e.by)} reopened stage ${e.n}`, PROJECT_HREF.stage(e.projectId, e.n), "late", e.note, `stage:${e.projectId}:${e.n}:reopened:${e.id}`);
      // The live drawing alerts stand first (late before due soon), whatever was stamped today
      // after them, so the "due within 5 days" alert never drops below the fold; then newest first.
      const rank = { alert: 0, row: 1, event: 2 } as const;
      const alertRank = (n: NotificationView) => (n.source !== "alert" ? 2 : n.tone === "late" ? 0 : 1);
      return out.sort((a, b) => alertRank(a) - alertRank(b) || b.at.localeCompare(a.at) || rank[a.source] - rank[b.source] || a.id.localeCompare(b.id));
    });

  // ---- Who is holding things up ----
  const delays = (personId: PersonId, projectId?: ProjectId): Delays =>
    once(`delays:${personId}:${projectId ?? "all"}`, () => {
      const firm = firmOf();
      const houses = projectId ? [projectId] : housesOf(personId);
      const rows: DelayRow[] = [];
      for (const pid of houses) {
        const p = firm.project(pid);
        if (!p) continue;
        const board = firm.stageBoard(pid);
        const stageOf = (n: number) => board?.stages.find((s) => s.n === n) ?? null;
        const changes = firm.siteChanges(pid);
        // The client: one row a stage her open changes hold, with the stage's customer days (the
        // days counted once where changes overlap, as the stage and the house count them). A
        // change on a stage not open yet holds nothing until it opens.
        const heldStages = [...new Set(changes.filter((c) => c.holdBy === "customer").map((c) => c.n))].sort((a, b) => a - b);
        for (const n of heldStages) {
          const stage = stageOf(n);
          const days = stage?.customerDays ?? 0;
          if (!(stage?.startedOn && stage.state !== "complete") && days === 0) continue;
          const mine = changes.filter((c) => c.n === n && c.holdBy === "customer");
          const what = mine.length === 1 ? mine[0].what : `${mine.length} changes`;
          rows.push({ id: `customer:${pid}:${n}`, projectId: pid, projectName: p.name, n, who: "customer", whoName: mine[0].raisedByFirst, what: `${what} · stage ${n}`, days, daysWords: dayCount(days), href: PROJECT_HREF.stage(pid, n), tone: days > 0 ? "late" : "waiting" });
        }
        for (const c of changes)
          if (c.holdBy === "architect" && c.clearedAt) {
            const days = Math.max(0, daysBetween(datePart(c.clearedAt), firmOf().today));
            rows.push({ id: `architect:change:${c.id}`, projectId: pid, projectName: p.name, n: c.n, who: "architect", whoName: c.ownerFirst, what: `Revised drawing for ${lower(c.what)}`, days, daysWords: dayCount(days), href: c.href, tone: days > 0 ? "late" : "waiting" });
          }
        // The architects: drawings late, flags and questions not answered.
        for (const d of firm.drawings) {
          if (d.projectId !== pid) continue;
          const n = d.milestone >= 1 && d.milestone <= 10 ? d.milestone : null;
          if (d.state === "pending" && d.overdue)
            rows.push({ id: `architect:late:${d.id}`, projectId: pid, projectName: p.name, n, who: "architect", whoName: firstOf(d.by), what: `${d.sheet} not uploaded`, days: d.daysLate, daysWords: dayCount(d.daysLate), href: drawingStageHref(d), tone: "late" });
          if (d.openFlag?.state === "with-architect" && !(d.openFlag.kind === "late" && d.state === "pending"))
            rows.push({ id: `architect:flag:${d.openFlag.id}`, projectId: pid, projectName: p.name, n, who: "architect", whoName: firstOf(d.openFlag.architect), what: `${d.openFlag.kindWords} on ${d.sheet} not answered`, days: d.openFlag.days, daysWords: dayCount(d.openFlag.days), href: drawingStageHref(d), tone: "late" });
          if (d.openQuery?.waitingOn === "architect") {
            const days = Math.max(0, daysBetween(datePart(d.openQuery.at), firmOf().today));
            rows.push({ id: `architect:query:${d.openQuery.id}`, projectId: pid, projectName: p.name, n, who: "architect", whoName: firstOf(d.by), what: `Question on ${d.sheet} not answered`, days, daysWords: dayCount(days), href: drawingStageHref(d), tone: days > 1 ? "late" : "waiting" });
          }
        }
        // Stop, hold and pause orders in force on an open stage: the sender's (the architect, or the
        // office for the Project Manager and the admin), never the site's. The stage's clock stands
        // still meanwhile, so the site is not late for them. A day the stage is also held for the
        // client, or waits on a revised drawing after a change, is already on that row. A day two
        // or more orders share goes to one of them, in turn (the one with the fewest shared days so
        // far, the newer on a tie), so neither sender carries all of an overlap. So the rows add up
        // to the stage's own clock (customerDays plus officeDays).
        const today = firmOf().today;
        const ordersInForce = firm
          .instructions(pid)
          .filter((x) => x.order && x.inForce && x.kind !== "change")
          .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
        const orderDays = new Map<string, number>();
        for (const n of [...new Set(ordersInForce.map((x) => x.n))]) {
          const stage = stageOf(n);
          if (!stage?.startedOn || stage.state === "complete") continue;
          const startedOn = stage.startedOn;
          const mine = ordersInForce.filter((x) => x.n === n).map((x) => ({ id: x.id, from: datePart(x.at) > startedOn ? datePart(x.at) : startedOn }));
          // The days the client's changes (and the revised drawing after one) already hold.
          const held = changes
            .filter((c) => c.n === n)
            .flatMap((c) => [
              { from: datePart(c.raisedAt), to: c.clearedAt ? datePart(c.clearedAt) : null },
              ...(c.holdBy === "architect" && c.clearedAt ? [{ from: datePart(c.clearedAt), to: null }] : []),
            ]);
          const shared = new Map<string, number>(mine.map((o) => [o.id, 0]));
          for (const o of mine) orderDays.set(o.id, 0);
          for (let day = mine.reduce((a, o) => (o.from < a ? o.from : a), today); day < today; day = addDays(day, 1)) {
            if (held.some((h) => h.from <= day && (h.to === null || day < h.to))) continue;
            const on = mine.filter((o) => o.from <= day);
            if (on.length === 0) continue;
            let pick = on[0];
            if (on.length > 1) {
              for (const o of on) if ((shared.get(o.id) ?? 0) <= (shared.get(pick.id) ?? 0)) pick = o;
              shared.set(pick.id, (shared.get(pick.id) ?? 0) + 1);
            }
            orderDays.set(pick.id, (orderDays.get(pick.id) ?? 0) + 1);
          }
        }
        for (const x of ordersInForce) {
          if (!orderDays.has(x.id)) continue;
          const days = orderDays.get(x.id) ?? 0;
          const sender = firm.person(x.from);
          rows.push({
            id: `order:${x.id}`,
            projectId: pid,
            projectName: p.name,
            n: x.n,
            who: sender?.role === "architect" ? "architect" : "office",
            whoName: x.fromFirst,
            what: `${x.kindWords} · stage ${x.n}`,
            days,
            daysWords: dayCount(days),
            href: x.stageHref,
            tone: days > 0 ? "late" : "waiting",
          });
        }
        // The office (14 Dec): a stage that is otherwise ready (the stage before it complete) and
        // waits to open on a step that is the office's to take, never the client's. The row says
        // only that the stage waits and for how long: the Project Manager sees no money, so it
        // never says what the office has to do. Days run from the day it became the office's turn.
        const officeFirst = postHolder(firm, "accountant")?.first ?? "Office";
        // Paid in full and waiting for procurement's green signal (Poetry, 19 Dec): the house's
        // procurement lead's turn, from the day it was paid (or the stage before was completed).
        const buyerFirst = postHolder(firm, "procurementLead")?.first ?? (p.team.procurement[0] ? firstOf(p.team.procurement[0]) : "Office");
        for (const s of board?.stages ?? []) {
          if (s.state === "locked" && s.lockedBy.signal && !s.lockedBy.stageBefore) {
            const before = s.n > 1 ? (stageOf(s.n - 1)?.completedOn ?? null) : null;
            const from = [before, s.payment.paidOn].filter((d): d is string => !!d).sort().pop() ?? today;
            const days = Math.max(0, daysBetween(from, today));
            rows.push({ id: `office:stage:${pid}:${s.n}`, projectId: pid, projectName: p.name, n: s.n, who: "office", whoName: buyerFirst, what: `Stage ${s.n} waiting to open`, days, daysWords: dayCount(days), href: PROJECT_HREF.stage(pid, s.n), tone: days > 0 ? "late" : "waiting" });
            continue;
          }
          if (s.state !== "locked" || !s.lockedBy.payment || s.lockedBy.stageBefore) continue;
          // Stage 1 held by the sign-up advance: that is the step the office has to take.
          const signUp = s.lockedBy.signUp ? firm.payments(pid).find((x) => x.n === 0 && x.state !== "paid") : undefined;
          const gate = signUp ?? firm.payments(pid).find((x) => x.n === s.n);
          if (!gate || !(gate.canRaiseLetter || gate.state === "client-paid")) continue;
          const before = s.n > 1 ? (stageOf(s.n - 1)?.completedOn ?? null) : null;
          const turn = gate.state === "client-paid" ? gate.clientPaidAt : (p.milestones.find((m) => m.n === gate.n)?.doneOn ?? null);
          const from = [before, turn ? datePart(turn) : null].filter((d): d is string => !!d).sort().pop() ?? today;
          const days = Math.max(0, daysBetween(from, today));
          rows.push({ id: `office:stage:${pid}:${s.n}`, projectId: pid, projectName: p.name, n: s.n, who: "office", whoName: officeFirst, what: `Stage ${s.n} waiting to open`, days, daysWords: dayCount(days), href: PROJECT_HREF.stage(pid, s.n), tone: days > 0 ? "late" : "waiting" });
        }
        // The site: the open stage late, the week's photos late or missed.
        const open = board?.open;
        const engineers = listWords(p.team.engineers.map(firstOf)) || firstOf(firm.projectManagerOf(pid) ?? "");
        if (open?.late)
          rows.push({ id: `site:stage:${pid}:${open.n}`, projectId: pid, projectName: p.name, n: open.n, who: "site", whoName: engineers, what: `Stage ${open.n} late`, days: open.daysLate, daysWords: dayCount(open.daysLate), href: PROJECT_HREF.stage(pid, open.n), tone: "late" });
        // The last Saturday owed (not today's, which is still due): nothing posted for it. On a
        // Saturday that is last week's, so a site a week behind still shows here.
        const weekly = firm.weeklyProgress(pid);
        const owed = weekly.weeks.find((w) => w.state !== "due");
        // Weeks with no stage open are not owed (F16), so an older miss is not "last week's".
        if (owed && owed.entryId === null && daysBetween(owed.week, firmOf().today) < 14) {
          const days = Math.max(0, daysBetween(owed.week, firmOf().today));
          rows.push({
            id: `site:photos:${pid}`,
            projectId: pid,
            projectName: p.name,
            n: open?.n ?? null,
            who: "site",
            whoName: engineers,
            what: owed.state === "late" ? "Week's photos late" : "Last week's photos missed",
            days,
            daysWords: dayCount(days),
            href: open ? PROJECT_HREF.stage(pid, open.n, "photos") : PROJECT_HREF.project(pid),
            tone: "late",
          });
        }
      }
      rows.sort((a, b) => b.days - a.days || a.who.localeCompare(b.who) || a.id.localeCompare(b.id));
      const total = (who: DelayRow["who"]) => {
        const mine = rows.filter((r) => r.who === who);
        // The longest single wait, not a sum: four waits of 5, 5, 2 and 1 days are not "13 days" (F68).
        return { count: mine.length, days: mine.reduce((s, r) => s + r.days, 0), longest: mine.reduce((m, r) => Math.max(m, r.days), 0) };
      };
      const customer = total("customer");
      const architect = total("architect");
      const office = total("office");
      const site = total("site");
      const words =
        [customer.count ? `Client ${customer.count}` : "", architect.count ? `Architect ${architect.count}` : "", office.count ? `Office ${office.count}` : "", site.count ? `Site ${site.count}` : ""]
          .filter(Boolean)
          .join(" · ") || "Nothing holding things up";
      return { rows, totals: { customer, architect, office, site, words } };
    });

  return { drawingsInbox, myRequests, architectRequests, notificationsFor, delays };
}

/** Where a site row about a request opens: its stage's Order material tab, at the request (Poetry, 19 Dec). */
export function siteRequestHref(r: { no: string; projectId: ProjectId; n: number }): string {
  return stageRequestHref(r);
}
