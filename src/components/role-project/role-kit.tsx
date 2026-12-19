/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useSyncExternalStore, type ReactNode } from "react";
import { Icon, PanelHead, ProgressBar, type IconName } from "@/components/site/site-kit";
import type { InstructionKind } from "@/lib/change-data";
import { today } from "@/lib/clock";
import type { AttentionItem, WaitTier } from "@/lib/desk";
import { addDays, datePart, dayCount, formatShortDate, formatTime } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import type { RoleStageRow } from "@/lib/role-screen";
import "@/components/site/site.css";
import "./role-project.css";

// The pieces the shared project screen and stage screen are built from (Poetry, 12 Dec): the
// house's progress and what waits on the viewer. On 19 Dec the notifications moved to Today
// (components/inbox/notifications.tsx), the project sheet to the header's spec line, and the
// stages list to project-stages.tsx, one for every role. None of these carries money, so they
// are safe for the site.

// ---- Small words ----

/** "5:15 pm" today, "Yesterday", else "9 Dec". */
export function whenWords(at: string): string {
  const day = datePart(at);
  const now = today();
  if (day === now) return formatTime(at) || "Today";
  if (day === addDays(now, -1)) return "Yesterday";
  return formatShortDate(day);
}

/** "Suresh" from "Suresh Gowda". */
export function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

/**
 * A held stage in red, short: "On hold · 3 days" while the client holds it, else the stage's own
 * hold words ("On hold · waiting for the revised drawing", "On hold · stop order", "Paused"). The
 * client's days count only while the client is the one holding it.
 */
export function holdLine(row: Pick<RoleStageRow, "onHold" | "paused" | "holdDays" | "holdBy" | "holdWords">): string {
  if (row.onHold) return row.holdBy === "customer" && row.holdDays > 0 ? `On hold · ${dayCount(row.holdDays)}` : row.holdWords || "On hold";
  if (row.paused) return row.holdWords || "Paused";
  return "";
}

const TIER_TONE: Record<WaitTier, Tone> = { urgent: "late", waiting: "waiting", normal: "progress" };


/** The icon for an instruction's kind. */
export const INSTRUCTION_ICON: Record<InstructionKind, IconName> = {
  do: "send",
  stop: "alert",
  pause: "pause",
  hold: "pause",
  material: "box",
  change: "pencil",
  question: "user",
};

// ---- The address's #part, for the row it opens ----

function onHash(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

/** The part of the page the address names ("drawing-dr-iyer-p201"), without the "#"; "" on the server. */
export function useLocationHash(): string {
  return useSyncExternalStore(
    onHash,
    () => window.location.hash.slice(1),
    () => "",
  );
}

// ---- The house's progress ----

/** The whole house at the top: its figure, where the work stands, and a red line for a customer delay. */
export function ProgressHead({
  percent,
  words,
  sub,
  delay,
  children,
}: {
  percent: number;
  /** "Stage 4 of 10 · First floor block work", "In design". */
  words: string;
  /** "Stage 4: 55%", "Design: 17%". */
  sub?: string;
  /** "Customer delay · 3 days", or "" with none. */
  delay?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="glass-strong grid gap-3 p-4 sm:p-5" aria-labelledby={id}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <p className="figure text-32 leading-none text-ink">
          {percent}
          <span className="text-17">%</span>
          <span className="text-15 font-normal text-ink-soft"> complete</span>
        </p>
        <div className="grid min-w-0 gap-0.5 text-right max-sm:text-left">
          <h2 id={id} className="text-17 font-semibold leading-snug text-ink">
            {words}
          </h2>
          {sub && <p className="text-13 text-ink-soft">{sub}</p>}
        </div>
      </div>
      <ProgressBar value={percent} tone="done" label={`The whole house, ${percent}% complete`} />
      {delay && (
        <p className="role-line" data-tone="late" role="status">
          <Icon name="pause" className="size-4.5" />
          {delay}
        </p>
      )}
      {children}
    </section>
  );
}

// ---- What waits on the viewer here ----

/** The top rows of the viewer's Today for this house, one tap each to where the work is. */
export function WaitingRows({
  items,
  total,
  allHref,
  children,
  inset = false,
}: {
  items: AttentionItem[];
  /** Every row for the house; the list shows the first few. */
  total: number;
  /** The viewer's Today. */
  allHref: string;
  /** A button under the rows (the architect's "Send instruction to site"). */
  children?: ReactNode;
  /** Set inside another card (the project's head card), on the inner glass. */
  inset?: boolean;
}) {
  const id = useId();
  return (
    <section className={`${inset ? "glass-inner p-2" : "glass p-2 sm:p-3"} @container grid content-start gap-1`} aria-labelledby={id}>
      <PanelHead id={id} title="Waiting on you here" icon="clock" count={total > 0 ? total : undefined}>
        {total > items.length && (
          <Link href={allHref} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
            All {total}
          </Link>
        )}
      </PanelHead>
      {items.length === 0 ? (
        <p className="px-2 pb-1 text-15 text-ink-soft">Nothing waiting on you here</p>
      ) : (
        <ul className="grid gap-0.5">
          {items.map((item) => (
            <li key={item.id}>
              {/* In a narrow block (beside the name, a phone) the action chip goes under the words,
                  so the title and the instruction under it keep the row's width, two lines each. */}
              <Link
                href={item.href}
                className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2 hover:bg-white/50 @sm:grid-cols-[auto_minmax(0,1fr)_auto]"
              >
                <span className="role-dot" data-tone={TIER_TONE[item.tier]}>
                  <Icon name={item.tier === "urgent" ? "alert" : "clock"} className="size-4" />
                  <span className="sr-only">{item.tier === "urgent" ? "Urgent" : item.tier === "waiting" ? "Waiting" : ""}</span>
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="line-clamp-2 text-15 font-semibold text-ink">{item.what}</span>
                  {item.detail && <span className="line-clamp-2 text-13 text-ink-soft">{item.detail}</span>}
                </span>
                {item.action && <span className="glass-chip col-start-2 justify-self-start @sm:col-start-auto @sm:justify-self-end">{item.action}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {children && <div className="flex flex-wrap gap-2 px-1 pt-1">{children}</div>}
    </section>
  );
}
