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
import { WaitingRows } from "./role-kit";

// What waits on the viewer on this house, in the project's head card beside its name (17 Dec):
// the first rows of his Today for the house, one tap each to where the work is. The architect
// also gets "Send instruction to site" for the stage in hand. The site and the architect only;
// with nothing waiting the block is left out.

/** How many of the viewer's rows the block shows; the rest are on Today. */
const ROWS_SHOWN = 3;

export function ProjectWaiting({ projectId, role }: { projectId: ProjectId; role: StaffRole }) {
  const firm = useFirm();
  const me = useProjectViewer().id;
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  const items = sortAttention(todayItems(firm, role, me, projectId));
  // The architect sends an instruction for the stage in hand (the open one, else the next).
  const board = firm.stageBoard(projectId);
  const sendStage = board?.open?.n ?? board?.next?.n ?? 1;
  const maySend = role === "architect" && firm.canSendInstruction(projectId, me) && firm.instructionRecipients(projectId, me).length > 0;
  // Nothing waiting and nothing to send: no block at all, so the name has the head card.
  if (items.length === 0 && !maySend) return null;

  return (
    <WaitingRows items={items.slice(0, ROWS_SHOWN)} total={items.length} allHref={TODAY_HREF[role]} inset>
      {maySend && (
        <Link href={ARCHITECT_SEND_HREF(projectId, sendStage)} className="btn btn-glass gap-2">
          <Icon name="send" />
          Send instruction to site
        </Link>
      )}
    </WaitingRows>
  );
}
