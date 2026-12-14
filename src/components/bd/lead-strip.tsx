/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { IconArrow, IconCheck, IconPlus, rowBtn } from "@/components/architect/glass-ui";
import { StatusChip } from "@/components/register/status-chip";
import { DESK_HREF, type LeadRow } from "@/lib/desk";
import { useFirm } from "@/lib/demo-store";
import { AssignLead, LogContact, useAssignOptions } from "./lead-actions";
import { NewClientButton } from "./new-client";
import { SourceIcon, SourceTile } from "./lead-source";
import { useMe } from "./prospect-bits";

// What heads business development's Projects page, right under its headline: the new leads
// nobody has called (where each came from and when it came in), then the follow-ups due. The
// rows are firm.leadInbox(person), the same rows the headline counts: the Business Head sees
// every new lead (an executive's carries her name) and gives one away from its row; an
// executive sees her own. A row opens its prospect; "Called" ends "new" (or the follow-up).
// With nothing waiting it is one quiet line. "+ New client" stands beside "New enquiry", for a
// client who comes without an enquiry.
//
// A row lays itself out by its own width (container queries): it is about 334 px on a phone
// and 470 to 700 px beside the rail. The row decides the picture tile (from 480 px; narrower,
// the source chip carries the mark) and whether "Called" stands beside the assign button (from
// 456 px). The words under the name decide the line they are on: with room for the chip and
// the time (232 px) it is one line, and the place joins it only if it fits; with less, the
// time drops under the chip. Only a long name is ever cut short.

function Row({ row }: { row: LeadRow }) {
  const fresh = row.kind === "new";
  // A lead the Business Head can give away has that button. "Called" joins it once the row has
  // room for both; until then the call is logged on the lead's own page.
  const assigns = useAssignOptions(row.id).length > 0;
  return (
    <li className="glass-row @container/row">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center pr-2">
        <Link href={row.href} className="grid min-h-14 min-w-0 items-center gap-3 rounded-xl py-2 pl-2 pr-1 @min-[30rem]/row:grid-cols-[2.5rem_minmax(0,1fr)]">
          {/* The picture: where it came from, or the level it has gone quiet at. A narrow row says it in the line below. */}
          <span className="hidden @min-[30rem]/row:block" aria-hidden>
            {fresh ? (
              <SourceTile source={row.source} />
            ) : (
              <span className="glass-inner figure grid size-10 shrink-0 place-items-center text-15 text-ink">L{row.level}</span>
            )}
          </span>
          <span className="@container/words grid min-w-0 gap-1">
            <span className="flex min-h-6 min-w-0 items-center gap-2">
              <span className="truncate text-15 font-semibold text-ink">{row.name}</span>
              {!row.own && <span className="glass-chip">{row.advisorFirst}</span>}
            </span>
            {/* With 232 px this is one line 24 px high, and whatever wraps (only the place, last in line) is out of sight. */}
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-13 @min-[14.5rem]/words:h-6 @min-[14.5rem]/words:overflow-hidden">
              {fresh ? (
                <>
                  <span className="glass-chip">
                    <SourceIcon source={row.source} size={14} className="@min-[30rem]/row:hidden" />
                    {row.sourceWords}
                  </span>
                  <span className={`whitespace-nowrap ${row.tier === "urgent" ? "late-text" : "text-ink"}`}>{row.whenWords}</span>
                </>
              ) : (
                <>
                  <StatusChip tone={row.tier === "urgent" ? "late" : "waiting"}>{row.whenWords}</StatusChip>
                  <span className="whitespace-nowrap text-ink-soft @min-[30rem]/row:hidden">{row.levelLabel}</span>
                </>
              )}
              {row.place && <span className="hidden whitespace-nowrap text-ink-soft @min-[14.5rem]/words:inline">{row.place}</span>}
            </span>
          </span>
        </Link>
        <span className={assigns ? "ml-2 hidden @min-[28.5rem]/row:inline-flex" : "ml-2 inline-flex empty:hidden"}>
          <LogContact prospectId={row.id} owner={row.name} compact />
        </span>
        {fresh && <AssignLead prospectId={row.id} owner={row.name} compact className="ml-1.5" />}
      </div>
    </li>
  );
}

function Group({ title, rows, wide }: { title: string; rows: LeadRow[]; wide: boolean }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <h3 className="lettering flex items-baseline gap-2 px-2 pt-1 text-ink-soft">
        {title}
        <span className="figure text-15 text-ink">{rows.length}</span>
      </h3>
      {/* One kind only: its rows stand two to a line beside the rail, so the cards below stay near. */}
      <ul className={`grid gap-1 ${wide ? "xl:grid-cols-2" : ""}`}>
        {rows.map((row) => (
          <Row key={`${row.kind}:${row.id}`} row={row} />
        ))}
      </ul>
    </div>
  );
}

export function BdLeadStrip() {
  const firm = useFirm();
  const me = useMe();
  const headId = useId();
  const inbox = firm.leadInbox(me);
  const { newLeads, followUps } = inbox;
  const both = newLeads.length > 0 && followUps.length > 0;

  return (
    <section aria-labelledby={headId} className="grid gap-3">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-1">
        <h2 id={headId} className="flex items-center gap-2 text-17 font-semibold text-ink">
          Leads
          {inbox.count > 0 && (
            <span className="figure inline-grid h-6 min-w-6 place-items-center rounded-full bg-ink/10 px-2 text-13 text-ink">{inbox.count}</span>
          )}
        </h2>
        <span className="flex flex-wrap items-center gap-2">
          <Link href={`${DESK_HREF.prospects}/new`} className={rowBtn}>
            <IconPlus />
            New enquiry
          </Link>
          <NewClientButton className={rowBtn} />
        </span>
      </header>

      {inbox.count === 0 ? (
        <div className="glass flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
          <p className="flex items-center gap-2 text-15 text-ink-soft">
            <IconCheck className="text-kota" />
            No new leads, no follow-ups due
          </p>
          <Link href={DESK_HREF.prospects} className="link inline-flex min-h-11 items-center gap-1.5 text-15">
            Under discussion <IconArrow />
          </Link>
        </div>
      ) : (
        <div className={`glass grid items-start gap-x-3 gap-y-2 p-2 sm:p-3 ${both ? "xl:grid-cols-2" : ""}`}>
          {/* The Business Head also sees his executives' new leads, which his Today does not
              count as his: the group says so, so "new" never carries two numbers (D1). */}
          {newLeads.length > 0 && (
            <Group title={inbox.head && newLeads.some((r) => !r.own) ? "New leads in the team" : "New leads"} rows={newLeads} wide={!both} />
          )}
          {followUps.length > 0 && <Group title="Follow-ups due" rows={followUps} wide={!both} />}
        </div>
      )}
    </section>
  );
}
