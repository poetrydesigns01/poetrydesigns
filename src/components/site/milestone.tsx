/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { TODAY } from "@/lib/demo-data";
import { useFirm } from "@/lib/demo-store";
import { dayWords } from "@/lib/drawing-schedule";
import type { Firm } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { daysBetween, datePart, formatShortDate } from "@/lib/format";
import type { SiteMilestoneView, Tone } from "@/lib/portal";
import { Icon, PanelHead, dateSpan, type IconName } from "./site-kit";

// What the site screens share about a stage: its line for a board, and what the site is
// waiting for from the design side (design items and drawings not yet in).

/** "Stage 4 · 26 Oct – 22 Nov", for a board's state line. */
export function stageLine(stage: SiteMilestoneView): string {
  return `Stage ${stage.n} · ${dateSpan(stage.plannedStart, stage.plannedEnd)}`;
}

// ---- Awaited from design ----

type AwaitedItem = {
  key: string;
  icon: IconName;
  /** "S-212", for a drawing sheet. */
  sheet?: string;
  title: string;
  /** Who it is with: "Ananya", "Client". */
  who: string;
  /** When the site needs it (a design task's planned end; a drawing's due date, for sorting). */
  need: string | null;
  /** A drawing's timeline in words, said in place of the date: "Due tomorrow", "Starts after stage 2". */
  line?: string;
  chip: { words: string; tone: Tone };
  daysLate: number;
};

/**
 * What the site waits for from the design side: the plan's design tasks for project
 * initiation, the open stage and the next (MEP drawings, structural details,
 * door frames, tile schedules), and the drawing sheets not yet in. Late ones first.
 */
function awaitedFor(firm: Firm, projectId: ProjectId): AwaitedItem[] {
  const plan = firm.plan(projectId);
  const cur = plan?.currentMilestone ?? null;
  const items = firm.designStages(projectId).flatMap((s) => s.items);
  const design: AwaitedItem[] = (plan?.tasks ?? [])
    .filter(
      (t) =>
        t.track === "design" &&
        t.state !== "done" &&
        (t.stage === "initiation" || (cur !== null && t.milestone !== null && t.milestone <= cur + 1)),
    )
    .map((t) => {
      const item = items.find((i) => i.id === t.templateId);
      const withClient = t.clientApproves && item?.status === "waiting";
      const need = item?.neededBy ?? t.plannedEnd;
      const since = withClient && item?.uploadedAt ? daysBetween(datePart(item.uploadedAt), TODAY) : 0;
      const chip =
        t.daysLate > 0
          ? { words: `${dayWords(t.daysLate)} late`, tone: "late" as const }
          : t.state === "locked"
            ? { words: "Locked", tone: "locked" as const }
            : withClient
              ? { words: since > 0 ? `With client ${since} d` : "With client", tone: "waiting" as const }
              : item?.status === "modify"
                ? { words: "Being revised", tone: "progress" as const }
                : { words: "In design", tone: "progress" as const };
      return {
        key: t.id,
        icon: "pencil" as const,
        title: t.name,
        who: withClient ? "Client" : ((t.assignee ? firm.person(t.assignee)?.first : undefined) ?? "Architect"),
        need,
        chip,
        daysLate: t.daysLate,
      };
    });
  const drawings: AwaitedItem[] = firm.siteDrawings
    // Uploaded ones wait for his Received, as rows of Waiting on you.
    .filter((d) => d.projectId === projectId && d.status === "awaited" && d.state !== "uploaded")
    .map((d) => ({
      key: d.id,
      icon: "sheet" as const,
      sheet: d.sheet,
      title: d.title,
      who: d.byName.split(" ")[0],
      need: d.neededBy,
      line: d.daysLate > 0 ? undefined : d.dueWords,
      chip:
        d.daysLate > 0
          ? { words: `${dayWords(d.daysLate)} late`, tone: "late" as const }
          : { words: d.correcting ? "Being corrected" : "Awaited", tone: d.correcting ? ("late" as const) : ("waiting" as const) },
      daysLate: d.daysLate,
    }));
  const rank = (a: AwaitedItem) => (a.daysLate > 0 ? 0 : a.chip.tone === "locked" ? 2 : 1);
  return [...design, ...drawings].sort(
    (a, b) => rank(a) - rank(b) || b.daysLate - a.daysLate || (a.need ?? "").localeCompare(b.need ?? ""),
  );
}

/** Design items and drawings the site is waiting on, days late in red. */
export function AwaitedPanel({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const id = useId();
  const items = awaitedFor(firm, projectId);
  const late = items.filter((i) => i.daysLate > 0).length;
  return (
    <section className="glass p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Awaited" icon="sheet" count={items.length}>
        {late > 0 && <StatusChip tone="late">{late} late</StatusChip>}
      </PanelHead>
      {items.length === 0 ? (
        <p className="px-2 pb-2 text-15 text-ink-soft">All in</p>
      ) : (
        <ul className="grid gap-1">
          {items.map((a) => (
            <li key={a.key} className="glass-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon name={a.icon} className="size-4.5 shrink-0 text-laterite" />
                <span className="grid min-w-0 gap-0.5">
                  <span className="line-clamp-2 text-15 text-ink" title={a.sheet ? `${a.sheet} ${a.title}` : a.title}>
                    {a.sheet && <span className="font-semibold tabular-nums">{a.sheet} </span>}
                    {a.title}
                  </span>
                  <span className="text-13 text-ink-soft">
                    {a.who}
                    {a.line ? ` · ${a.line.charAt(0).toLowerCase()}${a.line.slice(1)}` : a.need && !a.sheet && ` · need ${formatShortDate(a.need)}`}
                  </span>
                </span>
              </span>
              <StatusChip tone={a.chip.tone}>{a.chip.words}</StatusChip>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
