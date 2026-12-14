/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { addDays } from "@/lib/format";
import { mondayOf as calendarMonday, type PlanStageState, type PlanTaskView, type PlanView } from "@/lib/workflow-plan";
import type { WorkflowClock } from "@/lib/workflow-template";
import type { Tone } from "@/lib/portal";
import { dateRangeWords, weeksSpanWords } from "@/lib/words";
import { day } from "./glass-ui";
import { today as clockToday } from "@/lib/clock";

// The plan, drawn and said the same way on the studio and business development screens:
// a task's dates ("16 Nov – 13 Dec", never week codes), whether a task falls in this week,
// and a strip that lays every stage on the workbook's week grid (pre-construction weeks 1 to
// 7, then construction weeks 1 to 50; pre-construction week 8 is construction week 1),
// labelled with dates.

const PRE_SLOTS = 7;
const SLOTS = PRE_SLOTS + 50;

/** Where a week sits on the strip, counted from pre-construction week 1. */
function slotOf(clock: WorkflowClock, week: number): number {
  return clock === "pre" ? Math.min(week, PRE_SLOTS + 1) - 1 : PRE_SLOTS + week - 1;
}

/**
 * How long a span of the plan's weeks is: "4 weeks", "1 week". Week codes such as "W16–19" are
 * retired (step 1, D5); where the plan has dates, say them with planDates instead.
 */
export function weeksLabel(_clock: WorkflowClock, from: number, to: number): string {
  return weeksSpanWords(from, to);
}

/** A task's or stage's planned dates: "16 Nov – 13 Dec". */
export function planDates(x: { plannedStart: string; plannedEnd: string }): string {
  return dateRangeWords(x.plannedStart, x.plannedEnd);
}

/** The week the plan is in, on a clock. */
function weekNow(plan: Pick<PlanView, "todayWeek" | "todayPreWeek">, clock: WorkflowClock): number {
  return clock === "pre" ? plan.todayPreWeek : plan.todayWeek;
}

/**
 * "Week of 7 Dec" (this calendar week's Monday, on the real calendar, whatever weekday the plan's
 * own weeks start on), or "Starts 16 Nov" before the plan's first week.
 */
export function weekNowLabel(plan: Pick<PlanView, "todayWeek" | "todayPreWeek" | "preStart">): string {
  if (plan.todayWeek < 1 && plan.todayPreWeek < 1) return `Starts ${day(plan.preStart)}`;
  return `Week of ${day(calendarMonday(clockToday()))}`;
}

/** The task's planned weeks include this week. */
export function inWeek(plan: Pick<PlanView, "todayWeek" | "todayPreWeek">, t: Pick<PlanTaskView, "clock" | "fromWeek" | "toWeek">): boolean {
  const w = weekNow(plan, t.clock);
  return w >= t.fromWeek && w <= t.toWeek;
}

/** Open work on the plan for now: in this week's window, or past its planned end. */
export function dueNow(plan: PlanView, t: PlanTaskView): boolean {
  if (t.state === "done" || t.state === "locked") return false;
  return t.late || inWeek(plan, t);
}

/** "3 days late". */
export function lateWords(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"} late`;
}

/** A plan task's state as one chip, for tasks with no client design item. */
export function planChip(plan: PlanView, t: PlanTaskView): { tone: Tone; words: string } {
  if (t.state === "done") return { tone: "done", words: t.doneOn ? `Done ${day(t.doneOn)}` : "Done" };
  if (t.state === "locked") return { tone: "locked", words: "Locked" };
  if (t.late) return { tone: "late", words: lateWords(t.daysLate) };
  if (t.state === "in-progress") return { tone: "progress", words: t.percent > 0 ? `${t.percent}%` : "Under way" };
  if (inWeek(plan, t)) return { tone: "waiting", words: "This week" };
  return { tone: "locked", words: "To do" };
}

export const STAGE_TONE: Record<PlanStageState, Tone> = {
  done: "done",
  current: "progress",
  held: "late",
  upcoming: "locked",
};

const BAR: Record<Tone, string> = {
  done: "bg-kota",
  progress: "bg-laterite",
  waiting: "bg-brass",
  late: "bg-brick",
  locked: "bg-ink/25",
};

export type StripRow = {
  id: string;
  label: string;
  clock: WorkflowClock;
  from: number;
  to: number;
  tone: Tone;
  start: string;
  end: string;
};

/**
 * The grid's marks, as dates: the plan's first week, then construction weeks 13, 26, 38 and 50
 * (spaced so a date fits between them on a phone).
 */
const AXIS: { clock: WorkflowClock; week: number; slot: number }[] = [
  { clock: "pre", week: 1, slot: 0 },
  ...[13, 26, 38, 50].map((week) => ({ clock: "construction" as const, week, slot: slotOf("construction", week) })),
];

/**
 * The Monday each mark falls on, read from the rows' own dates (a row's start is the start of
 * its first week), so the axis says dates rather than week codes: the calendar Monday of that
 * week, as the plan's weeks may start on another weekday. "" when no row gives a date.
 */
function axisDates(rows: StripRow[]): string[] {
  const mondayOf = (clock: WorkflowClock): string | null => {
    const r = rows.find((x) => x.clock === clock && x.start);
    return r ? addDays(r.start, -(r.from - 1) * 7) : null;
  };
  const pre = mondayOf("pre");
  const build = mondayOf("construction") ?? (pre ? addDays(pre, PRE_SLOTS * 7) : null);
  const preStart = pre ?? (build ? addDays(build, -PRE_SLOTS * 7) : null);
  return AXIS.map((a) => {
    const base = a.clock === "pre" ? preStart : build;
    return base ? day(calendarMonday(addDays(base, (a.week - 1) * 7))) : "";
  });
}

const pct = (slot: number) => `${(slot / SLOTS) * 100}%`;

/**
 * Every stage as a bar on the week grid, with a line at this week. On a phone the label
 * sits over its bar; from 640 px it stands to the left.
 */
export function PlanStrip({
  rows,
  today,
  label,
}: {
  rows: StripRow[];
  /** This week, when the plan has one. */
  today?: { clock: WorkflowClock; week: number };
  label: string;
}) {
  const todaySlot = today ? slotOf(today.clock, today.week) + 0.5 : null;
  const dates = axisDates(rows);
  const marker =
    todaySlot !== null && todaySlot >= 0 && todaySlot <= SLOTS ? (
      <span aria-hidden="true" className="absolute inset-y-[-3px] w-0.5 rounded-full bg-rosewood/70" style={{ left: pct(todaySlot) }} />
    ) : null;
  return (
    <figure className="grid gap-1" aria-label={label}>
      <ol className="grid gap-1.5 sm:gap-1">
        {rows.map((r) => {
          const from = slotOf(r.clock, r.from);
          const to = slotOf(r.clock, r.to) + 1;
          return (
            <li key={r.id} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
              <p className="flex min-w-0 items-baseline justify-between gap-2 text-13">
                <span className="truncate text-ink">{r.label}</span>
                <span className="figure shrink-0 text-ink-soft">{dateRangeWords(r.start, r.end)}</span>
              </p>
              <div className="relative h-3 rounded-full bg-ink/8" title={`${day(r.start)} – ${day(r.end)}`}>
                <span
                  className={`absolute inset-y-0 rounded-full ${BAR[r.tone]}`}
                  style={{ left: pct(from), width: `max(6px, ${((to - from) / SLOTS) * 100}%)` }}
                />
                {marker}
                <span className="sr-only">{`${day(r.start)} to ${day(r.end)}`}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <div aria-hidden="true" className="grid gap-x-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <span className="hidden sm:block" />
        <div className="relative h-5">
          {AXIS.map((a, i) => (
            <span
              key={a.slot}
              className={`figure absolute top-0.5 whitespace-nowrap text-13 text-ink-soft ${i === AXIS.length - 1 ? "-translate-x-full" : i === 0 ? "" : "-translate-x-1/2"}`}
              style={{ left: pct(i === AXIS.length - 1 ? a.slot + 1 : a.slot) }}
            >
              {dates[i]}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
