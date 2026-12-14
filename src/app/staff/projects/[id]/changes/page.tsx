/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectChanges } from "@/components/site-changes/change-page";
import { projectIdOf } from "../project-id";

// The house's client changes on site, open first, each with its steps and the viewer's next step.
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectChanges projectId={projectId} />;
}
