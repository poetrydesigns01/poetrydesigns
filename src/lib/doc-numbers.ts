/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */

// The year in a document number, from the day it is given out (the tab's day, lib/clock.ts), so
// numbers follow the real calendar: material requests, purchase orders, cost revisions and work
// orders carry the calendar year ("MR-2027-0001" from 1 January 2027), demand letters and
// architect-fee invoices the Indian financial year, April to March ("PD/DL/2027-28/0001" from 1
// April 2027). Each prefix counts on its own, so a new year starts again at 1. The sample's own
// numbers are ids and stay as written.

/** "MR-2026-": a calendar-year prefix for a document code on an ISO day. */
export function yearPrefix(code: string, day: string): string {
  return `${code}-${day.slice(0, 4)}-`;
}

/** "2026-27": the Indian financial year (April to March) an ISO day falls in. */
export function financialYear(day: string): string {
  const year = Number(day.slice(0, 4));
  const from = Number(day.slice(5, 7)) >= 4 ? year : year - 1;
  return `${from}-${String(from + 1).slice(2)}`;
}

/**
 * The next number under a prefix: one more than the highest of `numbers` that carry it, padded to
 * `width` ("MR-2026-0142"). Numbers under another prefix (last year's) do not count.
 */
export function nextUnder(prefix: string, numbers: string[], width: number): string {
  const top = numbers
    .filter((no) => no.startsWith(prefix))
    .reduce((max, no) => {
      const n = Number(no.slice(prefix.length));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 0);
  return `${prefix}${String(top + 1).padStart(width, "0")}`;
}

/**
 * Numbers for records made in this tab, in order, each under the prefix of its own day: the next
 * after the seed's and the ones before it under the same prefix ("CR-2026-019", then from 2027
 * "CR-2027-001"). `days` is each record's ISO day or stamp.
 */
export function numbersInOrder(code: string, days: string[], seeded: string[], width: number): string[] {
  const given = [...seeded];
  return days.map((day) => {
    const no = nextUnder(yearPrefix(code, day.slice(0, 10)), given, width);
    given.push(no);
    return no;
  });
}
