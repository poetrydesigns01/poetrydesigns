/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState } from "react";
import { useArchitect } from "@/components/architect/common";
import { Panel } from "@/components/architect/glass-ui";
import { DrawingRow } from "@/components/drawings/drawing-kit";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { useFirm } from "@/lib/demo-store";
import { DRAWING_HREF } from "@/lib/drawing-schedule";
import type { DrawingView } from "@/lib/drawings";
import { emptyProjects } from "@/lib/empty-words";
import { postHolder } from "@/lib/posts";
import { ARCHITECT_PLACE_HREF } from "@/lib/staff-routes";
import { DrawingItemRow, drawingRowId } from "./drawing-inbox";
import { InboxSection, placeRows, WaitingRow } from "./inbox-kit";

// The architect's Drawings (Poetry, 12 Dec, D14; one place for drawings, 14 Dec): across every
// house, what is his to do on the drawings: drawings to upload (due within five days or late,
// with the site's chases), flags the Project Manager sent back (correct it, add the detail) and
// questions from the site, and client design sheets to revise. These are the rows the rail's
// badge counts, and the headline says the same number. Anything else coming up follows; then
// what waits on others (uploaded, with the Project Manager to accept), every other drawing still
// to upload, by date or by project, each uploaded in its row with the file, and a link to each
// house's drawings stage by stage. Each row opens the stage screen at the drawing; a design sheet
// opens the design drawing shelf (the board's button).

/** Where the rail counts this place: Drawings and the design shelf that belongs to it. */
const HREFS = [ARCHITECT_PLACE_HREF.drawings, ARCHITECT_PLACE_HREF.designs];

/** Drawings due within this many days count as next. */
const SOON_DAYS = 14;

type Group = { key: string; label: string; rows: DrawingView[] };

/** Started, not late, due within SOON_DAYS. A drawing whose stage has not started waits under Later. */
function isSoon(d: DrawingView): boolean {
  return !d.overdue && !d.correcting && d.clock !== "waiting" && d.daysToTarget <= SOON_DAYS;
}

/** By date: what is late or being corrected, the next two weeks, then later (and not started). */
function byDate(rows: DrawingView[]): Group[] {
  const now = rows.filter((d) => d.correcting || d.overdue);
  const soon = rows.filter((d) => !now.includes(d) && isSoon(d));
  const later = rows.filter((d) => !now.includes(d) && !soon.includes(d));
  return [
    { key: "now", label: "Late or to correct", rows: now },
    { key: "soon", label: "Next two weeks", rows: soon },
    { key: "later", label: "Later", rows: later },
  ].filter((g) => g.rows.length > 0);
}

/** By project, in the order their first drawing falls due. */
function byProject(rows: DrawingView[]): Group[] {
  const groups: Group[] = [];
  for (const d of rows) {
    const g = groups.find((x) => x.key === d.projectId);
    if (g) g.rows.push(d);
    else groups.push({ key: d.projectId, label: d.projectName, rows: [d] });
  }
  return groups;
}

export function ArchitectDrawings() {
  const firm = useFirm();
  const me = useArchitect();
  const [order, setOrder] = useState<"date" | "project">("date");
  const inbox = firm.drawingsInbox(me.id);
  // The site's chase rides on the drawing's own row ("Chased by Ravi, 12 Dec"), a flag's too.
  const rows = placeRows(firm, "architect", me.id, HREFS).map((row) => {
    const chased = inbox.items.find((x) => drawingRowId(x) === row.id)?.chasedWords;
    return chased && !row.detail?.includes(chased) ? { ...row, detail: [row.detail, chased].filter(Boolean).join(" · ") } : row;
  });
  const counted = new Set(rows.map((r) => r.id));
  const more = inbox.items.filter((x) => {
    const id = drawingRowId(x);
    return !id || !counted.has(id);
  });
  // Every other drawing of his still to upload (one in "For you" is not listed again), and his
  // uploads the Project Manager has still to accept (one being corrected is his, above).
  const forYou = (d: DrawingView) => counted.has(`drawing:${d.id}`) || (!!d.openFlag && counted.has(`drawing-flag:${d.openFlag.id}`));
  const toUpload = firm.drawingTasksFor(me.id).filter((d) => !forYou(d));
  const withOthers = firm
    .drawingsBy(me.id)
    .filter((d) => d.state === "uploaded" && !d.correcting)
    .sort((a, b) => (a.uploadedAt ?? "").localeCompare(b.uploadedAt ?? ""));
  const groups = order === "date" ? byDate(toUpload) : byProject(toUpload);
  const houses = firm.assignedProjects("architect", me.id).filter((p) => firm.projectDrawings(p.id) !== null);
  const shelf = { label: "Design drawings", href: ARCHITECT_PLACE_HREF.designs };
  const holds = houses.length > 0 || firm.assignedProjects("architect", me.id).length > 0;

  if (!holds && rows.length === 0 && more.length === 0 && toUpload.length === 0) {
    return (
      <>
        <StaffBoard place="Drawings" headline="No drawings yet" chip={false} />
        <EmptyCard {...emptyProjects(firm, "architect", me.id)} className="mt-6" />
      </>
    );
  }

  const head = postHolder(firm, "headArchitect");
  const headline = rows.length > 0 ? `${rows.length} waiting on you` : "Nothing waiting";
  return (
    <>
      <StaffBoard
        place="Drawings"
        headline={headline}
        // Said once: a subline that only repeats the headline is left out.
        state={inbox.words && inbox.words !== headline ? inbox.words : undefined}
        chip={false}
        primary={shelf}
      />
      <div className="mt-6 grid gap-4 lg:mt-8">
        {rows.length > 0 ? (
          <InboxSection
            title="For you"
            icon="upload"
            count={rows.length}
            rows={rows.map((item) => (
              <WaitingRow key={item.id} item={item} />
            ))}
          />
        ) : (
          <EmptyCard
            words="No drawing is late, due or flagged"
            icon="file"
            from={head && head.personId !== me.id ? { personId: head.personId, first: head.first, name: head.name, title: "Head Architect" } : null}
          />
        )}

        {more.length > 0 && (
          <InboxSection
            title="Coming up"
            icon="clock"
            count={more.length}
            limit={6}
            rows={more.map((x) => (
              <DrawingItemRow key={x.id} x={x} person={me.id} />
            ))}
          />
        )}

        {withOthers.length > 0 && (
          <Panel id="drawings-with-pm" title={`Waiting on others (${withOthers.length})`}>
            <ul className="grid grid-cols-1 gap-1">
              {withOthers.map((d) => (
                <DrawingRow key={d.id} d={d} me={me.id} showProject href={DRAWING_HREF.drawing(d.projectId, d.id)} />
              ))}
            </ul>
          </Panel>
        )}

        {toUpload.length > 0 && (
          <Panel
            id="drawings-to-upload"
            title={`Still to upload (${toUpload.length})`}
            aside={
              toUpload.length > 1 ? (
                <div role="group" aria-label="Order" className="glass-inner flex gap-1 rounded-full p-1">
                  {(["date", "project"] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={order === o}
                      onClick={() => setOrder(o)}
                      className="inline-flex min-h-11 items-center rounded-full px-3.5 text-15 text-ink hover:bg-white/60 aria-pressed:bg-rosewood aria-pressed:font-semibold aria-pressed:text-lime"
                    >
                      {o === "date" ? "By date" : "By project"}
                    </button>
                  ))}
                </div>
              ) : undefined
            }
          >
            <div className="grid gap-3">
              {groups.map((g) => (
                <section key={g.key} aria-label={g.label} className="grid gap-1">
                  <h3 className="lettering px-1 text-ink-soft">{g.label}</h3>
                  <ul className="grid grid-cols-1 gap-1">
                    {g.rows.map((d) => (
                      <DrawingRow key={d.id} d={d} me={me.id} showProject={order === "date"} href={DRAWING_HREF.drawing(d.projectId, d.id)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </Panel>
        )}

        {houses.length > 0 && (
          <nav aria-label="Every drawing, stage by stage" className="glass grid gap-1 p-2 sm:p-3">
            <h2 className="px-1 pb-1 text-17 font-semibold text-ink">Every drawing, stage by stage</h2>
            <ul className="flex flex-wrap gap-2">
              {houses.map((p) => (
                <li key={p.id}>
                  <Link href={DRAWING_HREF.project(p.id)} className="btn btn-glass min-h-11 px-4 text-15">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}
