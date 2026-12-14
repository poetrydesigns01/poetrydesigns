/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { ArchitectStartPanels } from "@/components/project/onboard-panels";
import { ProjectOverview } from "@/components/project/overview";
import { useProjectViewer } from "@/components/project/viewer";
import type { ProjectId } from "@/lib/firm-data";
import { CloseOutCard } from "./close-out";
import { RoleProjectScreen } from "./role-project-screen";

// The project page's first tab, by the role looking (Poetry, 12 Dec, D7): the site (project
// engineer and Project Manager) and the architect get the shared project screen, the stages
// and photos with no money in them; business development, finance and the admin keep the
// overview with the contract, the instalments and the fees.

export function ProjectPage({ projectId }: { projectId: ProjectId }) {
  const viewer = useProjectViewer();
  if (viewer.role === "site" || viewer.role === "architect")
    return (
      <>
        {/* The suggested team to confirm; in design, the first meeting and the client's documents. */}
        {viewer.role === "architect" && <ArchitectStartPanels projectId={projectId} />}
        <RoleProjectScreen projectId={projectId} role={viewer.role} />
      </>
    );
  return (
    <>
      {/* After stage 10: the final inspection and the handover (the admin records them too). */}
      <CloseOutCard projectId={projectId} me={viewer.id} className="mb-5" />
      <ProjectOverview projectId={projectId} />
    </>
  );
}
