/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { DelaysPanel } from "@/components/inbox/delays-panel";
import { drawingRowAction } from "@/components/inbox/drawing-inbox";
import { InboxSection, WaitingRow } from "@/components/inbox/inbox-kit";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { taskActionFor } from "@/components/shared/task-action";
import { sortAttention, type AttentionItem } from "@/lib/desk";
import { useFirm, useViewer } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import { isProjectManager } from "@/lib/firm-data";
import { TODAY_LABEL } from "@/lib/staff-routes";
import { todayBoard } from "@/lib/today-count";
import { LIST_WORDS } from "@/lib/words";
import { DeliveredButton, ordersToReceive } from "./rows";
import "./site.css";

// The site's Today (Poetry, 12 Dec, D21): one list of what waits on this person across every
// house they hold, urgent first, each row opening where the work is (the stage screen, the
// drawing, Tasks, the request). A drawing to accept (the Project Manager), a delivery to mark
// and a task to hand in or review are answered in the row. The Project Manager also sees, on
// top, who is holding things up on his houses (D17). The stage board, ordering, photos and
// completing a stage are on each stage's own screen. Nothing here is about money.

export function SiteToday() {
  const firm = useFirm();
  const me = useViewer("site");
  const held = firm.assignedProjects("site", me.id);
  // Every house at once: the same rows the rail's Today badge counts (and the Projects headline).
  const board = todayBoard(firm, "site", me.id, "all");
  const manager = isProjectManager(me.id);

  // Answered in the row: a drawing to accept, a delivery to mark, his own task to hand in, an engineer's to review.
  const rowAction = (item: AttentionItem) => {
    const accept = drawingRowAction(item, me.id);
    if (accept) return accept;
    if (item.id.startsWith("task:")) return taskActionFor(firm, item.id, me.id);
    if (item.id.startsWith("mr:")) {
      const request = firm.requests.find((r) => `mr:${r.no}` === item.id);
      return request && ordersToReceive(request).length > 0 ? <DeliveredButton request={request} person={me.id} /> : null;
    }
    return null;
  };

  // No site yet: one card saying who assigns the first one, read from the posts.
  if (held.length === 0 && board.count === 0) {
    return (
      <div className="site-screen">
        <StaffBoard place={TODAY_LABEL} headline={board.headline} chip={false} />
        <EmptyCard {...emptyProjects(firm, "site", me.id)} />
      </div>
    );
  }

  return (
    <div className="site-screen">
      <StaffBoard place={TODAY_LABEL} headline={board.headline} state={board.state || undefined} chip={false} />

      {manager && <DelaysPanel person={me.id} />}

      <InboxSection
        title={LIST_WORDS.staff}
        icon="check"
        count={board.count}
        empty="Nothing waiting"
        rows={sortAttention(board.items).map((item) => (
          <WaitingRow key={item.id} item={item} action={rowAction(item)} />
        ))}
      />
    </div>
  );
}
