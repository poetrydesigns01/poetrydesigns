/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { DesignSheets } from "@/components/project/designs";
import { useProjectViewer } from "@/components/project/viewer";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { DrawingRegister } from "./register";

// The house's Drawings tab, for every staff role (Poetry, 12 Dec): the client's design sheets
// first (the old Designs tab, read only), then the construction drawings stage by stage, each
// stage one line that opens to its rows. The rows carry the buttons of whoever is looking and
// "Open stage" to act on the stage screen. No money.
export function ProjectDrawings({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const designing = p.phase === "invited" || p.phase === "in-design";
  return <DrawingRegister projectId={projectId} me={viewer.id} design={<DesignSheets projectId={projectId} />} designOpen={designing} />;
}
