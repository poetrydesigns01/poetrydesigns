/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { scoreHref, useShowsScores } from "@/components/score/score-kit";
import { WaitChip } from "@/components/shared/wait-chip";
import type { AttentionItem } from "@/lib/desk";
import { DRAWING_HREF, dayWords } from "@/lib/drawing-schedule";
import type { DrawingWaitRow } from "@/lib/drawings";
import { useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import type { HeadColumns } from "@/lib/today-count";
import { LIST_WORDS, urgentWords } from "@/lib/words";
import { day, Empty, IconArrow, Panel } from "./glass-ui";

// The Head Architect's Today, in three parts (2 Dec board): what waits on him in three columns
// (client requests, engineer requests, team tasks), a split of his own Today rows so the
// columns add up to the headline; the drawings each live project is missing or late with; and
// the team, each architect green or flagged with the reason, with the team's late drawings and
// the engineers' unreceived revisions under it, watched but not counted as his.

function first(name: string): string {
  return name.split(" ")[0] ?? name;
}

/** One waiting row: a few words, one line under them, a chip, and where it is answered. */
function WaitRow({ href, what, sub, chip }: { href: string; what: string; sub: string; chip?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="glass-row grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2">
        <span className="min-w-0">
          <span className="block truncate text-15 font-semibold text-ink">{what}</span>
          {sub && <span className="block truncate text-13 text-ink-soft">{sub}</span>}
        </span>
        {chip}
      </Link>
    </li>
  );
}

/** A row of the person's own Today, named by project (codes are for business development). */
function attentionRow(item: AttentionItem) {
  return (
    <WaitRow
      key={item.id}
      href={item.href}
      what={item.what}
      sub={[item.projectName, item.detail].filter(Boolean).join(" · ")}
      chip={<WaitChip waitedDays={item.waitedDays} tier={item.tier} />}
    />
  );
}

function drawingChip(r: DrawingWaitRow): ReactNode {
  if (r.kind === "due") return <StatusChip tone="waiting">{r.drawing.dueWords || `Due ${day(r.due)}`}</StatusChip>;
  if (r.kind === "overdue") return <StatusChip tone="late">{`${dayWords(r.drawing.daysLate)} late`}</StatusChip>;
  return <StatusChip tone={r.tone}>{r.days === 0 ? "Today" : dayWords(r.days)}</StatusChip>;
}

function drawingRow(r: DrawingWaitRow) {
  return (
    <WaitRow
      key={r.id}
      href={r.href}
      what={r.what}
      sub={[first(r.whoName), r.projectName, r.kind === "flag" ? r.detail : null].filter(Boolean).join(" · ")}
      chip={drawingChip(r)}
    />
  );
}

/** A column shows its first few rows; "N more" opens the rest in place. */
const COLUMN_ROWS = 5;

function Capped({ rows, limit = COLUMN_ROWS }: { rows: ReactNode[]; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <>
      <ul className="grid gap-1">{shown}</ul>
      {rows.length > limit && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="link inline-flex min-h-11 items-center self-start px-3 text-15 text-ink-soft"
        >
          {all ? "Show fewer" : `${rows.length - limit} more`}
        </button>
      )}
    </>
  );
}

/** A column's chip: how many rows it lists, and how many of them are urgent. */
function Column({ title, rows, urgent }: { title: string; rows: AttentionItem[]; urgent: number }) {
  const count = rows.length;
  return (
    <Panel
      title={title}
      className="h-full"
      aside={
        count > 0 ? (
          <StatusChip tone={urgent > 0 ? "late" : "waiting"}>{urgent > 0 ? `${count} · ${urgentWords(urgent)}` : String(count)}</StatusChip>
        ) : undefined
      }
    >
      {count === 0 ? <Empty>Nothing waiting</Empty> : <Capped rows={rows.map(attentionRow)} />}
    </Panel>
  );
}

/**
 * "Waiting on you" in three columns, stacked on a phone: the person's own Today rows split
 * three ways (lib/today-count.ts headColumns), so the three counts add up to the headline and
 * the urgent chips to its urgent count. With one project chosen every column lists that
 * project's rows only, as its card counted.
 */
export function HeadWaiting({ columns }: { columns: HeadColumns }) {
  return (
    <section aria-labelledby="head-waiting" className="grid gap-2">
      <h2 id="head-waiting" className="px-1 text-17 font-semibold text-ink">
        {LIST_WORDS.staff}
      </h2>
      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <Column title="Client requests" rows={columns.client} urgent={columns.urgent.client} />
        <Column title="Engineer requests" rows={columns.engineer} urgent={columns.urgent.engineer} />
        <Column title="Team tasks" rows={columns.team} urgent={columns.urgent.team} />
      </div>
    </section>
  );
}

/**
 * Each live project's drawings: overdue, flagged, site work on hold, due this week, with the
 * engineer, and how many are still to upload. `only` keeps the person's own projects.
 */
export function DrawingsByProject({ scope = "all", only }: { scope?: ProjectId | "all"; only?: ProjectId[] }) {
  const firm = useFirm();
  const mine = firm.drawingSummary.filter((s) => (scope === "all" || s.projectId === scope) && (!only || only.includes(s.projectId)));
  const rows = mine.filter((s) => s.missing.length + s.toReceive.length + s.flagged.length + s.gatedTasks > 0);
  const any = mine.some((s) => s.counts.total > 0);
  return (
    <Panel title="Drawings by project">
      {rows.length === 0 ? (
        <Empty>{any ? "All issued" : "No drawings yet"}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-1">
          {rows.map((s) => (
            <li key={s.projectId}>
              <Link
                href={s.href}
                className="glass-row grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2"
              >
                <span className="grid min-w-0 gap-1">
                  <span className="block truncate text-15 font-semibold text-ink">{s.projectName}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {s.overdue.length > 0 && <StatusChip tone="late">{`${s.overdue.length} overdue`}</StatusChip>}
                    {s.flagged.length > 0 && <StatusChip tone="late">{`${s.flagged.length} flagged`}</StatusChip>}
                    {s.gatedTasks > 0 && <StatusChip tone="waiting">{`${s.gatedTasks} on hold`}</StatusChip>}
                    {s.dueSoon.length > 0 && <StatusChip tone="waiting">{`${s.dueSoon.length} due this week`}</StatusChip>}
                    {s.toReceive.length > 0 && (
                      <StatusChip tone="progress">{`${s.toReceive.length} with engineer`}</StatusChip>
                    )}
                    {s.missing.length > 0 && <span className="glass-chip">{`${s.missing.length} to upload`}</span>}
                  </span>
                </span>
                <span className="flex items-center gap-2 text-ink-soft">
                  <span className="figure text-15 text-ink">
                    {s.counts.done}/{s.counts.total}
                  </span>
                  <IconArrow />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * The team, one tile each: a green status or a flag with its reason, and the score (only for
 * whoever sees scores). Under the tiles, what the Head Architect watches without it being his
 * to do: the team's drawings late or due, and engineers' revisions not yet received.
 */
export function TeamStatus({ viewer, watch = [] }: { viewer: PersonId; watch?: DrawingWaitRow[] }) {
  const firm = useFirm();
  const sees = useShowsScores(viewer);
  const team = firm.architectStatus;
  if (team.length === 0) return null;
  return (
    <section aria-labelledby="head-team" className="grid gap-2">
      <h2 id="head-team" className="flex items-center justify-between gap-3 px-1 text-17 font-semibold text-ink">
        Team
        <Link href={DRAWING_HREF.team} className="link inline-flex min-h-11 items-center gap-1 text-15 font-normal text-ink-soft">
          All <IconArrow />
        </Link>
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {team.map((a) => {
          const green = a.status === "green";
          return (
            <li key={a.personId} className="min-w-0">
              <Link
                href={sees ? scoreHref(a.personId) : DRAWING_HREF.team}
                className={`glass grid h-full items-center gap-3 p-3 hover:bg-white/60 ${sees ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[auto_minmax(0,1fr)]"}`}
              >
                <span
                  aria-hidden
                  className={`grid size-11 place-items-center rounded-full text-15 font-semibold ${green ? "bg-kota/15 text-kota" : "bg-brick/15 text-brick"}`}
                >
                  {a.first.charAt(0)}
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-15 font-semibold text-ink">{a.name}</span>
                    <StatusChip tone={green ? "done" : "late"}>{green ? "On track" : "Flag"}</StatusChip>
                  </span>
                  <span className={`block truncate text-13 ${green ? "text-ink-soft" : "late-text"}`}>
                    {green
                      ? a.open > 0
                        ? `${a.open} ${a.open === 1 ? "drawing" : "drawings"} open, none late`
                        : "Nothing open"
                      : a.reasons[0]}
                    {!green && a.reasons.length > 1 ? ` · +${a.reasons.length - 1}` : ""}
                  </span>
                </span>
                {sees && (
                  <span className="grid justify-items-end">
                    <span className="lettering text-ink-soft">Score</span>
                    <span className={`figure text-22 ${a.score.band === "low" ? "text-brick" : "text-ink"}`}>{a.score.score}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {watch.length > 0 && (
        <div className="grid gap-1">
          <h3 className="lettering px-1 pt-1 text-ink-soft">Watching</h3>
          <Capped rows={watch.map(drawingRow)} limit={3} />
        </div>
      )}
    </section>
  );
}
