/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState } from "react";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { Segmented } from "@/components/site/site-kit";
import { TODAY } from "@/lib/demo-data";
import { useFirm, useViewer } from "@/lib/demo-store";
import { emptyPlace } from "@/lib/empty-words";
import { WEEK } from "@/lib/firm-data";
import { datePart } from "@/lib/format";
import { RequestGroups } from "./request-groups";
import { inScope } from "./shared";
import { WorkOrders } from "./work-orders";

// Procurement's inbox, which accounts read too: every material request from the sites,
// grouped by project and by the stage and task it is for, each tagged with the project code
// and the engineer who raised it, with how long each has waited in its status and how
// quickly each project's requests get their PO. A new one is marked seen from its row (by
// whoever buys for that site); the others open their page, where the Zoho PO is linked.
// Labour (work orders) has its own tab. No stat strip: the segment counts say the same.

type View = "open" | "ordered" | "delivered" | "labour";

export function RequestInbox() {
  const firm = useFirm();
  const me = useViewer("finance");
  const scope = useScope("finance");
  const [view, setView] = useState<View>("open");

  const all = inScope(
    firm.requests.filter((r) => !r.queued),
    scope,
  ).sort((a, b) => b.days - a.days || a.no.localeCompare(b.no));
  const open = all.filter((r) => r.status === "New" || r.status === "Seen" || r.status === "PO in part");
  const ordered = all.filter((r) => r.status === "PO uploaded");
  const delivered = all.filter(
    (r) => r.status === "Delivered" && r.deliveredAt && datePart(r.deliveredAt) >= WEEK.previousFrom && datePart(r.deliveredAt) <= TODAY,
  );
  const crews = inScope(firm.workOrders, scope).filter((w) => w.status === "requested");

  const rows = view === "open" ? open : view === "ordered" ? ordered : delivered;

  // Nothing raised by any site yet, and no labour asked for: one card.
  if (all.length === 0 && inScope(firm.workOrders, scope).length === 0) {
    return (
      <>
        <StaffBoard place="Requests" headline="No requests yet" />
        <EmptyCard className="mt-6" {...emptyPlace(firm, "/staff/finance/requests")} />
      </>
    );
  }

  return (
    <>
      {/* Every open request in scope, which is not the rail badge's figure (the viewer's own
          Today rows on this place), so the words are not "waiting" words (D1). */}
      <StaffBoard
        place="Requests"
        headline={open.length === 0 ? "Every request has a PO" : `${open.length} ${open.length === 1 ? "open request" : "open requests"}`}
      />

      <div className="mt-6 grid gap-5">
        <Segmented<View>
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { id: "open", label: "Open", count: open.length },
            { id: "ordered", label: "PO sent", count: ordered.length },
            { id: "delivered", label: "Delivered", count: delivered.length },
            { id: "labour", label: "Labour", count: crews.length },
          ]}
        />

        {view === "labour" ? (
          <WorkOrders scope={scope} person={me.id} />
        ) : (
          <RequestGroups
            rows={rows}
            person={me.id}
            empty={view === "open" ? "Every request has its PO." : "Nothing here yet."}
          />
        )}
      </div>
    </>
  );
}
