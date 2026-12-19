/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { SiteRequestView } from "@/lib/firm";
import { formatShortDate } from "@/lib/format";
import { InboxIcon } from "./inbox-kit";

// A material request as the site follows it (Poetry, 19 Dec): five steps, Sent · PM approved ·
// Accepted · Ordered · Received, a tick on each one reached. The site's own words
// (RequestView.siteStep); procurement keeps its own steps (components/site/site-kit.tsx RequestSteps).

const STEPS = ["Sent", "PM approved", "Accepted", "Ordered", "Received"] as const;

/** The day each step was reached, where the record says it. */
function stepDates(r: SiteRequestView): (string | undefined)[] {
  const pos = r.pos.map((po) => po.at).sort();
  return [
    r.queued ? undefined : r.sentAt || r.at,
    r.approvedAt,
    r.seenAt ?? pos[0],
    // Ordered once everything is ordered: the order that completed it.
    r.siteStep >= 4 ? pos[pos.length - 1] : undefined,
    r.deliveredAt,
  ];
}

/**
 * The five steps. `compact` (in a list row): small rounds and the words under them. In full: the
 * date under each step reached.
 */
export function SiteRequestSteps({ r, compact = false }: { r: SiteRequestView; compact?: boolean }) {
  const dates = stepDates(r);
  const reached = r.siteStep;
  const round = compact ? "size-6" : "size-8";
  const line = compact ? "top-3" : "top-4";
  return (
    <ol className="grid grid-cols-5" aria-label={`${r.siteStatusWords}: step ${reached} of 5`}>
      {STEPS.map((label, i) => {
        const done = i < reached;
        const current = i === reached - 1;
        const at = dates[i];
        return (
          <li key={label} className="relative grid justify-items-center gap-1 text-center">
            {i > 0 && <span aria-hidden="true" className={`absolute ${line} right-1/2 -left-1/2 h-0.5 ${i < reached ? "bg-kota" : "bg-ink/15"}`} />}
            <span
              aria-hidden="true"
              className={`relative grid ${round} place-items-center rounded-full border-2 ${
                done ? "border-kota bg-kota text-paper" : "border-ink/20 bg-white/80 text-ink-soft"
              }`}
            >
              {done ? <InboxIcon name="check" className={compact ? "size-3.5" : "size-4.5"} /> : <span className="text-13 font-semibold tabular-nums">{i + 1}</span>}
            </span>
            <span className={`text-13 ${current ? "font-semibold text-ink" : done ? "text-ink" : "text-ink-soft"}`}>
              {label}
              <span className="sr-only">{done ? ", done" : ", to come"}</span>
            </span>
            {!compact && <span className="text-13 text-ink-soft">{done && at ? formatShortDate(at) : ""}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** The tone of a request's site status chip. */
export function siteStatusTone(r: Pick<SiteRequestView, "siteStatus">): "locked" | "waiting" | "progress" | "done" | "late" {
  if (r.siteStatus === "saved") return "locked";
  if (r.siteStatus === "received") return "done";
  if (r.siteStatus === "returned") return "late";
  if (r.siteStatus === "requested" || r.siteStatus === "with-pm" || r.siteStatus === "approved") return "waiting";
  return "progress";
}
