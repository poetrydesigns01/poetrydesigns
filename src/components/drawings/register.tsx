/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState, type ReactNode } from "react";
import { Empty } from "@/components/architect/glass-ui";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import type { Tone } from "@/lib/portal";
import { drawingAnchor, PROJECT_HREF } from "@/lib/project-routes";
import type { DesignDrawingGroup, DrawingStageSummary } from "@/lib/role-screen";
import { DrawingRow, useHashTarget } from "./drawing-kit";

// A house's drawings, stage by stage (Poetry, 12 Dec): one line per construction stage (the work
// each drawing comes before) saying how many are issued, how many are late or flagged, and the
// issued line ("Drawings issued · 4 Dec", or red "2 of 5 drawings not issued"). A line opens to
// its drawing rows, each with "Open stage" to act where the work is. With `design`, the client's
// design sheets come first as the "Design" group. A link to "#drawing-<id>" (or "#<id>") opens
// that drawing's stage. No money anywhere.

function Chevron({ open }: { open: boolean }) {
  return (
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
  );
}

/** "1 late · 1 flagged · 1 to accept · 2 due soon": what needs a look in a stage, "" when nothing does. */
function stageNeeds(s: DrawingStageSummary): string {
  const parts: string[] = [];
  if (s.line.late > 0) parts.push(`${s.line.late} late`);
  if (s.line.flagged > 0) parts.push(`${s.line.flagged} flagged`);
  if (s.toAccept > 0) parts.push(`${s.toAccept} to accept`);
  const soon = s.drawings.filter((d) => d.alert && !d.overdue).length;
  if (soon > 0) parts.push(`${soon} due soon`);
  const questions = s.drawings.filter((d) => d.openQuery).length;
  if (questions > 0) parts.push(`${questions} ${questions === 1 ? "question" : "questions"}`);
  return parts.join(" · ");
}

/** The Design group's chip: what still waits on the client's sheets. */
function designChip(g: DesignDrawingGroup): { tone: Tone; words: string } {
  if (g.total > 0 && g.approved === g.total) return { tone: "done", words: "All approved" };
  if (g.toRevise > 0) return { tone: "progress", words: `${g.toRevise} to revise` };
  if (g.waiting > 0) return { tone: "waiting", words: `${g.waiting} with client` };
  return { tone: "locked", words: "Under way" };
}

export function DrawingRegister({
  projectId,
  me,
  design,
  designOpen = false,
}: {
  projectId: ProjectId;
  me: PersonId;
  /** The client's design sheets, shown under the Design line. */
  design?: ReactNode;
  /** Whether the Design line starts open (a house still in design). */
  designOpen?: boolean;
}) {
  const firm = useFirm();
  const byStage = firm.drawingsByStage(projectId);
  const register = firm.projectDrawings(projectId);
  const hash = useHashTarget();
  const focusId = hash ? (firm.drawing(hash.replace(/^drawing-/, ""))?.id ?? firm.drawing(hash)?.id ?? null) : null;
  const focusStage = focusId ? byStage.stages.find((s) => s.drawings.some((d) => d.id === focusId))?.n : undefined;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const role = firm.person(me)?.role;

  const group = design && byStage.design ? byStage.design : null;
  if (byStage.total === 0 && !group) {
    return (
      <section className="glass p-4">
        <Empty>No drawings yet</Empty>
      </section>
    );
  }

  const isOpen = (key: string, start: boolean) => toggled[key] ?? start;
  const flip = (key: string, now: boolean) => setToggled((prev) => ({ ...prev, [key]: !now }));
  // The band the timelines follow, for the architects and the office: the plot area BD entered.
  const showBand = !!register && (role === "architect" || role === "admin");

  return (
    <div className="grid gap-4">
      {byStage.total > 0 && (
        <section aria-label="Drawings" className="glass-strong grid gap-3 p-4 sm:p-5">
          <dl className="grid grid-cols-3 gap-2 text-ink">
            <div className="glass-inner p-2.5">
              <dt className="lettering text-ink-soft">Issued</dt>
              <dd className="figure text-22">
                {byStage.issued}/{byStage.total}
              </dd>
            </div>
            <div className="glass-inner p-2.5">
              <dt className="lettering text-ink-soft">Late</dt>
              <dd className={`figure text-22 ${byStage.late > 0 ? "text-brick" : ""}`}>{byStage.late}</dd>
            </div>
            <div className="glass-inner p-2.5">
              <dt className="lettering text-ink-soft">Flagged</dt>
              <dd className={`figure text-22 ${byStage.flagged > 0 ? "text-brick" : ""}`}>{byStage.flagged}</dd>
            </div>
          </dl>
          {showBand && register && (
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
          )}
        </section>
      )}

      <ol className="grid gap-2">
        {group && (
          <li className="glass p-2 sm:p-3">
            {(() => {
              const open = isOpen("design", designOpen);
              const chip = designChip(group);
              const panelId = `drawings-${projectId}-design`;
              return (
                <>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => flip("design", open)}
                    className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 text-left hover:bg-white/45"
                  >
                    <Chevron open={open} />
                    <span className="min-w-0 flex-[1_1_10rem]">
                      <span className="lettering block text-ink-soft">Design</span>
                      <span className="block truncate text-17 font-semibold text-ink">Client design sheets</span>
                    </span>
                    <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
                    <span className="figure w-12 shrink-0 text-right text-15 text-ink" aria-label={`${group.approved} of ${group.total} approved`}>
                      {group.approved}/{group.total}
                    </span>
                  </button>
                  {open && (
                    <div id={panelId} className="mt-2">
                      {design}
                    </div>
                  )}
                </>
              );
            })()}
          </li>
        )}
        {byStage.stages.map((s) => {
          const key = `stage-${s.n}`;
          const title = (
            <span className="min-w-0 flex-[1_1_10rem]">
              <span className="lettering block text-ink-soft">{s.name}</span>
              <span className="block truncate text-17 font-semibold text-ink">{s.work}</span>
            </span>
          );
          // A stage with nothing to open keeps the chevron's room, so every title starts on one line.
          if (s.drawings.length === 0) {
            return (
              <li key={s.n} id={key} className="glass p-2 sm:p-3">
                <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5">
                  <span className="w-4 shrink-0" aria-hidden="true" />
                  {title}
                  <span className="text-13 text-ink-soft">{s.line.words}</span>
                </div>
              </li>
            );
          }
          const open = isOpen(key, s.n === focusStage);
          const needs = stageNeeds(s);
          const panelId = `drawings-${projectId}-${key}`;
          return (
            <li key={s.n} id={key} className="glass scroll-mt-24 p-2 sm:p-3">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => flip(key, open)}
                className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 text-left hover:bg-white/45"
              >
                <Chevron open={open} />
                {title}
                {/* The pill, then the count in a column of its own, so every count ends on one edge. */}
                <StatusChip tone={s.line.tone}>{s.line.words}</StatusChip>
                <span className="figure w-12 shrink-0 text-right text-15 text-ink" aria-label={`${s.line.issued} of ${s.line.total} issued`}>
                  {s.line.issued}/{s.line.total}
                </span>

                {needs && <span className="basis-full pl-7 text-13 text-ink-soft">{needs}</span>}
              </button>
              {open && (
                <ul id={panelId} className="mt-1 grid grid-cols-1 gap-1">
                  {s.drawings.map((d) => (
                    <DrawingRow key={d.id} d={d} me={me} anchor stageHref={PROJECT_HREF.stage(projectId, s.n, drawingAnchor(d.id))} />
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
