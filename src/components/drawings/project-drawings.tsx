/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useProjectViewer } from "@/components/project/viewer";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { DrawingRegister } from "./register";

// The project record's Drawings tab: the register, with the buttons of whoever is looking.
export function ProjectDrawings({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  return <DrawingRegister projectId={projectId} me={viewer.id} />;
}
