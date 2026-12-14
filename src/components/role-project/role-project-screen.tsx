/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useProjectViewer } from "@/components/project/viewer";
import { Icon } from "@/components/site/site-kit";
import { useFirm } from "@/lib/demo-store";
import { sortAttention } from "@/lib/desk";
import type { ProjectId, StaffRole } from "@/lib/firm-data";
import { ARCHITECT_SEND_HREF, TODAY_HREF } from "@/lib/staff-routes";
import { todayItems } from "@/lib/today-count";
import { CloseOutCard } from "./close-out";
import { LatestPhotos, Notifications, PidCard, ProgressHead, StageList, WaitingRows } from "./role-kit";

// The one project screen for the site (the project engineer and the Project Manager) and the
// architect (Poetry, 12 Dec, D7). The same screen for each of them, so they stay in step; only
// the block of what waits on the viewer changes with the role:
//
//   - On top, the whole house: its figure, where the work stands ("Stage 4 of 10 · First floor
//     block work") and, in red, a customer delay. The Project Manager also reads one line of
//     who is holding things up.
//   - Then what waits on the viewer here: the first three rows of his Today for this house.
//     The architect also gets "Send instruction to site".
//   - From about 1024 px two columns: the ten stages listed one under another on the left (each
//     opens its stage screen), the latest photos large and the notifications on the right, and
//     under them the project sheet (PID): floor to floor height, plinth, lintel, walls, spec.
//   - Under the ten stages, once all of them are complete: Close-out, the final inspection and
//     the handover, which the house's Project Manager records (close-out.tsx).
//
// No money anywhere (no contract value, rate, instalment or payment), no week chart, no
// estimate. A house still in design shows its ten stages greyed under one "In design" line.

/** How many of the viewer's rows the block shows; the rest are on Today. */
const ROWS_SHOWN = 3;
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
  const items = sortAttention(todayItems(firm, role, me, projectId));
  const photos = firm.latestPhotos(projectId, 4);
  const notes = firm.notificationsFor(me, projectId).slice(0, NOTES_SHOWN);
  const sheet = firm.projectSheet(projectId);
  // The Project Manager reads who is holding things up on this house, in one line.
  const manager = role === "site" && firm.isProjectManager(me);
  const delays = manager ? firm.delays(me, projectId) : null;
  // The architect sends an instruction for the stage in hand (the open one, else the next).
  const sendStage = board?.open?.n ?? board?.next?.n ?? 1;
  const maySend = role === "architect" && firm.canSendInstruction(projectId, me) && firm.instructionRecipients(projectId, me).length > 0;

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

      <WaitingRows items={items.slice(0, ROWS_SHOWN)} total={items.length} allHref={TODAY_HREF[role]}>
        {maySend && (
          <Link href={ARCHITECT_SEND_HREF(projectId, sendStage)} className="btn btn-glass gap-2">
            <Icon name="send" />
            Send instruction to site
          </Link>
        )}
      </WaitingRows>

      <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @5xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          <StageList rows={rows} design={design} />
          {/* After stage 10: the final inspection and the handover, recorded by the house's Project Manager. */}
          <CloseOutCard projectId={projectId} me={me} />
        </div>
        <div className="grid content-start gap-4">
          <LatestPhotos projectId={projectId} photos={photos} />
          <Notifications items={notes} />
          {sheet && <PidCard projectId={projectId} sheet={sheet} />}
        </div>
      </div>
    </div>
  );
}
