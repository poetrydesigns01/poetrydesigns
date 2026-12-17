/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { InboxSection, placeRows, WaitingRow } from "@/components/inbox/inbox-kit";
import { SiteRequestSteps, siteStatusTone } from "@/components/inbox/request-steps";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { EmptyCard } from "@/components/shared/empty-card";
import { useFirm, useViewer } from "@/lib/demo-store";
import { emptyPlace } from "@/lib/empty-words";
import type { RequestView } from "@/lib/firm";
import { formatShortDate } from "@/lib/format";
import { siteRequestHref } from "@/lib/inboxes";
import { PROJECT_HREF, STAGE_SECTION } from "@/lib/project-routes";
import { SITE_PLACE_HREF } from "@/lib/staff-routes";
import { DeliveredButton, ordersToReceive } from "./rows";
import { Segmented, requestTitle } from "./site-kit";
import "./site.css";

// My requests (Poetry, 12 Dec, D14): the material requests a project engineer sent, or every
// request on the Project Manager's houses, open and closed, each with four steps: Requested,
// Accepted, Dispatched, Received. A delivery to mark received is on top: what the rail's badge
// counts. Ordering is done inside the stage, never here.

type Filter = "open" | "closed";

/** One request: what it is, where it is for, its status and its four steps; a delivery to mark at the right. */
function RequestRow({ r, showWho, action, waiting = false }: { r: RequestView; showWho: boolean; action?: ReactNode; waiting?: boolean }) {
  const firm = useFirm();
  const sub = [r.no.replace(/^MR-\d{4}-/, "Request "), r.projectName, r.stageName, showWho ? r.raisedByName.split(" ")[0] : null].filter(Boolean).join(" · ");
  const when = r.deliveredAt ? `In ${formatShortDate(r.deliveredAt)}` : `Need ${formatShortDate(r.neededBy)}`;
  return (
    <li data-waiting={waiting ? "" : undefined} className="glass-row grid gap-2 p-1">
      <Link href={siteRequestHref(r.no)} className="grid gap-3 rounded-xl px-2.5 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-laterite">
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5">
          <span className="truncate text-15 font-semibold text-ink">{requestTitle(r, firm)}</span>
          <StatusChip tone={siteStatusTone(r)}>{r.siteStatusWords}</StatusChip>
          <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">{sub}</span>
          <span className={`text-13 ${r.late && !r.deliveredAt ? "late-text" : "text-ink-soft"}`}>
            {when}
            {r.late && !r.deliveredAt ? " · late" : ""}
          </span>
        </span>
        <SiteRequestSteps r={r} compact />
      </Link>
      {action && <span className="flex justify-end px-2 pb-1.5">{action}</span>}
    </li>
  );
}

export function MyRequests() {
  const firm = useFirm();
  const me = useViewer("site");
  const [filter, setFilter] = useState<Filter>("open");
  const mine = firm.myRequests(me.id);
  // A Project Manager follows every request on his houses: each row names who sent it.
  const showWho = [...mine.open, ...mine.closed].some((r) => r.by !== me.id);
  // His to do: deliveries to mark received, exactly what the rail's badge counts.
  const rows = placeRows(firm, "site", me.id, [SITE_PLACE_HREF.requests]);
  const counted = new Set(rows.map((x) => x.id));
  const open = mine.open.filter((r) => !counted.has(`mr:${r.no}`));
  const lists: Record<Filter, RequestView[]> = { open, closed: mine.closed };
  const shown = lists[filter];
  const total = mine.open.length + mine.closed.length;
  // His first house being built with a stage open: its Materials part.
  const openStage = firm.projects
    .filter((p) => p.phase === "building" && (p.team.engineers.includes(me.id) || firm.isLineHead(me.id)))
    .map((p) => firm.stageBoard(p.id)?.open)
    .find((stage) => !!stage);
  const requestHere = openStage ? PROJECT_HREF.stage(openStage.projectId, openStage.n, STAGE_SECTION.order) : null;

  return (
    <div className="site-screen">
      <StaffBoard
        place="My requests"
        headline={total === 0 ? "No requests yet" : mine.open.length === 0 ? "All received" : `${mine.open.length} open`}
        state="Request materials from the stage's own screen"
        chip={false}
      />

      {total === 0 && rows.length === 0 ? (
        // Nothing yet: the way to the stage where materials are requested (F68).
        <EmptyCard {...emptyPlace(firm, SITE_PLACE_HREF.requests)} action={requestHere ? { label: "Request materials", href: requestHere } : null} />
      ) : (
        <>
          {rows.length > 0 && (
            <InboxSection
              title="To mark received"
              icon="truck"
              count={rows.length}
              rows={rows.map((item) => {
                const r = firm.requests.find((x) => `mr:${x.no}` === item.id);
                const action = r && ordersToReceive(r).length > 0 ? <DeliveredButton request={r} person={me.id} /> : undefined;
                return r ? <RequestRow key={item.id} r={r} showWho={showWho} action={action} waiting /> : <WaitingRow key={item.id} item={item} />;
              })}
            />
          )}

          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "open", label: "Open", count: lists.open.length },
              { id: "closed", label: "Received", count: lists.closed.length },
            ]}
          />

          <section aria-label={filter === "open" ? "Open requests" : "Received"} className="glass p-1.5 sm:p-2">
            {shown.length === 0 ? (
              <p className="px-3 py-3 text-15 text-ink-soft">{filter === "open" ? "Nothing open" : "Nothing received yet"}</p>
            ) : (
              <ul className="grid gap-1">
                {shown.map((r) => (
                  <RequestRow key={r.no} r={r} showWho={showWho} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
