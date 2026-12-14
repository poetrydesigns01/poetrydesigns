/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState } from "react";
import { Empty, Icon, Panel } from "@/components/admin/glass-kit";
import { postedWords } from "@/components/client-home/week-kit";
import { freshWeek, WeekBody, WeekPicker } from "@/components/client-home/week-on-site";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm, useSeesMoney } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { dayCount, formatShortDate } from "@/lib/format";
import { PROJECT_HREF } from "@/lib/project-routes";
import type { StageBoard, StageView } from "@/lib/site-stages";
import { stageFigure } from "@/lib/words";
import { useProjectViewer } from "./viewer";
import "./site-progress.css";

// The site, on the project record, for any staff who open the project. Two panels:
//
// SiteStages (the Stages tab): the ten construction stages as tiles, read only. Each says its
// state (locked, open, complete: grey, green, orange, with a word and an icon), its days on the
// plan, and how it ran: the open one its day and how far it has got, a finished one whether it
// was on time or how many days late. A link opens the open stage's own screen. Whoever may not
// see money (the site, Poetry 12 Dec) reads the locked stages without their payment words.
//
// SiteWeeks (the Overview): the week's photos as the site posted them on Saturday, with the
// stage, % complete and the remarks; earlier weeks one tap away; and whether this week's are
// still due. No scores: those stay on the Project Manager's and the admin's screens.

/** The dates under the week on the record: two months of Saturdays. */
const WEEKS_SHOWN = 8;

/** Whether the site has begun, or is about to: before that the board is ten locked tiles and is left out. */
function siteBegun(board: StageBoard | null): board is StageBoard {
  if (!board) return false;
  const first = board.stages[0];
  return board.open !== null || board.complete > 0 || (first !== undefined && (first.paymentDue || first.payment.state === "received"));
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The words a tile says when it is locked: the payment ones only for whoever sees money. */
function lockOf(s: StageView, money: boolean): string {
  return money ? s.lockWords : s.siteLockWords;
}

/** Everything a tile says, in one sentence, for a screen reader. */
function spoken(s: StageView, money: boolean): string {
  const parts = [`${s.name}, ${s.work}`, money ? s.stateWords : s.siteStatusWords, dayCount(s.days)];
  if (s.state === "open") parts.push(s.holdWords, s.clockWords, stageFigure(s.n, s.percent), s.dueOn ? `Due ${formatShortDate(s.dueOn)}` : "");
  if (s.state === "complete") parts.push(s.clockWords);
  if (s.state === "locked") parts.push(money && s.paymentDue ? s.statusWords : "", lockOf(s, money));
  return `${parts.filter(Boolean).join(". ")}.`;
}

function StageTile({ stage: s, money }: { stage: StageView; money: boolean }) {
  return (
    <li className="site-stage" data-colour={s.colour} title={s.state === "locked" ? lockOf(s, money) : s.work}>
      <span className="sr-only">{spoken(s, money)}</span>
      <span className="flex items-center justify-between gap-2" aria-hidden="true">
        <span className="figure text-22 leading-none">{s.n}</span>
        <span className="site-stage-mark">
          <Icon name={s.icon} />
        </span>
      </span>
      <span className="text-15 font-semibold leading-tight" aria-hidden="true">
        {s.label}
      </span>
      <span className="grid gap-1" aria-hidden="true">
        <span className="lettering">{money ? s.stateWords : s.siteStatusWords}</span>
        {s.state === "open" && (
          <>
            {s.holdWords && <span className="late-text text-13">{s.holdWords}</span>}
            {s.late ? (
              <StatusChip tone="late" className="justify-self-start">
                {s.clockWords}
              </StatusChip>
            ) : (
              <span className="text-13">{s.clockWords}</span>
            )}
            <span className="site-stage-bar">
              <span style={{ transform: `scaleX(${Math.max(0, Math.min(100, s.percent)) / 100})` }} />
            </span>
            <span className="figure text-13">
              {s.percent}%{s.dueOn ? ` · due ${formatShortDate(s.dueOn)}` : ""}
            </span>
          </>
        )}
        {s.state === "complete" && (
          <span className="text-13">
            {dayCount(s.days)} · <span className={s.clock === "finished-late" ? "late-text" : undefined}>{s.clockWords}</span>
          </span>
        )}
        {s.state === "locked" && (
          <>
            <span className="text-13">{dayCount(s.days)}</span>
            {money && s.paymentDue && (
              <StatusChip tone="waiting" className="justify-self-start">
                {s.statusWords}
              </StatusChip>
            )}
          </>
        )}
      </span>
    </li>
  );
}

export function SiteStages({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const money = useSeesMoney();
  const board = firm.stageBoard(projectId);
  if (!siteBegun(board)) return null;
  const open = board.open;
  const next = board.next;
  const total = board.stages.length;
  const nextLock = next ? lockOf(next, money) : "";

  return (
    <Panel
      title="On site"
      strong
      aside={
        <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
          {open ? (
            <StatusChip tone={open.late ? "late" : "progress"}>
              {open.name} · {open.clockWords}
            </StatusChip>
          ) : (
            <span className="glass-chip">{board.complete === total ? "All stages complete" : `${board.complete} of ${total} complete`}</span>
          )}
          {open && (
            <Link href={PROJECT_HREF.stage(projectId, open.n)} className="link inline-flex min-h-11 items-center gap-1 text-15">
              Open {open.name.toLowerCase()} <Icon name="arrow" />
            </Link>
          )}
        </span>
      }
    >
      <div className="site-stages grid gap-3">
        <ol className="site-stage-grid" aria-label="Site stages">
          {board.stages.map((s) => (
            <StageTile key={s.n} stage={s} money={money} />
          ))}
        </ol>
        {next && nextLock && (
          <p className="flex items-center gap-2 px-1 text-13 text-ink-soft">
            <Icon name="lock" className="size-3.5" />
            <span>
              {next.name} {lowerFirst(nextLock)}
            </span>
          </p>
        )}
      </div>
    </Panel>
  );
}

export function SiteWeeks({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const [chosen, setChosen] = useState<string | null>(null);
  const weekly = firm.weeklyProgress(projectId);
  // The same weeks the client reads: photos, how far, remarks. Staff may read any project's.
  const weeks = firm.clientWeekly(projectId, viewer.id);
  if (weeks.length === 0 && !weekly.applies) return null;
  const week = weeks.find((w) => w.id === chosen) ?? weeks[0];
  const latest = !week || week.id === weeks[0].id;

  return (
    <Panel
      title={!latest ? "Earlier on site" : freshWeek(weeks) ? "This week on site" : "Latest from site"}
      className="week-box"
      aside={
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          {/* This Saturday's photos, while they are still to come or late. */}
          {weekly.marker && <StatusChip tone={weekly.tone}>{weekly.marker}</StatusChip>}
          {week && <span className="glass-chip">{postedWords(week)}</span>}
        </span>
      }
    >
      {week ? (
        <div className="grid gap-3 px-1">
          <WeekBody week={week} layout="beside" />
          <WeekPicker weeks={weeks} shown={week.id} onChoose={setChosen} limit={WEEKS_SHOWN} />
        </div>
      ) : (
        <Empty>No photos yet</Empty>
      )}
    </Panel>
  );
}
