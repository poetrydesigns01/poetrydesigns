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
import type { NotificationView } from "@/lib/inboxes";
import type { Tone } from "@/lib/portal";
import { PROJECT_HREF } from "@/lib/project-routes";
import type { ProjectSheet } from "@/lib/project-sheet";
import type { RoleStageRow } from "@/lib/role-screen";
import "@/components/site/site.css";
import "./role-project.css";

// The pieces the shared project screen and stage screen are built from (Poetry, 12 Dec): the
// house's progress, its ten stages as a list, notifications, the project
// sheet (PID) and what waits on the viewer. Every role reads the same pieces; none of them
// carries money, so they are safe for the site.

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

const TOPIC_ICON: Record<NotificationView["topic"], IconName> = {
  drawing: "sheet",
  change: "pencil",
  instruction: "send",
  material: "truck",
  photos: "camera",
  stage: "hammer",
  task: "calendar",
};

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

// ---- The ten stages ----

/** "Opens after stage 4"; "Open · Day 17 of 28"; "Complete · On time". */
function rowLine(row: RoleStageRow): string {
  if (row.state === "locked" || row.state === "design") return row.clockWords || row.words;
  return row.clockWords && row.clockWords !== row.words ? `${row.words} · ${row.clockWords}` : row.words;
}

function StageRow({ row }: { row: RoleStageRow }) {
  const held = holdLine(row);
  const live = row.state === "open" || row.state === "complete";
  const missing = row.state !== "complete" && row.drawings.state === "not-issued";
  return (
    <Link href={row.href} className="role-stage glass-row" data-state={row.state} data-held={held ? "true" : undefined}>
      <span className="role-num" data-state={row.state} data-held={held ? "true" : undefined} aria-hidden="true">
        {row.n}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="truncate text-15 font-semibold">
          <span className="sr-only">Stage {row.n}, </span>
          {row.work}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-13 text-ink-soft">
          <Icon name={row.icon} className="size-4" />
          <span className="truncate">{rowLine(row)}</span>
        </span>
        {live && <ProgressBar value={row.percent} tone={row.state === "complete" ? "done" : held || row.late ? "late" : "progress"} />}
        {held && <span className="late-text text-13 font-semibold">{held}</span>}
        {missing && (
          <span className="flex items-center gap-1.5 text-13 text-brick">
            <Icon name="sheet" className="size-4" />
            {row.drawings.words}
          </span>
        )}
      </span>
      <span className="figure text-17 text-ink" aria-hidden={row.state !== "open" ? true : undefined}>
        {row.state === "open" ? (
          <>
            {row.percent}
            <span className="text-13">%</span>
          </>
        ) : null}
      </span>
      <Icon name="next" className="size-5 text-ink-soft" />
    </Link>
  );
}

/** "Stages 1 to 3", "Stage 1". */
function spanWords(rows: RoleStageRow[]): string {
  const first = rows[0]?.n;
  const last = rows[rows.length - 1]?.n;
  return first === last ? `Stage ${first}` : `Stages ${first} to ${last}`;
}

/** A run of stages folded under one line ("Stages 1 to 3 done"); one tap opens them. */
function FoldedStages({ rows, words }: { rows: RoleStageRow[]; words: string }) {
  if (rows.length === 0) return null;
  return (
    <li>
      <details className="role-fold">
        <summary className="glass-row flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 text-15 font-semibold text-ink">
          <Icon name="chevron" className="role-fold-mark size-5 text-ink-soft" />
          <span className="min-w-0 flex-1">{words}</span>
        </summary>
        <ol className="grid gap-1 pt-1">
          {rows.map((row) => (
            <li key={row.n}>
              <StageRow row={row} />
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

/**
 * The ten stages, each opening its stage screen (audit F47): the stages done folded under one
 * line, the stage in hand and the one after it in full, the rest folded under "to come". A
 * house in design reads "In design" over its ten, folded.
 */
export function StageList({ rows, design }: { rows: RoleStageRow[]; design: boolean }) {
  const id = useId();
  const done = rows.filter((r) => r.state === "complete");
  const rest = rows.filter((r) => r.state !== "complete");
  // The stage in hand (open, else the first still to come) and the one after it stay in view.
  const inHand = rest.findIndex((r) => r.state === "open");
  const cut = design ? 0 : (inHand >= 0 ? inHand : 0) + 2;
  const shown = rest.slice(0, cut);
  const later = rest.slice(cut);
  return (
    // One card: the heading, then the stages under it (17 Dec), not a heading card on its own.
    <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Stages" icon="hammer" />
      {design && (
        <p className="role-line mx-1" data-tone="waiting" role="status">
          <Icon name="pencil" className="size-4.5" />
          In design · the stages open after the design
        </p>
      )}
      <ol className="grid gap-1">
        <FoldedStages rows={done} words={`${spanWords(done)} done`} />
        {shown.map((row) => (
          <li key={row.n}>
            <StageRow row={row} />
          </li>
        ))}
        <FoldedStages rows={later} words={`${spanWords(later)} to come`} />
      </ol>
    </section>
  );
}

// ---- Notifications ----

/** What happened on the house and what waits, newest first: one line each, opening where it is. */
export function Notifications({ items }: { items: NotificationView[] }) {
  const id = useId();
  return (
    <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Notifications" icon="bell" count={items.length > 0 ? items.length : undefined} />
      {items.length === 0 ? (
        <p className="px-2 pb-1 text-15 text-ink-soft">Nothing new</p>
      ) : (
        <ul className="grid gap-0.5">
          {items.map((n) => (
            <li key={n.id}>
              <Link href={n.href} className="flex min-h-12 items-start gap-2.5 rounded-xl px-2 py-2 hover:bg-white/50">
                <span className="role-dot" data-tone={n.tone}>
                  <Icon name={TOPIC_ICON[n.topic]} className="size-4" />
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="line-clamp-2 text-15 text-ink">{n.words}</span>
                  {n.detail && <span className="truncate text-13 text-ink-soft">{n.detail}</span>}
                </span>
                <span className="shrink-0 pt-0.5 text-13 text-ink-soft">{whenWords(n.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- The project sheet (PID) ----

/** The facts the site builds by: floor to floor, plinth, lintel and the walls, from the house's own spec. */
const PID_FACTS = ["s-floor-height", "s-plinth", "s-lintel", "s-outer-blocks", "s-inner-blocks"];

export function PidCard({ projectId, sheet }: { projectId: string; sheet: ProjectSheet }) {
  const id = useId();
  const facts = PID_FACTS.flatMap((f) => sheet.facts.filter((x) => x.id === f));
  return (
    <section className="glass grid content-start gap-2 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Project sheet" icon="ruler">
        <Link href={PROJECT_HREF.sheet(projectId)} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
          Specification sheet
        </Link>
      </PanelHead>
      {sheet.specName && (
        <p className="px-2 text-13 text-ink-soft">
          Specification · {sheet.specName}
          {sheet.specCode ? ` · ${sheet.specCode}` : ""}
        </p>
      )}
      {facts.length === 0 ? (
        <p className="px-2 pb-1 text-15 text-ink-soft">No specification yet</p>
      ) : (
        <dl className="grid gap-1.5 px-1 @md:grid-cols-2">
          {facts.map((f) => (
            <div key={f.id} className="glass-inner grid gap-0.5 px-3 py-2">
              <dt className="lettering text-ink-soft">{f.label}</dt>
              <dd className="text-15 font-semibold text-ink">
                {f.value}
                {f.changed && <span className="glass-chip chip-waiting ml-2 align-middle">Changed</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
