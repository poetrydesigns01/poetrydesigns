/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChangeRow, CHANGE_GRID, type RowMode } from "@/components/changes/change-row";
import { ContractHero } from "@/components/changes/contract-hero";
import { projectionFor } from "@/components/client-home/data";
import { NoHouse } from "@/components/client-home/no-house";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { AskForChangeLink, RequestRows } from "@/components/hours/client-requests";
import { useHash } from "@/components/site-changes/change-bits";
import { ClientChangeList, useClientChanges, useMayActAsClient } from "@/components/site-changes/client-changes";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useDemo, useFirm, useProjection } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { CLIENT_STAGES_HREF, changeAnchor } from "@/lib/project-routes";

// Changes on the house she is looking at. First, on a house being built, the changes she asked
// for on site (Poetry, 12 Dec): each with where it stands, the days its stage has been on hold
// at her request, and her next step (withdraw, approve or decline the cost, mark it paid);
// "#change-<id>" (her Next for you) brings one into view. Then what the architect recommends
// beyond the agreement, as a table. Each row has its cost (with GST first, before GST under
// it), the days it adds in bold brick, its status and the two answers. The hero above holds
// the total with GST, which follows a previewed change. Below, the changes she asked for
// herself on a design stage (she asks inside a stage on the timeline; "Ask for a change" goes
// there): each goes to the Project Head, and its cost comes back for her yes.

export default function ChangesPage() {
  const { projectId } = useClientHouse();
  if (!projectId) return <NoHouse title="Changes" />;
  return <Changes projectId={projectId} />;
}

function Changes({ projectId }: { projectId: ProjectId }) {
  const demo = useDemo();
  const firm = useFirm();
  const projection = useProjection();
  const asked = firm.requestsFor(projectId).filter((r) => r.type === "design-change");
  const [open, setOpen] = useState<{ id: string; mode: RowMode } | null>(null);
  const site = useClientChanges(projectId);
  const mayAct = useMayActAsClient();
  const hash = useHash();
  const focusId = site.changes.find((c) => changeAnchor(c.id) === hash)?.id ?? null;
  const siteToDecide = site.changes.filter((c) => c.state === "with-client").length;
  const siteToPay = site.changes.filter((c) => c.state === "to-pay").length;
  const building = firm.project(projectId)?.phase === "building";

  // A link to one change ("#change-<id>"): bring it into view once it is drawn.
  useEffect(() => {
    if (focusId) document.getElementById(changeAnchor(focusId))?.scrollIntoView({ block: "center" });
  }, [focusId]);

  // The architect's recommended changes are in the older projection, for the sample's first house only.
  const withProjection = projectionFor(projectId, projection) !== null;
  const changes = withProjection ? projection.changes : [];
  const pending = changes.filter((change) => change.status === "pending");
  const decided = changes.filter((change) => change.status !== "pending");
  const rows = [...pending, ...decided];

  return (
    <div className={CLIENT_PAGE}>
      <PageHead title="Changes">
        {/* A change to pay is not one to decide: each is counted under its own word (F68). */}
        {pending.length + siteToDecide + siteToPay > 0 ? (
          <StatusChip tone="waiting">
            {[pending.length + siteToDecide > 0 ? `${pending.length + siteToDecide} to decide` : "", siteToPay > 0 ? `${siteToPay} to pay` : ""]
              .filter(Boolean)
              .join(" · ")}
          </StatusChip>
        ) : rows.length > 0 ? (
          <StatusChip tone="done">All decided</StatusChip>
        ) : null}
      </PageHead>

      {(building || site.changes.length > 0) && (
        <section aria-labelledby="changes-site" className="glass-strong p-2 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-2 pb-2">
            <h2 id="changes-site" className="display text-22 text-ink">
              Changes on site
            </h2>
            {building && mayAct && (
              <Link href={CLIENT_STAGES_HREF.stage(firm.requestStageNow(projectId))} className="btn btn-glass min-h-11 px-4 text-15">
                Request change
              </Link>
            )}
          </div>
          {site.changes.length === 0 ? (
            <p className="px-3 pb-3 text-15 text-ink-soft">None yet. Open a stage on your timeline to ask.</p>
          ) : (
            <ClientChangeList changes={site.changes} me={site.me} mayAct={mayAct} variant="full" focusId={focusId} label="Your changes on site" />
          )}
        </section>
      )}

      <ContractHero projectId={projectId} withProjection={withProjection} />

      <section id="waiting" aria-labelledby="changes-table" className="glass-strong scroll-mt-24 p-2 sm:p-3">
        <h2 id="changes-table" className="lettering px-3 pb-1 pt-2 text-ink-soft">
          Recommended by architect
        </h2>
        <div
          aria-hidden="true"
          className={`lettering hidden px-3 pb-1 pt-2 text-ink-soft lg:grid ${CHANGE_GRID}`}
        >
          <span>Item</span>
          <span>Cost with GST</span>
          <span>Extra time</span>
          <span>Status</span>
          <span className="text-right">Decision</span>
        </div>
        {rows.length === 0 ? (
          <p className="px-3 py-6 text-15 text-ink-soft">No changes</p>
        ) : (
          <ul className="grid gap-1">
            {rows.map((change) => {
              const decision = demo.changeDecisions[change.id];
              return (
                <ChangeRow
                  key={change.id}
                  change={change}
                  mode={open?.id === change.id ? open.mode : null}
                  onMode={(mode) => setOpen(mode ? { id: change.id, mode } : null)}
                  decidedAt={projection.approvedAt[change.anchor] ?? decision?.at ?? change.decidedOn}
                  comment={decision?.comment}
                />
              );
            })}
          </ul>
        )}
      </section>

      {/* On a house being built she asks on site (above); her earlier requests stay listed here. */}
      {(!building || asked.length > 0) && (
        <section aria-labelledby="changes-asked" className="glass p-2 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-2 pt-2">
            <h2 id="changes-asked" className="lettering text-ink-soft">
              Asked by you
            </h2>
            {!building && <AskForChangeLink />}
          </div>
          {asked.length === 0 ? (
            <p className="px-3 pb-3 text-15 text-ink-soft">None yet</p>
          ) : (
            <RequestRows requests={asked} label="Changes you asked for" showStage />
          )}
        </section>
      )}
    </div>
  );
}
