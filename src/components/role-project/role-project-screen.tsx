/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { ProjectFacts } from "@/components/project/overview";
import { ProjectSiteTeam } from "@/components/project/site-team";
import { useProjectViewer } from "@/components/project/viewer";
import { RequestChip } from "@/components/site/site-requests";
import { Icon, PanelHead } from "@/components/site/site-kit";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { PROJECT_HREF } from "@/lib/project-routes";
import { siteRequestView } from "@/lib/site-request";
import { stageRequestHref, TODAY_HREF } from "@/lib/staff-routes";
import { stageName, unitWords } from "@/lib/words";
import { CloseOutCard } from "./close-out";
import { ProjectStages } from "./project-stages";
import { ProgressHead } from "./role-kit";

// The one project screen for every role (Poetry, 12 Dec, D7; 19 Dec: the same project-first
// structure for everyone). On top, the whole house: its figure, where the work stands ("Stage 4
// of 10 · First floor block work") and, in red, a customer delay; the Project Manager also reads
// one line of who is holding things up. Then the stages down the page (project-stages.tsx):
// Design, stages 1 to 10 and Handover, each opening in place with what the role reads there.
// What waits on the viewer stands in the project's head card beside its name for the site and
// the architect (project-waiting.tsx); the notifications are on Today; the specification is the
// line under the house's name (project-frame.tsx).
//
//   - The site (Poetry, 19 Dec), top to bottom: Materials (this house's orders for its open
//     stage, each with its step, and "Order material", which opens the stage's Order material
//     tab; the Project Manager also reads how many wait on his check), the stages (a site
//     engineer sees the open one in full, the rest folded, a held one grey "On hold" that does
//     not open), and the site team last. A site engineer reads neither "Holding things up" nor
//     the red customer-delay line. No money anywhere.
//   - The architect: the stages, with the plan's tasks and the client's requests and changes in
//     each, then the folded Timeline and Hours.
//   - Business development, finance and the admin: the same, then the project's facts folded
//     under the stages (the contract, the team and hand-off, the client score, fees, picture and
//     the week on site; overview.tsx).
//
// Under the ten stages, once all of them are complete: Close-out, the final inspection and the
// handover, which the house's Project Manager records (close-out.tsx).

export function RoleProjectScreen({ projectId, role }: { projectId: ProjectId; role: StaffRole }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const me = viewer.id;
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  const progress = firm.projectProgressView(projectId);
  const board = firm.stageBoard(projectId);
  const rows = firm.roleStages(projectId);
  const design = rows.every((r) => r.state === "design");
  const delay = firm.customerDelay(projectId);
  // The Project Manager reads who is holding things up on this house, in one line.
  const manager = role === "site" && firm.isProjectManager(me);
  const engineer = role === "site" && !manager;
  const delays = manager ? firm.delays(me, projectId) : null;

  const words = design ? "In design" : (board?.siteWords ?? progress.siteWords);
  const sub = progress.siteWords !== words ? progress.siteWords : "";
  // The red line: the customer's days, or, on the day a change comes in, that it holds the stage
  // from today. Never "No customer delay" in red.
  const delayLine = engineer ? "" : delay.days > 0 ? delay.words : delay.held ? "On hold since today at the client's request" : "";
  // The project's facts, folded under the stages, for the roles that kept the overview.
  const facts = role === "bd" || role === "finance" || role === "admin";

  return (
    <div className="site-screen @container">
      <ProgressHead percent={progress.percent} words={words} sub={sub} delay={delayLine}>
        {delays && delays.rows.length > 0 && (
          <Link href={TODAY_HREF.site} className="role-line" data-tone="waiting">
            <Icon name="clock" className="size-4.5" />
            <span className="min-w-0 flex-1">Holding things up · {delays.totals.words}</span>
            <Icon name="next" className="size-4.5" />
          </Link>
        )}
      </ProgressHead>
      <div className="grid gap-3">
        {role === "site" && <SiteMaterials projectId={projectId} manager={manager} />}
        <ProjectStages projectId={projectId} role={role} />
        {/* After stage 10: the final inspection and the handover, recorded by the house's Project Manager. */}
        <CloseOutCard projectId={projectId} me={me} />
        {role === "site" && <ProjectSiteTeam projectId={projectId} scores={false} />}
        {facts && (
          <details className="role-fold glass p-2 sm:p-3">
            <summary className="glass-row flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-15 font-semibold text-ink">
              <Icon name="sheet" className="size-5 text-laterite" />
              <span className="min-w-0 flex-1">Project facts</span>
              <Icon name="chevron" className="role-fold-mark size-5 text-ink-soft" />
            </summary>
            <div className="pt-3">
              <ProjectFacts projectId={projectId} />
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

/**
 * The site's first panel (Poetry, 19 Dec): this house's orders for its open stage, newest first,
 * each "item · quantity · step · Stage n", opening the request on the stage's Order material tab;
 * "Order material" opens that tab (the sheet opens only inside a stage). The house's Project
 * Manager also reads how many wait on his check. No vendor, no rate.
 */
function SiteMaterials({ projectId, manager }: { projectId: ProjectId; manager: boolean }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const id = useId();
  const open = firm.stageBoard(projectId)?.open ?? null;
  const requests = open
    ? firm.requests
        .filter((r) => r.projectId === projectId && r.n === open.n)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(siteRequestView)
    : [];
  const toCheck = manager ? requests.filter((r) => r.approval === "pending" && !r.queued && r.manager === viewer.id) : [];
  const mayOrder = !!open && firm.mayActOnSite(projectId, viewer.id) && !open.onHold;
  return (
    <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title="Materials" icon="box">
        {toCheck.length > 0 && (
          <Link href={stageRequestHref(toCheck[toCheck.length - 1])} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
            {toCheck.length} to check
          </Link>
        )}
      </PanelHead>
      {requests.length === 0 ? (
        <p className="px-2 pb-1 text-15 text-ink-soft">{open ? `Nothing ordered for ${stageName(open.n).toLowerCase()} yet` : "No stage is open"}</p>
      ) : (
        <ul className="grid gap-0.5">
          {requests.map((r) => {
            const line = r.lines[0];
            const qty = line ? (r.approvedQty[line.id] ?? line.qty) : 0;
            return (
              <li key={r.no}>
                <Link href={stageRequestHref(r)} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2 hover:bg-white/50">
                  <span className="min-w-0 flex-1 text-15 text-ink">
                    {r.lineWords[0]?.split(",")[0] ?? line?.material}
                    {line && (
                      <span className="text-ink-soft">
                        {" "}
                        · {qty.toLocaleString("en-IN")} {unitWords(line.unit)}
                      </span>
                    )}
                    {r.lines.length > 1 && <span className="text-ink-soft"> +{r.lines.length - 1}</span>}
                  </span>
                  <RequestChip r={r} />
                  <span className="text-13 text-ink-soft">{stageName(r.n)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {mayOrder && open && (
        <Link href={PROJECT_HREF.stage(projectId, open.n, "materials")} className="btn btn-primary min-h-11 gap-2 justify-self-start px-4 text-15">
          <Icon name="plus" className="size-4.5" />
          Order material
        </Link>
      )}
    </section>
  );
}
