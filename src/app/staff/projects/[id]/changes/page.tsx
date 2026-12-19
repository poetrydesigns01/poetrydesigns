/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectRevisions } from "@/components/architect/programme";
import { ProjectChanges } from "@/components/site-changes/change-page";
import { projectIdOf } from "../project-id";

// The house's client changes on site, open first, each with its steps and the viewer's next step;
// then, for the Project Head and the admin, the cost revisions (#revision, moved here from the
// Stages tab on 19 Dec).
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return (
    <>
      <ProjectChanges projectId={projectId} />
      <ProjectRevisions id={projectId} />
    </>
  );
}
