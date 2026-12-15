/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { DecisionLog, DesignGroups, pricingStateOf } from "@/components/designs/stage-table";
import { useDesignStages } from "@/components/designs/items";
import { NoHouse } from "@/components/client-home/no-house";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useFirm } from "@/lib/demo-store";

// Designs on the house she is looking at, in the order of Poetry's workflow: floor plan drafts 1 to 3 and the final draft,
// elevation options 1 to 3 and the final elevation, design and cost approvals, the final
// estimate, then the selections during construction, milestone by milestone. Decided groups
// fold to one line. Each item is prepared by the architect, viewed by the client, then
// approved or sent back with a comment, and every decision keeps its date and time.

export default function DesignsPage() {
  const { projectId } = useClientHouse();
  if (!projectId) return <NoHouse title="Designs" />;
  return <Designs />;
}

function Designs() {
  const stages = useDesignStages();
  const firm = useFirm();
  const { projectId } = useClientHouse();
  // Revised pricing is approved on its own page: its row says "To approve" and opens it.
  const priced = projectId ? firm.revisedPricingFor(projectId) : null;
  const pricing = pricingStateOf(priced?.state);
  // Revised pricing to approve counts here too: never "All decided" above a row that says "To approve".
  const toApprove = pricing === "waiting" ? 1 : 0;
  const items = stages.flatMap((stage) => (stage.locked ? [] : stage.items));
  const waiting = items.filter((item) => item.status === "waiting").length;
  const uploaded = stages.some((stage) => stage.items.some((item) => item.status !== "not-uploaded"));

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Designs">
        {waiting > 0 ? (
          <StatusChip tone="waiting">
            {waiting} to review{toApprove > 0 ? ` · ${toApprove} to approve` : ""}
          </StatusChip>
        ) : toApprove > 0 ? (
          <StatusChip tone="waiting">{toApprove} to approve</StatusChip>
        ) : uploaded ? (
          <StatusChip tone="done">All decided</StatusChip>
        ) : (
          <StatusChip tone="locked">First drawings coming</StatusChip>
        )}
      </PageHead>

      <DesignGroups stages={stages} pricing={pricing} />

      <DecisionLog stages={stages} />
    </div>
  );
}
