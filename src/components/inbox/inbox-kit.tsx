/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { WaitChip } from "@/components/shared/wait-chip";
import type { AttentionItem } from "@/lib/desk";
import type { Firm } from "@/lib/firm";
import type { PersonId, StaffRole } from "@/lib/firm-data";
import type { Tone } from "@/lib/portal";
import { placeItems, type TodayScope } from "@/lib/today-count";

// The pieces the site's and the architect's inboxes share (Poetry, 12 Dec): Tasks, Drawings,
// My requests and the Project Manager's delays. Short words with an icon beside them, one row a
// line, big rows to tap. Every place shows first what waits on the person (the rows the rail's
// badge counts, marked `data-waiting`), then what they only follow.

// ---- Icons ----

const PATHS = {
  alert: "M10 3.2 17.6 16.6H2.4z M10 8.2v3.8 M10 14.3v.01",
  arrow: "M4 10h12 M11 5l5 5-5 5",
  box: "M3 6.8 10 3.5l7 3.3v6.6L10 16.7l-7-3.3z M3 6.8l7 3.3 7-3.3 M10 10.1v6.6",
  chat: "M3.5 4.5h13v9H9.2L5.5 16.5v-3h-2z",
  check: "M4.5 10.5 8 14l7.5-8",
  clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M10 6.2V10l2.6 1.7",
  flag: "M5.2 17.2V3 M5.2 3.4h9.3l-2 3.2 2 3.2H5.2",
  hammer: "M9.7 3.9l6.4 6.4-2.8 2.8-6.4-6.4z M10 10l-6.5 6.5",
  lock: "M5.5 9h9v7.5h-9z M7.3 9V6.6a2.7 2.7 0 0 1 5.4 0V9",
  pause: "M7 4.5v11 M13 4.5v11",
  pencil: "M4 16l.9-3.6 8.6-8.6 2.7 2.7-8.6 8.6z M11.8 5.5l2.7 2.7",
  play: "M7.2 4.8v10.4L15.6 10z",
  plus: "M10 4.5v11 M4.5 10h11",
  send: "M3.5 10 16.5 3.8 13 16.5l-3.3-5.2z M9.7 11.3 16.5 3.8",
  sheet: "M5 2.8h6.8l3.2 3.2v11.2H5z M11.8 2.8V6H15 M7.6 10h4.8 M7.6 13h4.8",
  stop: "M7 3h6l4 4v6l-4 4H7l-4-4V7z M7 10h6",
  truck:
    "M2.5 5.5h9v8h-9z M11.5 8.5h3.4l2.6 2.8v2.2h-6 M5.5 15.8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M14.3 15.8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  upload: "M10 13V3.8 M6 7.6l4-3.8 4 3.8 M4 16.5h12",
  user: "M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 17a6 6 0 0 1 12 0",
} as const;

export type InboxIconName = keyof typeof PATHS;

/** A 20 px line icon in the text colour. Decorative: the words beside it carry the meaning. */
export function InboxIcon({ name, className = "size-5" }: { name: InboxIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The round behind a row's icon: its colour backs the words, never stands alone. */
const ROUND: Record<Tone, string> = {
  late: "bg-brick/15 text-brick",
  waiting: "bg-brass/20 text-brass-deep",
  progress: "bg-laterite/15 text-laterite",
  done: "bg-kota/15 text-kota",
  locked: "bg-ink/10 text-ink-soft",
};

export function IconRound({ name, tone = "progress" }: { name: InboxIconName; tone?: Tone }) {
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full ${ROUND[tone]}`}>
      <InboxIcon name={name} />
    </span>
  );
}

/** A chip with a word and an icon: a state, so colour is never the only sign. */
export function StateChip({ tone, icon, children }: { tone: Tone; icon: InboxIconName; children: ReactNode }) {
  return (
    <StatusChip tone={tone} className="gap-1">
      <InboxIcon name={icon} className="size-4" />
      {children}
    </StatusChip>
  );
}

// ---- Rows ----

/**
 * One line of an inbox: an icon, a few words, one quiet line under them, a chip, and where it
 * is answered. An action (Accept, Chase, Received) sits at the right of the row, and drops under
 * it on a narrow phone. `waiting` marks a row the rail's badge counts.
 */
export function InboxRow({
  id,
  href,
  icon,
  tone = "progress",
  what,
  sub,
  chip,
  action,
  waiting = false,
}: {
  id?: string;
  href: string;
  icon: InboxIconName;
  tone?: Tone;
  what: string;
  sub?: string;
  chip?: ReactNode;
  action?: ReactNode;
  waiting?: boolean;
}) {
  return (
    <li id={id} data-waiting={waiting ? "" : undefined} className="glass-row flex scroll-mt-24 flex-wrap items-center gap-x-2 gap-y-1 pr-2">
      <Link
        href={href}
        className="grid min-h-14 min-w-0 flex-[1_1_15rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl py-2 pl-2.5 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
      >
        <IconRound name={icon} tone={tone} />
        <span className="grid min-w-0 gap-0.5">
          <span className="line-clamp-2 text-15 font-semibold text-ink sm:line-clamp-1">{what}</span>
          {sub && <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">{sub}</span>}
        </span>
        {chip ? <span className="justify-self-end">{chip}</span> : <span />}
      </Link>
      {action && <span className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 pb-2 pl-[3.25rem] sm:pb-0 sm:pl-0">{action}</span>}
    </li>
  );
}

/** The icon a Today row reads as, from the start of its id. */
export function rowIcon(item: Pick<AttentionItem, "id" | "kind">): InboxIconName {
  const id = item.id;
  if (id.startsWith("drawing-receive:")) return "check";
  if (id.startsWith("drawing-query:") || id.startsWith("drawing-answer:") || id.startsWith("change-msg:") || id.startsWith("msg:")) return "chat";
  if (id.startsWith("drawing-flag:")) return "flag";
  if (id.startsWith("drawing:")) return "upload";
  if (id.startsWith("design:")) return "pencil";
  if (id.startsWith("hold:")) return "stop";
  if (id.startsWith("instruction:hold:")) return "play";
  if (id.startsWith("instruction:")) return "hammer";
  if (id.startsWith("mr:")) return "truck";
  if (id.startsWith("change:")) return "user";
  if (id.startsWith("req:")) return "user";
  if (id.startsWith("photos:")) return "upload";
  if (id.startsWith("stage")) return "hammer";
  if (id.startsWith("task:")) return item.kind === "review" ? "check" : "pencil";
  return "arrow";
}

/** A Today row's tone: urgent rows are red, rows that have waited are brass. */
export function rowTone(item: Pick<AttentionItem, "tier">): Tone {
  return item.tier === "urgent" ? "late" : item.tier === "waiting" ? "waiting" : "progress";
}

/** A Today row as an inbox line: its own words, its project and detail, how long it has waited. */
export function WaitingRow({ item, action, showProject = true }: { item: AttentionItem; action?: ReactNode; showProject?: boolean }) {
  const sub = [showProject && item.projectName !== item.what ? item.projectName : undefined, item.detail].filter(Boolean).join(" · ");
  return (
    <InboxRow
      href={item.href}
      icon={rowIcon(item)}
      tone={rowTone(item)}
      what={item.what}
      sub={sub}
      chip={<WaitChip waitedDays={item.waitedDays} tier={item.tier} />}
      action={action}
      waiting
    />
  );
}

// ---- Sections ----

/** A small filled count beside a heading. */
export function Count({ n }: { n: number }) {
  return <span className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-ink/10 px-2 text-13 font-semibold tabular-nums text-ink">{n}</span>;
}

/** A titled glass panel with a count, holding a list of rows. `limit` shows the first rows, then "Show all". */
export function InboxSection({
  id,
  title,
  icon,
  count,
  aside,
  empty,
  limit,
  rows,
  children,
}: {
  id?: string;
  title: string;
  icon?: InboxIconName;
  count?: number;
  aside?: ReactNode;
  /** Shown when there are no rows. */
  empty?: string;
  /** Show at most this many of `rows` until "Show all". */
  limit?: number;
  rows?: ReactNode[];
  children?: ReactNode;
}) {
  const headId = useId();
  const [all, setAll] = useState(false);
  const list = rows ?? [];
  const shown = limit && !all ? list.slice(0, limit) : list;
  return (
    <section id={id} aria-labelledby={headId} className="glass grid min-w-0 scroll-mt-24 gap-1 p-2 sm:p-3">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-1">
        <h2 id={headId} className="flex items-center gap-2 text-17 font-semibold text-ink">
          {icon && <InboxIcon name={icon} className="size-5 text-laterite" />}
          {title}
          {count !== undefined && <Count n={count} />}
        </h2>
        {aside}
      </header>
      {rows && (list.length === 0 ? <p className="px-2 pb-2 text-15 text-ink-soft">{empty ?? "Nothing here"}</p> : <ul className="grid gap-1">{shown}</ul>)}
      {rows && limit && list.length > limit && (
        <button type="button" className="btn btn-glass min-h-11 justify-self-start" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
      {children}
    </section>
  );
}

/** A few counts in one glass bar, each with its icon and word: the notification summary on top of a place. */
export function SummaryBar({ label, items, empty }: { label: string; items: { icon: InboxIconName; value: number; words: string; tone?: Tone; href?: string }[]; empty: string }) {
  const shown = items.filter((x) => x.value > 0);
  return (
    <section aria-label={label} className="glass flex flex-wrap items-center gap-2 p-2">
      {shown.length === 0 ? (
        <p className="flex min-h-11 items-center gap-2 px-2 text-15 text-ink-soft">
          <InboxIcon name="check" className="size-5 text-kota" />
          {empty}
        </p>
      ) : (
        shown.map((x) => {
          const body = (
            <>
              <IconRound name={x.icon} tone={x.tone ?? "progress"} />
              <span className="figure text-22 leading-none text-ink">{x.value}</span>
              <span className="text-15 text-ink">{x.words}</span>
            </>
          );
          return x.href ? (
            <Link key={x.words} href={x.href} className="glass-row flex min-h-14 items-center gap-2 py-1.5 pl-1.5 pr-4">
              {body}
            </Link>
          ) : (
            <span key={x.words} className="flex min-h-14 items-center gap-2 py-1.5 pl-1.5 pr-4">
              {body}
            </span>
          );
        })
      )}
    </section>
  );
}

// ---- Counting ----

/**
 * The rows a list place's badge counts, for the page itself: the same call as the rail
 * (components/register/staff-shell.tsx), so the badge and the page's "waiting" rows agree.
 */
export function placeRows(firm: Firm, role: StaffRole, person: PersonId, hrefs: string[], scope: TodayScope = "all"): AttentionItem[] {
  return placeItems(firm, role, person, scope, hrefs);
}
