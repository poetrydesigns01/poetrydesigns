/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { RailStageChanges } from "@/components/site-changes/client-changes";
import { beforePortal, BEFORE_PORTAL_WORDS } from "@/lib/clean-start";
import type { ProjectId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import type { TimelineView } from "@/lib/portal";
import type { Progress } from "./data";
import { ArrowIcon, CheckIcon, LockIcon } from "./icons";

// The ten milestones down the home's right side: done, now and to come, each with its
// expected finish. The first one waiting on its instalment shows a padlock. The days her
// changes added show in bold brick where they landed and in total. On a house brought in while
// being built, the stages finished before it joined the portal fold into one "Before the
// portal" line. A change she asked for on site sits under its stage while it is open, with the
// days the stage has been on hold at her request and her next step.

function StageDot({
  state,
  n,
  locked = false,
}: {
  state: "done" | "current" | "upcoming";
  n: number;
  locked?: boolean;
}) {
  return (
    <span className="stage-dot relative" data-state={state} aria-hidden="true">
      {state === "done" ? (
        <CheckIcon />
      ) : locked ? (
        <LockIcon className="size-3 text-ink-soft" />
      ) : (
        <span className={state === "current" ? "text-laterite" : "text-ink-soft"}>{n}</span>
      )}
    </span>
  );
}

const STATE_WORDS = { done: "done", current: "under way", upcoming: "to come" } as const;

/** A milestone held for its instalment has not started, whatever its dates say. */
function shownState(row: TimelineView["rows"][number]): "done" | "current" | "upcoming" {
  return row.held ? "upcoming" : row.state;
}

export function StageRail({
  timeline,
  progress,
  portalFrom,
  projectId,
}: {
  timeline: TimelineView;
  progress: Progress;
  /** The day the house joined the portal, for a house brought in while being built. */
  portalFrom?: string;
  /** Her house: its open changes on site show under their stages. */
  projectId?: ProjectId;
}) {
  const all = timeline.rows.filter((r) => r.n >= 1);
  const firstAfter = all.findIndex((r) => !(r.state === "done" && beforePortal({ portalFrom }, r.doneOn)));
  const earlier = all.slice(0, firstAfter === -1 ? all.length : firstAfter);
  const rows = all.slice(earlier.length);
  const firstLocked = rows.find((r) => r.locked && r.state !== "done")?.n ?? null;

  return (
    <section className="glass grid gap-1 p-2 sm:p-3" aria-labelledby="rail-title">
      <div className="flex items-center justify-between gap-3 px-3 pt-2 pb-1">
        <h2 id="rail-title" className="display text-22 text-ink">
          Timeline
        </h2>
        {timeline.extraDays > 0 && <span className="glass-chip chip-late">+{timeline.extraDays} days</span>}
      </div>
      <ol className="stage-rail">
        {earlier.length > 0 && (
          <li className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-1.5">
            <StageDot state="done" n={earlier[0].n} />
            <span className="truncate text-15 text-ink">
              {earlier.length === 1 ? `Stage ${earlier[0].n}` : `Stages ${earlier[0].n} to ${earlier[earlier.length - 1].n}`}
              <span className="sr-only">, done</span>
            </span>
            <span className="text-13 text-ink-soft">{BEFORE_PORTAL_WORDS}</span>
          </li>
        )}
        {rows.map((row) => {
          const added = row.changes.reduce((total, c) => total + c.days, 0);
          const state = shownState(row);
          const locked = row.n === firstLocked;
          return (
            <li
              key={row.n}
              className={`relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-1.5 ${
                row.n === progress.milestone ? "glass-inner" : ""
              }`}
            >
              <StageDot state={state} n={row.n} locked={locked} />
              <span className="flex min-w-0 items-center gap-2">
                <span className={`truncate text-15 ${state === "upcoming" ? "text-ink-soft" : "text-ink"}`}>
                  {row.name}
                </span>
                {added > 0 && <span className="late-text flex-none text-13">+{added}d</span>}
                <span className="sr-only">
                  , stage {row.n}, {locked ? `opens when instalment ${row.n} is received` : STATE_WORDS[state]}
                  {added > 0 ? `, ${added} days added by changes` : ""}
                </span>
              </span>
              <span className="figure text-13 text-ink-soft">{formatShortDate(row.expectedDate)}</span>
              {projectId && <RailStageChanges projectId={projectId} n={row.n} />}
            </li>
          );
        })}
      </ol>
      <Link href="/client/timeline" className="btn btn-glass mt-2 gap-2">
        Full timeline
        <ArrowIcon />
      </Link>
    </section>
  );
}
