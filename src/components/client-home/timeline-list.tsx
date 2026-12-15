/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { RequestRows, StageChangeAsk } from "@/components/hours/client-requests";
import { ClientChangeChip, ClientChangeList, useClientChanges } from "@/components/site-changes/client-changes";
import { beforePortal, BEFORE_PORTAL_WORDS } from "@/lib/clean-start";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { formatDate, formatShortDate } from "@/lib/format";
import type { TimelineInstalment, TimelineStage, TimelineView } from "@/lib/portal";
import { requestAnchor, stageAnchor } from "@/lib/project-routes";
import type { ClientWeek } from "@/lib/site-stages";
import type { SiteChangeView } from "@/lib/site-changes";
import type { StageKey, StageRequests } from "@/lib/stage-requests";
import { dateRangeWords, instalmentName, stageFigure, daysText } from "@/lib/words";
import { CheckIcon } from "./icons";
import { StageWeeks } from "./stage-weeks";
import {
  addedLabel,
  Diamond,
  dueWeekLabel,
  instalmentAhead,
  instalmentOpens,
  instalmentTone,
  instalmentWords,
  StageMark,
  weekSpan,
} from "./week-gantt";
import { today } from "@/lib/clock";

// Her stage list: one row per workflow stage with its dates, the instalment that opens it (a
// brick pill with its due week's date until the project reaches that week, plain after; at every
// width, as the week chart is closed until she opens it), and its expected finish. A stage opens
// on tap: "Request change" first while the stage is not finished, the requests she raised inside
// it with where each stands (and a cost to approve), then the weeks the site posted while it was
// built (photos, how far, remarks). On a house being built, a construction stage's change is a
// change on site: her changes there show where they stand, the days the stage has been on hold
// at her request and her next step (components/site-changes). The stage in hand starts open.
// What is already finished folds into one line each (before construction, stages done) and
// opens on tap, so the list stays short. A link to "#stage-m5" or "#request-<id>" opens that stage.

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

function when(iso: string): string {
  return iso.slice(0, 4) === today().slice(0, 4) ? formatShortDate(iso) : formatDate(iso);
}

function Pins({ list }: { list: TimelineInstalment[] }) {
  if (list.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {list.map((i) => {
        const short = instalmentName(i.n);
        return instalmentAhead(i) ? (
          <span key={i.n} className="wk-due-pill" title={`${i.label} · ${i.status}`}>
            <span aria-hidden="true">
              {short} · {dueWeekLabel(i)}
            </span>
            <span className="sr-only">{instalmentWords(i)}</span>
          </span>
        ) : (
          <span key={i.n} className="inline-flex items-center gap-1" title={`${i.label} · ${i.status}`}>
            <Diamond tone={instalmentTone(i)} small />
            <span className="text-ink" aria-hidden="true">
              {short} · {dueWeekLabel(i)}
            </span>
            <span className="sr-only">{instalmentWords(i)}</span>
          </span>
        );
      })}
    </span>
  );
}

/** The weeks posted in a stage, as a camera and a count. */
function WeeksChip({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span className="glass-chip gap-1.5">
      <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M2.8 6.5h3.4l1.5-2.2h4.6l1.5 2.2h3.4v9.6H2.8z M10 13.6a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4z" />
      </svg>
      <span className="figure">{n}</span>
      <span className="sr-only">{n === 1 ? "week of site photos" : "weeks of site photos"}</span>
    </span>
  );
}

/** Her requests in a stage, in one chip: a cost waiting on her first. */
function RequestChip({ group }: { group: StageRequests | undefined }) {
  if (!group || group.requests.length === 0) return null;
  if (group.forViewer > 0) return <span className="glass-chip chip-waiting">Cost to approve</span>;
  const n = group.requests.length;
  return <span className="glass-chip">{`${n} ${n === 1 ? "request" : "requests"}`}</span>;
}

type Asking = {
  projectId: ProjectId;
  /** This tab may ask (the client herself). */
  mayAsk: boolean;
  /** The request a link named. */
  focusId: string | null;
  /** The house is being built: a construction stage takes a change on site. */
  building: boolean;
  /** Her changes on site, the client they are made as, and whether her tab may raise one on a stage. */
  site: { me: string; forStage: (n: number) => SiteChangeView[]; mayRaise: (n: number) => boolean };
};

function Row({
  stage,
  pins,
  lockedFirst,
  added,
  group,
  weeks,
  open,
  onToggle,
  asking,
  rowRef,
  earlier = false,
}: {
  stage: TimelineStage;
  pins: TimelineInstalment[];
  lockedFirst: boolean;
  /** Days her changes add here, printed in brick. */
  added: number;
  group: StageRequests | undefined;
  /** The weeks the site posted for this stage, newest first. */
  weeks: ClientWeek[];
  open: boolean;
  onToggle: () => void;
  asking: Asking | null;
  rowRef: (el: HTMLLIElement | null) => void;
  /** Finished before the house joined the portal: "Before the portal" instead of its date. */
  earlier?: boolean;
}) {
  const state = stage.state;
  const n = stage.milestone;
  // A construction stage of a house being built takes a change on site; any other a request.
  const onSite = !!asking?.building && n !== null;
  const changes = asking && n !== null ? asking.site.forStage(n) : [];
  const canAsk = !!asking?.mayAsk && (onSite && n !== null ? asking.site.mayRaise(n) : !!group?.canRequest);
  const openable =
    weeks.length > 0 || changes.length > 0 || (!!asking && (canAsk || (!!group && group.requests.length > 0)));
  const panelId = `stage-panel-${stage.id}`;
  const body = (
    <>
      <StageMark stage={stage} lockedFirst={lockedFirst} />
      <span className="grid min-w-0">
        <span
          className={`line-clamp-2 text-15 leading-snug ${state === "upcoming" || state === "held" ? "text-ink-soft" : "text-ink"} ${
            state === "current" ? "font-semibold" : ""
          }`}
        >
          {stage.short}
        </span>
        <span className="lettering flex flex-wrap items-center gap-x-2.5 text-ink-soft">
          <span>{weekSpan(stage)}</span>
          <Pins list={pins} />
        </span>
      </span>
      <span className="grid justify-items-end gap-0.5 text-right">
        {earlier ? (
          <span className="text-13 whitespace-nowrap text-ink-soft">{BEFORE_PORTAL_WORDS}</span>
        ) : (
          <span className="figure text-15 whitespace-nowrap text-ink">
            <span className="sr-only">{stage.doneOn ? "Finished " : "Expected "}</span>
            {when(stage.doneOn ?? stage.expectedEnd)}
          </span>
        )}
        {added > 0 && (
          <span className="late-text text-13">
            +{daysText(added)}<span className="sr-only"> from your changes</span>
          </span>
        )}
        {lockedFirst && stage.milestone && <span className="text-13 text-ink-soft">After instalment {stage.milestone}</span>}
        <span className="flex flex-wrap items-center justify-end gap-1">
          <WeeksChip n={weeks.length} />
          <ClientChangeChip changes={changes} />
          <RequestChip group={group} />
        </span>
      </span>
    </>
  );

  return (
    <li
      ref={rowRef}
      id={stageAnchor(stage.id)}
      className={`glass-row grid scroll-mt-24 gap-2 px-3 py-2.5 ${state === "current" ? "bg-white/45" : ""}`}
    >
      {openable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={onToggle}
          className="grid min-h-11 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 text-left"
        >
          {body}
          <svg
            viewBox="0 0 20 20"
            className={`size-4 text-ink-soft transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          >
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">{body}</div>
      )}
      {state === "current" && (
        <div className="flex items-center gap-2 pl-[34px]">
          <div className="wk-mini flex-1" aria-hidden="true">
            <span style={{ transform: `scaleX(${stage.percent / 100})` }} />
          </div>
          <span className="figure text-13 text-ink">
            {stage.milestone !== null ? stageFigure(stage.milestone, stage.percent) : `${stage.percent}%`}
          </span>
        </div>
      )}
      {openable && open && (
        <div id={panelId} className="grid gap-3 pt-1 sm:pl-[34px]">
          {/* "Request change" first, then what she asked here, then the site's weeks of photos. */}
          {asking && (
            <div className="grid gap-2">
              {canAsk && <StageChangeAsk projectId={asking.projectId} stage={stage.id} stageName={stage.short} />}
              <ClientChangeList changes={changes} me={asking.site.me} mayAct={asking.mayAsk} label={`Your changes in ${stage.short}`} />
              {group && <RequestRows requests={group.requests} label={`Your requests in ${stage.short}`} focusId={asking.focusId} />}
            </div>
          )}
          <StageWeeks weeks={weeks} stageName={stage.short} />
        </div>
      )}
    </li>
  );
}

function Folded({
  title,
  weeks,
  count,
  startOpen,
  children,
}: {
  title: string;
  weeks: string;
  count: number;
  /** A link names a stage inside. */
  startOpen: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <details open={startOpen || undefined}>
        <summary className="wk-summary glass-row grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-3 py-2.5">
          <span className="stage-dot" data-state="done" aria-hidden="true">
            <CheckIcon />
          </span>
          <span className="grid min-w-0">
            <span className="truncate text-15 text-ink">{title}</span>
            <span className="lettering text-ink-soft">{weeks}</span>
          </span>
          <span className="glass-chip chip-done">{count} done</span>
          <svg viewBox="0 0 20 20" className="wk-chevron size-4 text-ink-soft" aria-hidden="true">
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </summary>
        <ol className="grid gap-0.5 pt-0.5">{children}</ol>
      </details>
    </li>
  );
}

export function TimelineList({
  timeline,
  requests,
  weeks = [],
  projectId,
  mayAsk = false,
  portalFrom,
}: {
  timeline: TimelineView;
  /** The weeks the site posted for her (firm.clientWeekly), newest first: each shows inside its stage. */
  weeks?: ClientWeek[];
  /** Her requests by stage (firm.requestsByStage): each stage then opens to them and to "Request change". */
  requests?: StageRequests[];
  projectId?: ProjectId;
  /** This tab may ask for a change: the client herself, not a staff login looking at her pages. */
  mayAsk?: boolean;
  /** The day a house brought in while being built joined the portal: stages finished before it say "Before the portal". */
  portalFrom?: string;
}) {
  const { stages, instalments } = timeline;
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const rows = useRef(new Map<string, HTMLLIElement>());
  const groupOf = (id: StageKey) => requests?.find((g) => g.stage === id);
  // The stage and request a link names: "#stage-m5", or "#request-<id>" (its stage).
  const focusStage =
    stages.find((s) => stageAnchor(s.id) === hash)?.id ??
    requests?.find((g) => g.requests.some((r) => requestAnchor(r.id) === hash))?.stage ??
    null;
  const focusId = requests?.flatMap((g) => g.requests).find((r) => requestAnchor(r.id) === hash)?.id ?? null;
  const current = stages.find((s) => s.state === "current")?.id ?? null;
  const firm = useFirm();
  const site = useClientChanges(projectId);
  const building = firm.project(projectId ?? "")?.phase === "building";
  const asking: Asking | null = requests && projectId ? { projectId, mayAsk, focusId, building, site } : null;

  useEffect(() => {
    if (focusStage) rows.current.get(focusStage)?.scrollIntoView({ block: "start" });
  }, [focusStage]);

  const pinsFor = (id: string) => instalments.filter((i) => instalmentOpens(i) === id);
  const firstLocked = stages.find((s) => s.locked && s.state !== "done")?.id ?? null;
  const anyAhead = instalments.some(instalmentAhead);
  // A stage with a change of hers still open on site starts open too: its next step may be hers.
  const changeOpen = (id: StageKey) => {
    const n = stages.find((s) => s.id === id)?.milestone ?? null;
    return n !== null && site.forStage(n).some((c) => c.open);
  };
  const isOpen = (id: StageKey) => toggled[id] ?? (id === focusStage || id === current || changeOpen(id));
  const earlier = (stage: TimelineStage) => stage.state === "done" && beforePortal({ portalFrom }, stage.doneOn);
  /** A folded run's dates, or "Before the portal" when every stage in it finished before then. */
  const runWords = (list: TimelineStage[]) =>
    list.every(earlier)
      ? BEFORE_PORTAL_WORDS
      : dateRangeWords(list[0].expectedStart, list[list.length - 1].doneOn ?? list[list.length - 1].expectedEnd);
  const row = (stage: TimelineStage) => (
    <Row
      key={stage.id}
      stage={stage}
      pins={pinsFor(stage.id)}
      lockedFirst={stage.id === firstLocked}
      added={addedLabel(stages, stages.indexOf(stage))}
      group={groupOf(stage.id)}
      weeks={stage.milestone === null ? [] : weeks.filter((w) => w.stage === stage.milestone)}
      open={isOpen(stage.id)}
      onToggle={() => setToggled((t) => ({ ...t, [stage.id]: !isOpen(stage.id) }))}
      asking={asking}
      earlier={earlier(stage)}
      rowRef={(el) => {
        if (el) rows.current.set(stage.id, el);
        else rows.current.delete(stage.id);
      }}
    />
  );

  const pre = stages.filter((s) => s.phase === "pre-construction");
  const build = stages.filter((s) => s.phase === "construction");
  const close = stages.filter((s) => s.phase === "close-out");
  const preDone = pre.every((s) => s.state === "done");
  // Stages finished from the start fold into one line once there are two or more.
  const doneCount = build.findIndex((s) => s.state !== "done");
  const builtRun = doneCount === -1 ? build.length : doneCount;
  const folded = builtRun >= 2 ? build.slice(0, builtRun) : [];
  const open = build.slice(folded.length);
  const holds = (list: TimelineStage[]) => !!focusStage && list.some((s) => s.id === focusStage);

  return (
    <section className="glass-strong p-2" aria-labelledby="plan-list-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 pt-2 pb-2">
        <h2 id="plan-list-title" className="display text-22 text-ink">
          Stages
        </h2>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {asking?.mayAsk && requests?.some((g) => g.canRequest) && (
            <span className="text-13 text-ink-soft">Open a stage to ask for a change</span>
          )}
          {anyAhead && (
            <span className="flex items-center gap-1.5 text-13 text-ink-soft" aria-hidden="true">
              <span className="wk-key" data-kind="due" />
              Due ahead
            </span>
          )}
        </span>
      </div>
      <ol className="grid gap-0.5">
        {preDone ? (
          <Folded
            title="Before construction"
            weeks={runWords(pre)}
            count={pre.length}
            startOpen={holds(pre)}
          >
            {pre.map(row)}
          </Folded>
        ) : (
          pre.map(row)
        )}
        {folded.length > 0 && (
          <Folded
            title={`Stages 1–${folded.length}`}
            weeks={runWords(folded)}
            count={folded.length}
            startOpen={holds(folded)}
          >
            {folded.map(row)}
          </Folded>
        )}
        {open.map(row)}
        {close.map(row)}
      </ol>
    </section>
  );
}
