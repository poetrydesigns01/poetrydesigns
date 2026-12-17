/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useProjectViewer } from "@/components/project/viewer";
import { Icon } from "@/components/site/site-kit";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { TODAY_HREF } from "@/lib/staff-routes";
import { CloseOutCard } from "./close-out";
import { Notifications, PidCard, ProgressHead, StageList } from "./role-kit";

// The one project screen for the site (the project engineer and the Project Manager) and the
// architect (Poetry, 12 Dec, D7). The same screen for each of them, so they stay in step; only
// the Project Manager's line of who is holding things up changes with the role:
//
//   - On top, the whole house: its figure, where the work stands ("Stage 4 of 10 · First floor
//     block work") and, in red, a customer delay. The Project Manager also reads one line of
//     who is holding things up.
//   - From about 1024 px two columns under it (17 Dec). On the left the ten stages, one under
//     another, each opening its stage screen. On the right the notifications, then the project
//     sheet (PID): floor to floor height, plinth, lintel, walls, spec. On a phone the stages
//     come first. What waits on the viewer stands in the project's head card beside its name
//     (project-waiting.tsx). The photos live in Site updates, not here.
//   - Under the ten stages, once all of them are complete: Close-out, the final inspection and
//     the handover, which the house's Project Manager records (close-out.tsx).
//
// No money anywhere (no contract value, rate, instalment or payment), no week chart, no
// estimate. A house still in design shows its ten stages greyed under one "In design" line.

/** How many notifications. */
const NOTES_SHOWN = 6;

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
  const notes = firm.notificationsFor(me, projectId).slice(0, NOTES_SHOWN);
  const sheet = firm.projectSheet(projectId);
  // The Project Manager reads who is holding things up on this house, in one line.
  const manager = role === "site" && firm.isProjectManager(me);
  const delays = manager ? firm.delays(me, projectId) : null;

  const words = design ? "In design" : (board?.siteWords ?? progress.siteWords);
  const sub = progress.siteWords !== words ? progress.siteWords : "";
  // The red line: the customer's days, or, on the day a change comes in, that it holds the stage
  // from today. Never "No customer delay" in red.
  const delayLine = delay.days > 0 ? delay.words : delay.held ? "On hold since today at the client's request" : "";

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

      <div className="role-columns">
        <div className="role-side">
          <Notifications items={notes} />
          {sheet && <PidCard projectId={projectId} sheet={sheet} />}
        </div>
        <div className="role-main">
          <StageList rows={rows} design={design} />
          {/* After stage 10: the final inspection and the handover, recorded by the house's Project Manager. */}
          <CloseOutCard projectId={projectId} me={me} />
        </div>
      </div>
    </div>
  );
}
