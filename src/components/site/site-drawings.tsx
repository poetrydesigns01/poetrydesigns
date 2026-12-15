/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { drawingRowAction, drawingRowId, DrawingItemRow } from "@/components/inbox/drawing-inbox";
import { InboxIcon, InboxSection, placeRows, WaitingRow } from "@/components/inbox/inbox-kit";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { useFirm, useViewer } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import { PROJECT_HREF } from "@/lib/project-routes";
import { SITE_PLACE_HREF } from "@/lib/staff-routes";
import "./site.css";

// The site's Drawings (Poetry, 12 Dec, D14, D15): the drawings that need someone across every
// house this person holds. First what is his to do: a revision to accept (the Project Manager)
// and an architect's question to answer, the rows the rail's badge counts. Then what he follows
// and may chase: drawings late or due within five days, flags back with the architect, his own
// questions, under "Waiting on others" and never counted (on houses being built only). Each
// opens the stage screen at the drawing; every drawing of a house, stage by stage, is on its
// Drawings tab.

export function SiteDrawings() {
  const firm = useFirm();
  const me = useViewer("site");
  const held = firm.assignedProjects("site", me.id).filter((p) => p.phase !== "draft");

  if (held.length === 0) {
    return (
      <div className="site-screen">
        <StaffBoard place="Drawings" headline="No drawings yet" chip={false} />
        <EmptyCard {...emptyProjects(firm, "site", me.id)} />
      </div>
    );
  }

  const inbox = firm.drawingsInbox(me.id);
  // His to do: exactly what the rail's Drawings badge counts.
  const rows = placeRows(firm, "site", me.id, [SITE_PLACE_HREF.drawings]);
  const counted = new Set(rows.map((r) => r.id));
  // The rest he follows, each once (a row above is not listed again); the ones he may chase now
  // first, so they stay in sight before "Show all".
  const watch = inbox.items
    .filter((x) => {
      const id = drawingRowId(x);
      return !id || !counted.has(id);
    })
    .sort((a, b) => Number(b.chase) - Number(a.chase));
  // Only what is his counts (audit F17): the rest waits on the architect, shown, never counted.
  const headline = rows.length > 0 ? `${rows.length} waiting on you` : watch.length > 0 ? `${watch.length} waiting on others` : "Nothing waiting";

  return (
    <div className="site-screen">
      <StaffBoard place="Drawings" headline={headline} state={inbox.words} chip={false} />

      {rows.length > 0 && (
        <InboxSection
          title="For you"
          icon="check"
          count={rows.length}
          rows={rows.map((item) => (
            <WaitingRow key={item.id} item={item} action={drawingRowAction(item, me.id)} />
          ))}
        />
      )}

      {watch.length > 0 && (
        <InboxSection
          title="Waiting on others"
          icon="send"
          count={watch.length}
          limit={8}
          rows={watch.map((x) => (
            <DrawingItemRow key={x.id} x={x} person={me.id} waiting={x.chase} />
          ))}
        />
      )}

      {rows.length === 0 && watch.length === 0 && <EmptyCard words="No drawing is late or due in the next 5 days" icon="file" />}

      <nav aria-label="Every drawing of a house" className="glass grid gap-1 p-2 sm:p-3">
        <p className="px-1 pt-1 text-15 font-semibold text-ink">All drawings, stage by stage</p>
        <ul className="flex flex-wrap gap-2">
          {held.map((p) => (
            <li key={p.id}>
              <Link href={PROJECT_HREF.drawings(p.id)} className="btn btn-glass min-h-12 gap-1.5 px-4 text-15">
                <InboxIcon name="sheet" className="size-4.5" />
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
