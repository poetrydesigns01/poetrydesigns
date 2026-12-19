/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { StatusChip } from "@/components/register/status-chip";
import { ageWords, daysSince, type RequestView } from "@/lib/firm";
import { datePart, daysBetween } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { REQUEST_STATUS_WORDS } from "@/lib/words";

// A request's status as a chip, in the one set of words every screen uses (step 1, D5): New,
// Seen, PO sent, Delivered, and PO in part only where a PO covers part of it.

const TONE: Record<RequestView["status"], Tone> = {
  "With PM": "locked",
  "Sent back": "late",
  New: "waiting",
  Seen: "progress",
  "PO in part": "progress",
  "PO uploaded": "done",
  Delivered: "done",
};

const WORDS = Object.fromEntries(
  (Object.keys(TONE) as RequestView["status"][]).map((status) => [status, { words: REQUEST_STATUS_WORDS[status], tone: TONE[status] }]),
) as Record<RequestView["status"], { words: string; tone: Tone }>;

/** Late for the site: the date it is needed has come and it is not yet ordered in full. */
function lateForSite(r: RequestView): boolean {
  return r.late && r.status !== "Delivered" && r.status !== "PO uploaded";
}

/**
 * The status chip. Where a waiting chip stands beside it, pass `late: false`: the waiting
 * chip then says "late", and the row keeps one chip per fact instead of two stacked.
 */
export function requestChip(r: RequestView, { late = true }: { late?: boolean } = {}) {
  const { words, tone } = WORDS[r.status];
  if (!late) return <StatusChip tone={tone}>{words}</StatusChip>;
  return (
    <span className="flex flex-wrap justify-end gap-1.5 md:justify-start">
      <StatusChip tone={tone}>{words}</StatusChip>
      {lateForSite(r) && <StatusChip tone="late">Late</StatusChip>}
    </span>
  );
}

/** How long a request has waited, as a chip: kota under 2 days, brass from 2, brick from 4
 *  or once it is late for the site, when it says so. */
export function WaitingChip({ r }: { r: RequestView }) {
  const late = lateForSite(r);
  // With no PO yet it has waited since it reached procurement, as Today and the site count it.
  const days = r.pos.length === 0 && !r.queued ? daysSince(r.sentAt || r.at) : r.days;
  const tone = late || days >= 4 ? "chip-late" : days >= 2 ? "chip-waiting" : "chip-done";
  return (
    <span className={`glass-chip whitespace-nowrap tabular-nums ${tone}`}>
      {ageWords(days)}
      {late ? " · late" : ""}
    </span>
  );
}

/** Days from the request reaching procurement to its first PO, or null without one. */
export function responseDays(r: RequestView): number | null {
  const first = [...r.pos].sort((a, b) => a.at.localeCompare(b.at))[0];
  if (!first) return null;
  return Math.max(0, daysBetween(datePart(r.sentAt || r.at), datePart(first.at)));
}
