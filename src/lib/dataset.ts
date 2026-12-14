/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */

// Which records the tab starts from, and the day it tells. "sample" is the six sample houses,
// their leads and records. Every sample record is written around one base day, SAMPLE_DAY
// (11 Nov 2026); a tab tells the sample on the real day in Bengaluru it starts on, so the seed
// (lib/seed.ts) moves every sample date by the days from the base day to that day (the tab's
// shift) and every screen tells the same story relative to today. "empty" is Poetry from
// scratch: no clients, projects or leads, only the staff who sign in and the firm's settings,
// on the real day in Bengaluru. The tab's state holds the dataset and its days
// (lib/demo-core.tsx); this module only keeps what the state last gave, so the clock
// (lib/clock.ts) and the seed can answer without importing the store.

export type Dataset = "sample" | "empty";

/** The base day every sample record is written around ("today" in the sample's own words). A tab moves them from it. */
export const SAMPLE_DAY = "2026-11-11";

/** The dataset a new tab starts on: NEXT_PUBLIC_SAMPLE_DATA "off" means empty, anything else the sample. */
export const DEFAULT_DATASET: Dataset = process.env.NEXT_PUBLIC_SAMPLE_DATA === "off" ? "empty" : "sample";

/** True for a value the state may hold as its dataset. */
export function isDataset(value: unknown): value is Dataset {
  return value === "sample" || value === "empty";
}

let active: { dataset: Dataset; day: string | null; shift: number } = { dataset: DEFAULT_DATASET, day: null, shift: 0 };

/** The dataset of the state the tab last read (the default before any). */
export function activeDataset(): Dataset {
  return active.dataset;
}

/** The day of the state the tab last read, or null before any (the clock then works it out). */
export function activeDay(): string | null {
  return active.day;
}

/** Whole days the sample's records are moved from SAMPLE_DAY for the state the tab last read (0 on empty data, and before any). */
export function activeShift(): number {
  return active.shift;
}

/** Called by the clock whenever the store reads or writes a state, and by the derivations for the state they are given. */
export function setActive(dataset: Dataset, day: string, shift = 0): void {
  const moved = dataset === "sample" ? shift : 0;
  if (active.dataset !== dataset || active.day !== day || active.shift !== moved) active = { dataset, day, shift: moved };
}
