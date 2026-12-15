/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { formatDate, formatShortDate } from "@/lib/format";
import type { TimelineView, Tone } from "@/lib/portal";
import { WORKFLOW_TEMPLATE, WORKFLOW_TRACKS, type WorkflowClock, type WorkflowStage } from "@/lib/workflow-template";
import { dateRangeWords, instalmentName, stageName, weeksSpanWords, daysText } from "@/lib/words";

// A week-by-week chart: a label column, then one column per week (the design weeks, then the
// building weeks). A project's columns are headed by their dates ("16 Nov"), never by week
// codes; the template, which has no dates, by its week numbers. Each row is a stage drawn as a
// bar: the planned weeks as a pale outline, where it stands as a filled bar, and any days it
// runs past plan in brick. Each instalment has its own slim row just above the stage it opens, as on
// Poetry's schedule sheet: a brick bar from construction week 1 to its due week while that
// week is ahead, a plain hairline once reached ("free"), and a diamond in its due week
// toned by where the money stands. Today is a line. On a phone the chart scrolls sideways
// inside its panel, label column held, and opens on today.

/** "due": an instalment whose due week is ahead (red); "free": one reached, drawn plainly. */
type BarTone = "done" | "current" | "progress" | "waiting" | "late" | "locked" | "plan" | "track" | "due" | "free";

type GanttBar = { from: number; to: number; tone: BarTone };

type GanttRow = {
  id: string;
  /** Short words for the label column. */
  label: string;
  /** "Stage 4" in front of the label. */
  tag?: string;
  /** Planned weeks, drawn as an outline. */
  planned?: { from: number; to: number };
  bars: GanttBar[];
  /** At the right of the label: "+12 d". */
  aside?: ReactNode;
  strong?: boolean;
  /** An instalment's slim row. */
  slim?: boolean;
  /** The label where the column is narrow: "Instalment 5 10%". */
  short?: string;
  /** An instalment's due week: a diamond in that column. */
  pin?: { col: number; tone: Tone; title: string };
  /** For a screen reader: "Stage 4, under way, 16 Nov – 13 Dec". */
  sr: string;
};

type GanttColumn = { clock: WorkflowClock; week: number; label: string; current?: boolean };

const FILL: Record<BarTone, string> = {
  done: "bg-kota",
  current: "bg-rosewood",
  progress: "bg-laterite",
  waiting: "bg-brass",
  late: "bg-brick/25",
  locked: "bg-ink/20",
  plan: "bg-rosewood/70",
  track: "bg-ink/15",
  due: "bg-brick",
  free: "bg-ink/40",
};

/**
 * Extra days are hatched brick, so the only solid brick on a chart is an instalment due
 * ahead. The same pattern draws the key's swatch.
 */
const PATTERN: Partial<Record<BarTone, CSSProperties>> = {
  late: { backgroundImage: "repeating-linear-gradient(135deg, var(--color-brick) 0 2px, transparent 2px 4px)" },
};

/** Bar heights: an instalment's bar is half a stage bar, a reached one a hairline. */
const HEIGHT: Partial<Record<BarTone, string>> = { due: "h-1", free: "h-0.5" };

const DIAMOND: Record<Tone, string> = {
  done: "bg-kota",
  progress: "bg-laterite",
  waiting: "bg-brass",
  late: "bg-brick",
  locked: "bg-white ring-[1.5px] ring-ink/35",
};

/** The template's week columns: design weeks 1 to 7, then building weeks 1 to the last stage week ("Week 5"; a template has no dates). */
function templateColumns(): GanttColumn[] {
  const cols: GanttColumn[] = [];
  for (let w = 1; w < WORKFLOW_TEMPLATE.overlap.pre; w++) cols.push({ clock: "pre", week: w, label: `Design week ${w}` });
  const last = Math.max(...WORKFLOW_TEMPLATE.stages.filter((s) => s.clock === "construction").map((s) => s.to));
  for (let w = 1; w <= last; w++) cols.push({ clock: "construction", week: w, label: `Week ${w}` });
  return cols;
}

/** The column of a week on a clock; pre-construction week 8 is construction week 1. */
function colOfWeek(cols: GanttColumn[], clock: WorkflowClock, week: number): number {
  const i = cols.findIndex((c) => c.clock === clock && c.week === week);
  if (i >= 0) return i;
  if (clock === "pre") return cols.findIndex((c) => c.clock === "construction" && c.week === week - WORKFLOW_TEMPLATE.overlap.pre + 1);
  return cols.length - 1;
}

/**
 * How long a template stage runs, without week codes: "4 weeks", "1 week" (step 1, D5). A
 * template has no dates; on a project, say its dates (dateRangeWords). The clock is kept in
 * the signature for the callers that pass it.
 */
export function weeksWords(_clock: WorkflowClock, from: number, to: number): string {
  return weeksSpanWords(from, to);
}

/** The row label of a stage: a building stage carries its name as a tag, "Stage 4". */
export function stageLabel(s: Pick<WorkflowStage, "milestone" | "short">): { tag?: string; label: string } {
  return s.milestone !== null ? { tag: stageName(s.milestone), label: s.short } : { label: s.short };
}

/** The stage an instalment opens: its row sits just above that stage's. */
function opensStage(n: number, unlocks: number | null): string {
  return n === 0 ? "sign-up" : `m${unlocks ?? n}`;
}

/** An instalment's slim row: red from construction week 1 to its due week until reached. */
function instalmentRow(
  cols: GanttColumn[],
  i: { n: number; label: string; percent: number; clock: WorkflowClock },
  due: number,
  ahead: boolean,
  pin: { tone: Tone; title: string },
  words: string,
): GanttRow {
  const start = colOfWeek(cols, "construction", 1);
  return {
    id: `instalment-${i.n}`,
    label: `${instalmentName(i.n)} · ${i.percent}%`,
    // The percent stays on a phone too, so the row never reads as the stage row beside it.
    short: `${instalmentName(i.n)} ${i.percent}%`,
    slim: true,
    bars: i.clock === "construction" ? [{ from: start, to: Math.max(start, due), tone: ahead ? "due" : "free" }] : [],
    pin: { col: due, ...pin },
    sr: words,
  };
}

/**
 * The template itself: every stage on its planned weeks, each instalment on its own row.
 * With no today, the instalments read as on the sheet for a project about to start: each
 * one red from construction week 1 to its due week, except instalment 1 (due in week 1),
 * which is free, and the sign-up advance, already in before construction.
 */
export function templateGantt(): { cols: GanttColumn[]; rows: GanttRow[] } {
  const cols = templateColumns();
  const rows: GanttRow[] = [];
  for (const s of WORKFLOW_TEMPLATE.stages) {
    for (const i of WORKFLOW_TEMPLATE.instalments.filter((x) => opensStage(x.n, x.unlocks) === s.id)) {
      const due = colOfWeek(cols, i.clock, i.week);
      const ahead = i.clock === "construction" && i.week > 1;
      const week = i.clock === "pre" ? `design week ${i.week}` : `building week ${i.week}`;
      rows.push(
        instalmentRow(
          cols,
          i,
          due,
          ahead,
          { tone: "locked", title: `${instalmentName(i.n)} · ${i.percent}% · due ${week}` },
          `${instalmentName(i.n)}, ${i.percent}%, due ${week}${ahead ? ", red until the project reaches that week" : ""}`,
        ),
      );
    }
    rows.push({
      id: s.id,
      ...stageLabel(s),
      bars: [
        {
          from: colOfWeek(cols, s.clock, s.from),
          to: colOfWeek(cols, s.clock, s.to),
          // Construction stages in the plain plan tone, so brick is the only red on the template.
          tone: s.phase === "close-out" ? "done" : "plan",
        },
      ],
      sr: `${s.name}${s.milestone !== null ? `, ${s.short}` : ""}, ${weeksWords(s.clock, s.from, s.to)}`,
    });
  }
  for (const t of WORKFLOW_TRACKS)
    rows.push({
      id: t.id,
      label: t.name,
      bars: [{ from: colOfWeek(cols, t.clock, t.from), to: colOfWeek(cols, t.clock, t.to), tone: "track" }],
      sr: `${t.name}, ${weeksWords(t.clock, t.from, t.to)}`,
    });
  return { cols, rows };
}

const STATE_TONE = { done: "done", current: "current", held: "waiting", upcoming: "locked" } as const;
const STATE_WORDS = { done: "done", current: "under way", held: "held for payment", upcoming: "to come" } as const;

/** Money in is kota, money asked for brass (brick when overdue), locked muted. */
function instalmentTone(i: TimelineView["instalments"][number]): Tone {
  if (i.state === "paid") return "done";
  if (i.tone === "late") return "late";
  if (i.state === "due" || i.state === "client-paid" || i.state === "work-done") return "waiting";
  if (i.state === "locked") return "locked";
  return "progress";
}

/** A project's timeline as rows: planned outline, where it stands, extra days in brick. */
export function projectGantt(t: TimelineView): { cols: GanttColumn[]; rows: GanttRow[]; today: number } {
  const cols: GanttColumn[] = t.weeks.map((w) => ({ clock: w.clock, week: w.week, label: w.label, current: w.current }));
  // The column a date falls in, read off the plan's own weeks.
  const colOfDate = (date: string): number => {
    if (date < t.weeks[0].start) return 0;
    const i = t.weeks.findIndex((w) => w.start <= date && date <= w.end);
    return i >= 0 ? i : t.weeks.length - 1;
  };
  // A run of weeks on a clock as its dates: "16 Nov – 13 Dec".
  const datesOf = (clock: WorkflowClock, from: number, to: number): string => {
    const a = t.weeks[Math.max(0, colOfWeek(cols, clock, from))];
    const b = t.weeks[Math.max(0, colOfWeek(cols, clock, to))];
    return a && b ? dateRangeWords(a.start, b.end) : "";
  };
  const rows: GanttRow[] = [];
  for (const s of t.stages) {
    for (const i of t.instalments.filter((x) => opensStage(x.n, x.unlocks) === s.id)) {
      // One rule on every chart: red until its due week is reached, never for the sign-up
      // advance or instalment 1 (due in construction week 1), which the sheet draws free.
      const ahead = !i.reached && i.clock === "construction" && i.week > 1;
      // The expected due week (moved by approved client changes): label, bar and pin agree.
      const w = i.expectedWeek;
      rows.push(
        instalmentRow(
          cols,
          i,
          colOfWeek(cols, i.clock, w),
          ahead,
          {
            // A due week still ahead keeps a hollow pin, clear against its brick bar.
            tone: ahead ? "locked" : instalmentTone(i),
            title: `${instalmentName(i.n)} · ${i.dueDate ? `by ${formatShortDate(i.dueDate)}` : `week of ${formatShortDate(i.dueStart)}`} · ${ahead ? "not reached yet" : i.status}`,
          },
          `${instalmentName(i.n)}, ${i.percent}%, due ${i.dueDate ? `by ${formatDate(i.dueDate)}` : formatDate(i.expectedDate)}, ${ahead ? "not reached yet" : i.status}`,
        ),
      );
    }
    rows.push(stageRow(s));
  }
  function stageRow(s: TimelineView["stages"][number]): GanttRow {
    const pFrom = colOfWeek(cols, s.clock, s.fromWeek);
    const pTo = colOfWeek(cols, s.clock, s.toWeek);
    const eFrom = colOfDate(s.expectedStart);
    const eTo = Math.max(eFrom, colOfDate(s.expectedEnd));
    const bars: GanttBar[] = [];
    const tone = STATE_TONE[s.state];
    // A finished stage is one bar, however long it took; an open one shows its overrun in brick.
    if (s.state === "done" || eTo <= pTo) bars.push({ from: eFrom, to: eTo, tone });
    else {
      if (eFrom <= pTo) bars.push({ from: eFrom, to: pTo, tone });
      bars.push({ from: Math.max(eFrom, pTo + 1), to: eTo, tone: "late" });
    }
    const words = s.locked && s.state === "upcoming" ? "locked" : STATE_WORDS[s.state];
    return {
      id: s.id,
      ...stageLabel(s),
      planned: { from: pFrom, to: pTo },
      bars,
      strong: s.state === "current" || s.state === "held",
      aside: s.extraDays > 0 ? <span className="late-text text-13 whitespace-nowrap">+{daysText(s.extraDays)}</span> : undefined,
      sr: `${s.name}${s.milestone !== null ? `, ${s.short}` : ""}, ${words}, ${dateRangeWords(s.plannedStart, s.plannedEnd)}${s.extraDays > 0 ? `, ${s.extraDays} extra days` : ""}`,
    };
  }
  for (const tr of WORKFLOW_TRACKS)
    rows.push({
      id: tr.id,
      label: tr.name,
      bars: [{ from: colOfWeek(cols, tr.clock, tr.from), to: colOfWeek(cols, tr.clock, tr.to), tone: "track" }],
      sr: `${tr.name}, ${datesOf(tr.clock, tr.from, tr.to)}`,
    });
  return { cols, rows, today: cols.findIndex((c) => c.current) };
}

/** Header spans: "Design" over the design weeks, then the building weeks' labels every five weeks ("16 Nov", or "Week 5" on the template). */
function headerSpans(cols: GanttColumn[]): { from: number; to: number; label: string }[] {
  const starts: { at: number; label: string }[] = [];
  cols.forEach((c, i) => {
    if (c.clock === "pre" && c.week === 1) starts.push({ at: i, label: "Design" });
    else if (c.clock === "construction" && (c.week === 1 || c.week % 5 === 0)) starts.push({ at: i, label: c.label });
  });
  const spans = starts.map((s, k) => ({ from: s.at, to: (starts[k + 1]?.at ?? cols.length) - 1, label: s.label }));
  // A last span too narrow for its label joins the one before it.
  const last = spans[spans.length - 1];
  if (spans.length > 1 && last.to - last.from < 2) {
    spans.pop();
    spans[spans.length - 1].to = last.to;
  }
  return spans;
}

export function Gantt({
  caption,
  cols,
  rows,
  today = -1,
}: {
  caption: string;
  cols: GanttColumn[];
  rows: GanttRow[];
  today?: number;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const todayLine = useRef<HTMLSpanElement>(null);
  // Open on today: a phone shows a few weeks at a time. The chart can mount before the page
  // is shown, so it waits until it has a width.
  useEffect(() => {
    const box = scroller.current;
    const line = todayLine.current;
    if (!box || !line) return;
    const center = () => {
      if (box.clientWidth === 0) return false;
      if (box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, line.offsetLeft - box.clientWidth / 2);
      return true;
    };
    if (center()) return;
    const watch = new ResizeObserver(() => {
      if (center()) watch.disconnect();
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [today]);

  const n = cols.length;
  const spans = headerSpans(cols);
  const lastRow = rows.length + 2;
  const heights = rows.map((r) => (r.slim ? "1.25rem" : "2.25rem")).join(" ");
  const col = (i: number) => i + 2;

  return (
    <div ref={scroller} className="overflow-x-auto overscroll-x-contain [scrollbar-width:thin]" role="group" aria-label={caption}>
      <div
        className="relative grid [--gantt-label:8rem] sm:[--gantt-label:12rem] lg:[--gantt-label:16rem]"
        style={{
          gridTemplateColumns: `var(--gantt-label) repeat(${n}, minmax(0.75rem, 1fr))`,
          gridTemplateRows: `1.75rem ${heights}`,
          minWidth: `calc(var(--gantt-label) + ${n * 0.75}rem)`,
        }}
      >
        {/* Week guides at each header label. */}
        {spans.map((s) => (
          <span
            key={`g-${s.from}`}
            aria-hidden="true"
            className="pointer-events-none w-px justify-self-start bg-ink/10"
            style={{ gridColumn: col(s.from), gridRow: `1 / ${lastRow}` }}
          />
        ))}

        {/* Header */}
        <span className="sticky left-0 z-20 shadow-[-4px_0_0_0_var(--color-sand-2)] bg-sand-2" style={{ gridColumn: 1, gridRow: 1 }} aria-hidden="true" />
        {spans.map((s) => (
          <span
            key={`h-${s.from}`}
            aria-hidden="true"
            className="lettering self-center truncate pl-1 text-ink-soft"
            style={{ gridColumn: `${col(s.from)} / ${col(s.to) + 1}`, gridRow: 1 }}
          >
            {s.label}
          </span>
        ))}

        {/* Today */}
        {today >= 0 && (
          <span
            ref={todayLine}
            aria-hidden="true"
            className="pointer-events-none z-10 w-0.5 justify-self-center rounded-full bg-laterite"
            style={{ gridColumn: col(today), gridRow: `1 / ${lastRow}` }}
          />
        )}

        {/* Stages */}
        <ul className="contents">
          {rows.map((r, k) => {
            const row = k + 2;
            return (
              <li key={r.id} className="contents">
                <span
                  className={`sticky left-0 z-20 shadow-[-4px_0_0_0_var(--color-sand-2)] flex min-w-0 items-center gap-1.5 bg-sand-2 pr-2 pl-1 ${
                    r.slim ? "" : "border-t border-ink/10"
                  }`}
                  style={{ gridColumn: 1, gridRow: row }}
                  title={r.label}
                >
                  {r.tag && <span className="figure shrink-0 text-13 font-semibold text-ink">{r.tag}</span>}
                  {r.short ? (
                    <span aria-hidden="true" className="min-w-0 flex-1 truncate text-13 text-ink-soft">
                      <span className="sm:hidden">{r.short}</span>
                      <span className="max-sm:hidden">{r.label}</span>
                    </span>
                  ) : (
                    <span className={`min-w-0 flex-1 truncate text-13 ${r.strong ? "font-semibold text-ink" : "text-ink-soft"}`}>
                      {r.label}
                    </span>
                  )}
                  {r.aside}
                  <span className="sr-only">{r.sr}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`${r.slim ? "" : "border-t border-ink/10"} ${r.strong ? "bg-white/40" : ""}`}
                  style={{ gridColumn: `2 / ${n + 2}`, gridRow: row }}
                />
                {r.planned && (
                  <span
                    aria-hidden="true"
                    className="h-4 self-center rounded-full border border-ink/25 bg-white/50"
                    style={{ gridColumn: `${col(r.planned.from)} / ${col(r.planned.to) + 1}`, gridRow: row }}
                  />
                )}
                {r.bars.map((b, j) => (
                  <span
                    key={j}
                    aria-hidden="true"
                    className={`mx-0.5 self-center rounded-full ${HEIGHT[b.tone] ?? "h-2"} ${FILL[b.tone]}`}
                    style={{ gridColumn: `${col(b.from)} / ${col(b.to) + 1}`, gridRow: row, ...PATTERN[b.tone] }}
                  />
                ))}
                {r.pin && (
                  <span
                    aria-hidden="true"
                    title={r.pin.title}
                    className={`z-10 size-2 rotate-45 self-center justify-self-center rounded-xs ${DIAMOND[r.pin.tone]}`}
                    style={{ gridColumn: col(r.pin.col), gridRow: row }}
                  />
                )}
              </li>
            );
          })}
        </ul>

      </div>
    </div>
  );
}

/** The key under a chart: a dot and a word each. */
export function GanttKey({ items }: { items: { tone: BarTone; words: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1" aria-label="Key">
      {items.map((i) => (
        <li key={i.words} className="inline-flex items-center gap-1.5 text-13 text-ink-soft">
          <span
            aria-hidden="true"
            className={`relative block w-4 rounded-full ${HEIGHT[i.tone] ?? "h-2"} ${FILL[i.tone]}`}
            style={PATTERN[i.tone]}
          >
            {/* An instalment's swatch ends in its due-week diamond, as on the chart. */}
            {(i.tone === "due" || i.tone === "free") && (
              <span className="absolute top-1/2 -right-0.5 size-1.5 -translate-y-1/2 rotate-45 rounded-xs bg-white ring-[1.5px] ring-ink/35" />
            )}
          </span>
          {i.words}
        </li>
      ))}
    </ul>
  );
}
