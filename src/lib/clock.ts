/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { activeDataset, activeDay, activeShift, DEFAULT_DATASET, isDataset, SAMPLE_DAY, setActive, type Dataset } from "./dataset";

// The only place the portal reads the clock. The day comes from the tab's state: the real date
// in Bengaluru, taken when the tab's state starts and kept in it, on both datasets. The kept day
// moves on by the real days that pass while the tab stays open (followRealDay), so a reminder
// due "two days after the invite" comes due. The sample's records are written around one base
// day (SAMPLE_DAY); a sample state also keeps the day it started on (`sampleFrom`), and the seed
// moves every sample date by the days between the two (the shift), so the sample tells its
// story relative to the day the tab started. Only the time of day is read afresh, so stamps
// read like the moment they were made.

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Kolkata",
});

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kolkata",
});

const DAY_MS = 86400000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** An exact ISO day or stamp the seed moves: "2026-11-11", "2026-11-11T19:42" or "2026-11-11T19:42:05". */
const ISO_STAMP = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;

/** True for an exact ISO day, "2026-11-11". */
function isDay(value: unknown): value is string {
  return typeof value === "string" && ISO_DAY.test(value);
}

/** Days since 1970-01-01 for an ISO day. Plain calendar arithmetic, no clock. */
function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** Whole days from one ISO day to another; negative when the second is earlier. */
function daysFrom(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** The real date in Bengaluru, "2026-12-12". For the store, when a tab's state starts. */
export function kolkataToday(): string {
  return dateFormat.format(new Date());
}

/** The day a new state on a dataset tells: the real day in Bengaluru, on both datasets. */
export function startingDay(dataset: Dataset): string {
  void dataset;
  return kolkataToday();
}

/** "2026-12-13": an ISO day moved by whole days (back, for a negative number). */
export function shiftDay(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * An exact ISO day or stamp ("2026-11-09", "2026-11-09T10:15", "2026-11-09T10:15:30") moved by
 * whole days, the time kept. Anything else (an id that holds a date, words, "") comes back as it is.
 */
export function shiftStamp(value: string, days: number): string {
  if (days === 0 || !ISO_STAMP.test(value)) return value;
  return `${shiftDay(value.slice(0, 10), days)}${value.slice(10)}`;
}

/** The Saturday on or before an ISO day (1970-01-03 was a Saturday). */
function saturdayOnOrBefore(day: string): string {
  const offset = (((dayNumber(day) - 2) % 7) + 7) % 7;
  return shiftDay(day, -offset);
}

/**
 * Whole days a state's sample records move from SAMPLE_DAY: to the day its sample started
 * (`sampleFrom`), else its own day, else today. 0 on empty data.
 */
export function sampleShiftOf(state: { dataset?: Dataset; day?: string; sampleFrom?: string }): number {
  const dataset = isDataset(state.dataset) ? state.dataset : DEFAULT_DATASET;
  if (dataset !== "sample") return 0;
  const from = isDay(state.sampleFrom) ? state.sampleFrom : isDay(state.day) ? state.day : today();
  return daysFrom(SAMPLE_DAY, from);
}

/**
 * Whole days the sample's weekly site uploads move for a shift: from the last Saturday before
 * SAMPLE_DAY (7 Nov 2026) to the last Saturday before the shifted day, always whole weeks. Every
 * upload stays on a Saturday, so the story holds: Iyer Residence posted the Saturday before
 * today, Bhat Residence missed it. On a Saturday the week's photos are due that day.
 */
export function saturdayShift(shift: number): number {
  const before = saturdayOnOrBefore(shiftDay(SAMPLE_DAY, -1));
  return daysFrom(before, saturdayOnOrBefore(shiftDay(SAMPLE_DAY, shift - 1)));
}

/** A day or stamp written for the sample's base day, moved by the tab's shift (as it is on empty data). For code that holds a sample date outside the seed. */
export function sampleDate(iso: string): string {
  return activeDataset() === "sample" ? shiftStamp(iso, activeShift()) : iso;
}

/**
 * A state with its day moved on by the real days gone since `realDay` (the real date in
 * Bengaluru when the day was last set), or the same state when none have gone. A state with no
 * `realDay` is returned as it is. The day only moves forward, and keeps any gap a state was
 * given ("2026-12-10" set on 11 Dec reads "2026-12-12" on 13 Dec). A sample state keeps its
 * `sampleFrom`, so its story moves on with the days.
 */
export function followRealDay<T extends { day: string; realDay?: string }>(state: T): T {
  if (!state.realDay) return state;
  const real = kolkataToday();
  const gone = Math.max(0, daysFrom(state.realDay, real));
  return gone > 0 ? { ...state, day: shiftDay(state.day, gone), realDay: real } : state;
}

/** The tab's day as an ISO date ("2026-12-12"). Date fields cap at it. */
export function today(): string {
  return activeDay() ?? startingDay(activeDataset());
}

/** "2026-12-12T19:42": the tab's day with the clock's time in Bengaluru. Call only in handlers and timers. */
export function stampNow(): string {
  return `${today()}T${timeFormat.format(new Date())}`;
}

/** "14:35": the time of day now in Bengaluru, on the 24-hour clock (for comparing, never for showing). */
export function clockTime(): string {
  return timeFormat.format(new Date());
}

/** "2:35 pm": the time of day now in Bengaluru. For the live clock; read it only after the page wakes. */
export function nowTime(): string {
  const [hour, minute] = timeFormat.format(new Date()).split(":").map(Number);
  const h = hour % 24;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(minute).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** A date field's value, kept no later than today (an empty or unreadable value is returned as it is). */
export function capToToday(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today() ? today() : date;
}

/**
 * Makes the clock and the seed tell a state's dataset, day and sample shift (the default
 * dataset and its starting day when the state names none). The store calls it on every read
 * and write, and each derivation for the state it is given.
 */
export function adoptState(state: { dataset?: Dataset; day?: string; sampleFrom?: string }): void {
  const dataset = isDataset(state.dataset) ? state.dataset : DEFAULT_DATASET;
  const day = isDay(state.day) ? state.day : (activeDataset() === dataset && activeDay()) || startingDay(dataset);
  const shift = dataset === "sample" ? daysFrom(SAMPLE_DAY, isDay(state.sampleFrom) ? state.sampleFrom : day) : 0;
  setActive(dataset, day, shift);
}

/**
 * The working week a day falls in: Monday to Saturday (`to`), the Sunday that ends it (`end`),
 * and the Monday before. Sums of a week's work run from `from` to `end`, so hours logged on a
 * Sunday count in the week it ends; a Sunday itself falls in the week before.
 */
export function weekOf(day: string): { from: string; to: string; end: string; previousFrom: string } {
  const [y, m, d] = day.split("-").map(Number);
  const at = Date.UTC(y, m - 1, d);
  const weekday = (new Date(at).getUTCDay() + 6) % 7; // Monday 0 ... Sunday 6
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const DAY = 86400000;
  const monday = at - weekday * DAY;
  return { from: iso(monday), to: iso(monday + 5 * DAY), end: iso(monday + 6 * DAY), previousFrom: iso(monday - 7 * DAY) };
}

/** The tab's working week ("2026-12-07" to "2026-12-12" on Saturday 12 Dec, ending Sunday 13 Dec). */
export function thisWeek(): { from: string; to: string; end: string; previousFrom: string } {
  return weekOf(today());
}
