/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Empty } from "@/components/architect/glass-ui";
import { StatusChip } from "@/components/register/status-chip";
import { GATE_NOTE, neededBeforeStage } from "@/lib/drawing-schedule";
import type { DrawingStageGroup } from "@/lib/drawings";
import { useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { drawingGroupName } from "@/lib/words";
import { DrawingRow } from "./drawing-kit";

// A project's drawing register, group by group as Poetry's schedule issues them to site, each
// named by when it is needed ("Before stage 1", "Before stage 5"), never by a stage number of its
// own: "Stage" is only the ten building stages. A few figures and the
// project's plot band head it (the band sets each drawing's days); a stage's clock starts when
// the stage before is all uploaded, and it opens when something in it needs doing. A link to
// "#<drawing id>" opens that drawing's stage and brings it into view.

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

function stageChip(s: DrawingStageGroup, groups: DrawingStageGroup[]): { tone: Tone; words: string } {
  const c = s.counts;
  // A flag or a correction outranks "Received": the stage may be holding up site work.
  const correcting = s.drawings.filter((d) => d.correcting).length;
  if (correcting > 0) return { tone: "late", words: `${correcting} being corrected` };
  if (c.flagged > 0) return { tone: "late", words: `${c.flagged} flagged` };
  if (c.total > 0 && c.done === c.total) return { tone: "done", words: "Received" };
  if (c.overdue > 0) return { tone: "late", words: `${c.overdue} overdue` };
  if (c.uploaded > 0) return { tone: "progress", words: `${c.uploaded} with engineer` };
  if (c.dueSoon > 0) return { tone: "waiting", words: `${c.dueSoon} due soon` };
  if (s.afterStage !== null) {
    // The group it waits on, by its work: "After footing drawings".
    const before = groups.find((g) => g.no === s.afterStage)?.name;
    // Lower-case the first letter only of an ordinary word ("Footing"), never of "TF".
    const word = before && !/^[A-Z]{2}/.test(before) ? `${before.charAt(0).toLowerCase()}${before.slice(1)}` : before;
    return { tone: "locked", words: word ? `After ${word} drawings` : "Upcoming" };
  }
  return { tone: "locked", words: "Upcoming" };
}

/** When a stage's clock started, or the day its drawings were all uploaded (a later sheet the site asked for still to come keeps "Started"). */
function stageWhen(s: DrawingStageGroup): string {
  if (s.uploadedOn && s.counts.missing === 0) return `Uploaded ${formatShortDate(s.uploadedOn)}`;
  if (s.startedOn) return `Started ${formatShortDate(s.startedOn)}`;
  return "";
}

/** Whether a stage starts open: something in it to do now, or the first stage not finished. */
function needsLook(s: DrawingStageGroup): boolean {
  const c = s.counts;
  return c.overdue > 0 || c.flagged > 0 || c.uploaded > 0 || c.dueSoon > 0 || s.drawings.some((d) => d.correcting);
}

export function DrawingRegister({ projectId, me }: { projectId: ProjectId; me: PersonId }) {
  const firm = useFirm();
  const register = firm.projectDrawings(projectId);
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const focusId = hash ? (firm.drawing(hash)?.id ?? null) : null;
  const focusStage = focusId ? register?.drawings.find((d) => d.id === focusId)?.stage : undefined;
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const rows = useRef(new Map<string, HTMLLIElement>());

  useEffect(() => {
    if (focusId) rows.current.get(focusId)?.scrollIntoView({ block: "center" });
  }, [focusId]);

  if (!register) {
    return (
      <section className="glass p-4">
        <Empty>No drawings yet</Empty>
      </section>
    );
  }

  const c = register.counts;
  const summary = firm.drawingSummary.find((s) => s.projectId === projectId);
  const firstOpen = register.stages.find((s) => s.counts.done < s.counts.total)?.no;
  const isOpen = (s: DrawingStageGroup) =>
    toggled[s.no] ?? (s.no === focusStage || needsLook(s) || s.no === firstOpen);

  return (
    <div className="grid gap-4">
      <section aria-label="Drawings" className="glass-strong grid gap-3 p-4 sm:p-5">
        <dl className="grid grid-cols-2 gap-2 text-ink sm:grid-cols-4">
          <div className="glass-inner p-2.5">
            <dt className="lettering text-ink-soft">Received</dt>
            <dd className="figure text-22">
              {c.done}/{c.total}
            </dd>
          </div>
          <div className="glass-inner p-2.5">
            <dt className="lettering text-ink-soft">With engineer</dt>
            <dd className="figure text-22">{c.uploaded}</dd>
          </div>
          <div className="glass-inner p-2.5">
            <dt className="lettering text-ink-soft">Overdue</dt>
            <dd className={`figure text-22 ${c.overdue > 0 ? "text-brick" : ""}`}>{c.overdue}</dd>
          </div>
          <div className="glass-inner p-2.5">
            <dt className="lettering text-ink-soft">Flagged</dt>
            <dd className={`figure text-22 ${c.flagged > 0 ? "text-brick" : ""}`}>{c.flagged}</dd>
          </div>
        </dl>
        {/* The band the timelines follow: from the plot area BD entered, else the usual band until it is. */}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-soft">
          {register.bandMissing || register.plotArea === null ? (
            <span className="late-text">Plot area not entered</span>
          ) : (
            <span>
              Plot <span className="figure text-ink">{register.plotArea.toLocaleString("en-IN")}</span> sq ft
            </span>
          )}
          <span className="glass-chip">{`Days for ${register.bandLabel}`}</span>
        </p>
        {/* The gate's rule shows while a drawing is still to reach site. */}
        {(c.done < c.total || (summary?.gatedTasks ?? 0) > 0) && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-soft">
            {summary && summary.gatedTasks > 0 && (
              <StatusChip tone="late">{`${summary.gatedTasks} site ${summary.gatedTasks === 1 ? "task" : "tasks"} on hold`}</StatusChip>
            )}
            <span>{GATE_NOTE}</span>
          </p>
        )}
      </section>

      <ol className="grid gap-3">
        {register.stages.map((s) => {
          const open = isOpen(s);
          const chip = stageChip(s, register.stages);
          const when = stageWhen(s);
          const panelId = `drawings-${projectId}-stage-${s.no}`;
          return (
            <li key={s.no} className="glass p-2 sm:p-3">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setToggled((prev) => ({ ...prev, [s.no]: !open }))}
                className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 text-left hover:bg-white/45"
              >
                <svg
                  viewBox="0 0 16 16"
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className={`shrink-0 text-ink-soft transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 3.5 4.5 4.5L6 12.5" />
                </svg>
                <span className="min-w-0 flex-[1_1_10rem]">
                  <span className="lettering block text-ink-soft">{drawingGroupName(neededBeforeStage(s.no))}</span>
                  <span className="block truncate text-17 font-semibold text-ink">{s.name}</span>
                  {when && <span className="block truncate text-13 text-ink-soft">{when}</span>}
                </span>
                <span className="figure text-15 text-ink">
                  {s.counts.done}/{s.counts.total}
                </span>
                <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
              </button>
              {open && (
                <ul id={panelId} className="mt-1 grid grid-cols-1 gap-1">
                  {s.drawings.map((d) => (
                    <DrawingRow
                      key={d.id}
                      d={d}
                      me={me}
                      focused={d.id === focusId}
                      rowRef={(el) => {
                        if (el) rows.current.set(d.id, el);
                        else rows.current.delete(d.id);
                      }}
                    />
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
