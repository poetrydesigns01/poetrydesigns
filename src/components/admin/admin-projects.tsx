/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useSearchParams } from "next/navigation";
import { ProjectsHome } from "@/components/projects-home/projects-home";
import { AddRunningProjectButton, RunningProjectScreen } from "@/components/running-project/running-project";
import { useReadiness } from "@/lib/demo-store";
import { ReadinessCard } from "./get-ready";
import { ProfitTable } from "./profit-table";

// The admin's Projects page: every project as a picture to pick, then the profit view. While
// nothing is running yet, the "Get Poetry ready" checklist stands above the cards (S8). The
// address `?add=running` opens "Add a running project" in its place (S7): the checklist's
// "Bring in running projects" line leads there, and once the checklist is gone, the button
// above "Your projects".

const HERE = "/staff/admin/projects";
const ADD_HREF = `${HERE}?add=running`;

export function AdminProjects() {
  const params = useSearchParams();
  const ready = useReadiness();
  if (params.get("add") === "running") return <RunningProjectScreen backHref={HERE} />;
  return (
    <ProjectsHome
      role="admin"
      lead={
        <>
          <ReadinessCard />
          {/* While the checklist shows, its own line carries this button. */}
          {!ready.show && (
            <div className="flex flex-wrap justify-end gap-2">
              <AddRunningProjectButton href={ADD_HREF} />
            </div>
          )}
        </>
      }
      below={<ProfitTable />}
    />
  );
}
