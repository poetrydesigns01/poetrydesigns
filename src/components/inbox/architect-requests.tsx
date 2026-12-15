/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { useArchitect } from "@/components/architect/common";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { EmptyCard } from "@/components/shared/empty-card";
import { Segmented } from "@/components/site/site-kit";
import type { AttentionItem } from "@/lib/desk";
import { useFirm } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import { formatShortDate, datePart } from "@/lib/format";
import type { ArchitectRequestItem } from "@/lib/inboxes";
import { ARCHITECT_PLACE_HREF } from "@/lib/staff-routes";
import { InboxRow, InboxSection, placeRows, WaitingRow, type InboxIconName } from "./inbox-kit";

// The architect's My requests (Poetry, 12 Dec, D14): what others asked of him, open and closed
// with where each stands. Client changes on site (review, post the summary and cost, upload the
// revised drawing), the client's requests for hours or a design change, the Project Manager's
// flags on his drawings and the site's questions. On top, what waits on him now: the rows the
// rail's badge counts. Each opens where it is answered: the change page, the stage, the Stages tab.

const KIND: Record<ArchitectRequestItem["kind"], { icon: InboxIconName; words: string }> = {
  change: { icon: "user", words: "Client change" },
  "client-request": { icon: "user", words: "Client request" },
  flag: { icon: "flag", words: "Flag" },
  query: { icon: "chat", words: "Question" },
};

/** Whether a waiting row is this request (a change's review, cost, revise or message rows; a client request's row). */
function rowIsItem(row: AttentionItem, x: ArchitectRequestItem): boolean {
  if (x.kind === "change") {
    const id = x.id.slice("change:".length);
    return row.id.startsWith(`change:${id}:`) || row.id.startsWith(`change-msg:${id}:`);
  }
  return row.id === x.id;
}

type Filter = "open" | "closed";

export function ArchitectRequests() {
  const firm = useFirm();
  const me = useArchitect();
  const [filter, setFilter] = useState<Filter>("open");
  const mine = firm.architectRequests(me.id);
  const rows = placeRows(firm, "architect", me.id, [ARCHITECT_PLACE_HREF.requests]);
  // A request with a waiting row is listed once, as the row.
  const open = mine.open.filter((x) => !rows.some((r) => rowIsItem(r, x)));
  const lists: Record<Filter, ArchitectRequestItem[]> = { open, closed: mine.closed };
  const shown = lists[filter];
  const holds = firm.assignedProjects("architect", me.id).length > 0;
  const total = mine.open.length + mine.closed.length;

  if (!holds && total === 0 && rows.length === 0) {
    return (
      <>
        <StaffBoard place="My requests" headline="No requests yet" chip={false} />
        <EmptyCard {...emptyProjects(firm, "architect", me.id)} className="mt-6" />
      </>
    );
  }

  return (
    <>
      <StaffBoard
        place="My requests"
        headline={rows.length > 0 ? `${rows.length} waiting on you` : open.length > 0 ? `${open.length} open` : "Nothing open"}
        // The same figure as the Open list below (a request waiting on him is listed once, above).
        state={rows.length > 0 && open.length > 0 ? `${open.length} open` : undefined}
        chip={false}
      />
      <div className="mt-6 grid gap-4 lg:mt-8">
        {rows.length > 0 && (
          <InboxSection
            title="For you"
            icon="check"
            count={rows.length}
            rows={rows.map((item) => (
              <WaitingRow key={item.id} item={item} />
            ))}
          />
        )}

        {total === 0 ? (
          <EmptyCard words="Client changes, client requests and the site's flags and questions appear here" icon="users" />
        ) : (
          <>
            <Segmented
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { id: "open", label: "Open", count: lists.open.length },
                { id: "closed", label: "Closed", count: lists.closed.length },
              ]}
            />
            <section aria-label={filter === "open" ? "Open" : "Closed"} className="glass p-2 sm:p-3">
              {shown.length === 0 ? (
                <p className="px-2 py-2 text-15 text-ink-soft">{filter === "open" ? "Nothing else open" : "Nothing closed yet"}</p>
              ) : (
                <ul className="grid gap-1">
                  {shown.map((x) => (
                    <InboxRow
                      key={x.id}
                      href={x.href}
                      icon={KIND[x.kind].icon}
                      tone={x.open ? x.tone : "done"}
                      what={x.title}
                      sub={[KIND[x.kind].words, x.projectName, x.detail, formatShortDate(datePart(x.since))].filter(Boolean).join(" · ")}
                      chip={<StatusChip tone={x.tone}>{x.statusWords}</StatusChip>}
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}
