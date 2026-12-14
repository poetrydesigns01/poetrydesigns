/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectPage } from "@/components/role-project/project-page";
import { projectIdOf } from "./project-id";

// The project's first tab. The site and the architect see the house's progress, its ten stages,
// the latest photos, notifications and the project sheet (no money); business development,
// finance and the admin see the overview: the site, the team, the hand-off note and the money.
export default function Page({ params }: PageProps<"/staff/projects/[id]">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectPage projectId={projectId} />;
}
