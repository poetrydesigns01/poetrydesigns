/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useArchitect } from "@/components/architect/common";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { useFirm } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import { postHolder } from "@/lib/posts";
import { ARCHITECT_PLACE_HREF } from "@/lib/staff-routes";
import { DrawingItemRow, drawingRowId } from "./drawing-inbox";
import { InboxSection, placeRows, WaitingRow } from "./inbox-kit";

// The architect's Drawings (Poetry, 12 Dec, D14): across every house, what is his to do on the
// drawings: drawings to upload (due within five days or late, with the site's chases), flags the
// Project Manager sent back (correct it, add the detail) and questions from the site, and client
// design sheets to revise. These are the rows the rail's badge counts. Anything else coming up
// follows. Each opens the stage screen at the drawing, where it is uploaded or answered; a design
// sheet opens the design drawing shelf (the board's button).

/** Where the rail counts this place: Drawings and the design shelf that belongs to it. */
const HREFS = [ARCHITECT_PLACE_HREF.drawings, ARCHITECT_PLACE_HREF.designs];

export function ArchitectDrawings() {
  const firm = useFirm();
  const me = useArchitect();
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
  const shelf = { label: "Design drawings", href: ARCHITECT_PLACE_HREF.designs };
  const holds = firm.assignedProjects("architect", me.id).length > 0;

  if (!holds && rows.length === 0 && more.length === 0) {
    return (
      <>
        <StaffBoard place="Drawings" headline="No drawings yet" chip={false} />
        <EmptyCard {...emptyProjects(firm, "architect", me.id)} className="mt-6" />
      </>
    );
  }

  const head = postHolder(firm, "headArchitect");
  return (
    <>
      <StaffBoard
        place="Drawings"
        headline={rows.length > 0 ? `${rows.length} waiting on you` : "Nothing waiting"}
        state={inbox.words}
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
      </div>
    </>
  );
}
