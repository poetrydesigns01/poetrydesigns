/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { ArchitectStartPanels } from "@/components/project/onboard-panels";
import { ProjectTopPanels } from "@/components/project/overview";
import { useProjectViewer } from "@/components/project/viewer";
import type { ProjectId } from "@/lib/firm-data";
import { RoleProjectScreen } from "./role-project-screen";

// The project page's first tab, Project, for every role (Poetry, 19 Dec: one project structure;
// each role's own content appears inside the project). Every role reads the shared project
// screen, the house's progress and its stages down the page (role-project-screen.tsx). On top,
// by role: the architect's start panels (the suggested team to confirm; in design, the first
// meeting and the client's documents); for business development, finance and the admin an
// invitation to answer, the clients still to sign in and a suggested team to confirm.

export function ProjectPage({ projectId }: { projectId: ProjectId }) {
  const viewer = useProjectViewer();
  return (
    <div className="grid gap-5">
      {viewer.role === "architect" && <ArchitectStartPanels projectId={projectId} />}
      {viewer.role !== "architect" && viewer.role !== "site" && <ProjectTopPanels projectId={projectId} />}
      <RoleProjectScreen projectId={projectId} role={viewer.role} />
    </div>
  );
}
